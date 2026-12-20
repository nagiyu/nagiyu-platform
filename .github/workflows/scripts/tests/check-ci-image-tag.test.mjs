import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkCiImageTag, findReferences, latestByKind } from '../check-ci-image-tag.mjs';

const IMAGE = 'ghcr.io/nagiyu/nagiyu-platform/ci';

const file = (name, content) => ({ file: `.github/workflows/${name}`, content });

const run = async (files, tags) =>
  checkCiImageTag({
    readFiles: async () => files,
    getTags: async () => tags,
  });

test('文字列の種類と式の種類の参照を集める', () => {
  const refs = findReferences([
    file(
      'a.yml',
      [
        `    container: ${IMAGE}:base-v4`,
        `    container: "${IMAGE}:\${{ matrix.kind }}-v7"`,
      ].join('\n')
    ),
  ]);
  assert.deepEqual(
    refs.map(({ tag, kind, version }) => ({ tag, kind, version })),
    [
      { tag: 'base-v4', kind: 'base', version: 4 },
      { tag: '${{ matrix.kind }}-v7', kind: null, version: 7 },
    ]
  );
  assert.ok(refs.every((r) => r.file === '.github/workflows/a.yml'));
});

test('コメントの中の参照は数えない', async () => {
  const content = [
    `  # container: ${IMAGE}:base-v1`,
    `# ${IMAGE}:base-v2`,
    `    container: ${IMAGE}:base-v3 # 以前は ${IMAGE}:base-v0`,
    `    run: echo "#${IMAGE}:base-v3"`,
  ].join('\n');
  // 引用符の中の # はコメントにしない
  assert.deepEqual(
    findReferences([file('a.yml', content)]).map((r) => r.version),
    [3, 3]
  );
  const result = await run([file('a.yml', content)], ['base-v5']);
  assert.deepEqual(result.stale, [
    { file: '.github/workflows/a.yml', tag: 'base-v3', version: 3, latest: 5 },
  ]);
});

test('文字列の種類は、最新の版より古ければ出し、同じ版なら出さない', async () => {
  const files = [
    file('a.yml', `container: ${IMAGE}:base-v4`),
    file('b.yml', `container: ${IMAGE}:base-v5`),
  ];
  const result = await run(files, ['base-v3', 'base-v4', 'base-v5']);
  assert.deepEqual(result, {
    error: false,
    stale: [{ file: '.github/workflows/a.yml', tag: 'base-v4', version: 4, latest: 5 }],
    invalid: [],
    errors: [],
  });
});

test('式の種類は、その版のタグを持つ種類がそろって出ている最新の版と比べる', async () => {
  const files = [file('a.yml', `container: \${{ format('x') }}\n  image: ${IMAGE}:\${{ matrix.kind }}-v4`)];
  const result = await run(files, ['base-v4', 'base-v5', 'e2e-v4', 'e2e-v5', 'old-v3']);
  assert.deepEqual(result.stale, [
    { file: '.github/workflows/a.yml', tag: '${{ matrix.kind }}-v4', version: 4, latest: 5 },
  ]);
  assert.equal(result.error, false);
});

test('式の種類は、その版を持たない古い種類に引きずられない', async () => {
  // old は v3 までで作るのをやめた種類。v4 の参照を old の最新 (3) と比べない
  const files = [file('a.yml', `image: ${IMAGE}:\${{ matrix.kind }}-v4`)];
  const result = await run(files, ['base-v4', 'e2e-v4', 'old-v3']);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(result.invalid, []);
});

test('式の種類は、参照の版で止まった種類に引きずられない', async () => {
  // old は v4 で作るのをやめた種類。新しい版を知らせない理由にしない
  const files = [file('a.yml', `image: ${IMAGE}:\${{ matrix.kind }}-v4`)];
  const result = await run(files, ['base-v4', 'base-v5', 'e2e-v4', 'e2e-v5', 'old-v4']);
  assert.deepEqual(
    result.stale.map((s) => s.latest),
    [5]
  );
});

test('式の種類は、参照の版より新しい版を持つ種類のうち、最も遅れている版と比べる', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:\${{ matrix.kind }}-v4`)];
  const result = await run(files, ['base-v4', 'base-v6', 'e2e-v4', 'e2e-v5']);
  assert.deepEqual(
    result.stale.map((s) => s.latest),
    [5]
  );
});

test('式の外の文字列で、比べる種類を絞る', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:e2e-\${{ matrix.browser }}-v4`)];
  const result = await run(files, ['e2e-chromium-v4', 'e2e-chromium-v5', 'base-v4']);
  assert.deepEqual(result.stale, [
    { file: '.github/workflows/a.yml', tag: 'e2e-${{ matrix.browser }}-v4', version: 4, latest: 5 },
  ]);
});

test('中に } を含む式も、1 つの式として読む', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:\${{ fromJSON('{"a":"base"}').a }}-v4`)];
  const result = await run(files, ['base-v4', 'base-v5']);
  assert.deepEqual(
    result.stale.map((s) => s.latest),
    [5]
  );
});

test('一部の種類だけが新しい版に出ているとき、ほかの種類の参照には知らせない', async () => {
  const files = [
    file('a.yml', `container: ${IMAGE}:base-v4\ncontainer: ${IMAGE}:e2e-v4`),
  ];
  const result = await run(files, ['base-v4', 'base-v5', 'e2e-v4']);
  assert.deepEqual(
    result.stale.map((s) => s.tag),
    ['base-v4']
  );
});

test('stale と invalid は、同じものを 1 つにまとめ、ファイル名、タグの順に並べる', async () => {
  const files = [
    file('b.yml', [`${IMAGE}:e2e-v3`, `${IMAGE}:base-v4`, `${IMAGE}:base-v4`, `${IMAGE}:z-rc`, `${IMAGE}:z-rc`, `${IMAGE}:b-rc`].join('\n')),
    file('a.yml', [`${IMAGE}:e2e-v3`, `${IMAGE}:base-v4`, `${IMAGE}:e2e-v3`, `${IMAGE}:y-rc`].join('\n')),
  ];
  const result = await run(files, ['base-v5', 'e2e-v5']);
  assert.deepEqual(
    result.stale.map((s) => `${s.file}|${s.tag}`),
    [
      '.github/workflows/a.yml|base-v4',
      '.github/workflows/a.yml|e2e-v3',
      '.github/workflows/b.yml|base-v4',
      '.github/workflows/b.yml|e2e-v3',
    ]
  );
  assert.deepEqual(
    result.invalid.map((i) => `${i.file}|${i.text}`),
    ['.github/workflows/a.yml|y-rc', '.github/workflows/b.yml|b-rc', '.github/workflows/b.yml|z-rc']
  );
});

test('タグの一覧の取得に失敗したら error になり、読めない参照だけ invalid に積む', async () => {
  const files = [file('a.yml', `${IMAGE}:base-v4\n${IMAGE}:base-v4-rc`)];
  const result = await checkCiImageTag({
    readFiles: async () => files,
    getTags: async () => {
      throw new Error('テスト');
    },
  });
  assert.equal(result.error, true);
  assert.equal(result.errors.length, 1);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => i.text),
    ['base-v4-rc']
  );
  assert.ok(result.invalid[0].reason.length > 0);
});

test('タグの一覧に <種類>-v<整数> の形が無ければ error になる', async () => {
  assert.throws(() => latestByKind(['latest', 'base', 'base-v']));
  const result = await run([file('a.yml', `${IMAGE}:base-v4`)], ['latest', 'base']);
  assert.equal(result.error, true);
  assert.equal(result.errors.length, 1);
  assert.deepEqual(result.stale, []);
  // 読める参照を、種類が無いとして invalid に積まない
  assert.deepEqual(result.invalid, []);
});

test('タグの一覧が文字列の配列でなければ error になる', async () => {
  for (const tags of [{ a: 1 }, 'base-v5', ['base-v5', 1]]) {
    const result = await run([file('a.yml', `${IMAGE}:base-v4`)], tags);
    assert.equal(result.error, true);
    assert.equal(result.errors.length, 1);
    assert.deepEqual(result.stale, []);
  }
});

test('種類ごとの最大の版にまとめる', () => {
  const latest = latestByKind(['base-v3', 'base-v10', 'e2e-v2', 'latest', 'x-v1-rc', 'a_b.c-v1']);
  assert.equal(latest.get('base'), 10);
  assert.equal(latest.get('e2e'), 2);
  assert.equal(latest.get('a_b.c'), 1);
  assert.equal(latest.size, 3);
});

test('種類に _ と . を含む参照も読む', async () => {
  const result = await run([file('a.yml', `${IMAGE}:a_b.c-v1`)], ['a_b.c-v1', 'a_b.c-v2']);
  assert.deepEqual(
    result.stale.map((s) => s.tag),
    ['a_b.c-v1']
  );
});

test('文字列の種類が一覧に無ければ invalid に積み、error にせず、ほかを続ける', async () => {
  const files = [file('a.yml', `${IMAGE}:ghost-v1\n${IMAGE}:base-v4`)];
  const result = await run(files, ['base-v5']);
  assert.equal(result.error, false);
  assert.deepEqual(
    result.invalid.map((i) => i.text),
    ['ghost-v1']
  );
  assert.ok(result.invalid[0].reason.length > 0);
  assert.deepEqual(
    result.stale.map((s) => s.tag),
    ['base-v4']
  );
});

test('workflow を読めなければ error になり、タグの一覧も取りに行く', async () => {
  let tagsCalled = false;
  const result = await checkCiImageTag({
    readFiles: async () => {
      throw new Error('読み取りの失敗');
    },
    getTags: async () => {
      tagsCalled = true;
      return ['base-v5'];
    },
  });
  assert.equal(tagsCalled, true);
  assert.equal(result.error, true);
  assert.equal(result.errors.length, 1);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(result.invalid, []);
});

test('workflow もタグの一覧も失敗したら、errors に 2 つ積む', async () => {
  let readCalled = false;
  const bothFailed = await checkCiImageTag({
    readFiles: async () => {
      readCalled = true;
      throw new Error('読み取りの失敗');
    },
    getTags: async () => {
      throw new Error('取得の失敗');
    },
  });
  assert.equal(readCalled, true);
  assert.equal(bothFailed.errors.length, 2);
  assert.match(bothFailed.errors[0], /読み取りの失敗/);
  assert.match(bothFailed.errors[1], /取得の失敗/);
  assert.deepEqual(bothFailed.stale, []);
  assert.deepEqual(bothFailed.invalid, []);

  // 取得はできたが形の合うタグが無いときも、読み取りの後に積む
  const readFailedAndNoShape = await checkCiImageTag({
    readFiles: async () => {
      throw new Error('読み取りの失敗');
    },
    getTags: async () => ['latest'],
  });
  assert.equal(readFailedAndNoShape.error, true);
  assert.equal(readFailedAndNoShape.errors.length, 2);
  assert.match(readFailedAndNoShape.errors[0], /読み取りの失敗/);
  assert.doesNotMatch(readFailedAndNoShape.errors[1], /読み取りの失敗/);
});

test('式の種類の参照で、その版のタグを持つ種類が無ければ invalid に積み、error にしない', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:\${{ matrix.kind }}-v9`)];
  const result = await run(files, ['base-v4', 'e2e-v5']);
  assert.equal(result.error, false);
  assert.deepEqual(result.stale, []);
  assert.equal(result.invalid.length, 1);
  assert.equal(result.invalid[0].text, '${{ matrix.kind }}-v9');
  assert.ok(result.invalid[0].reason.length > 0);
});

test('読めない書き方は、出てくる 1 つずつ invalid に積み、error にしない', async () => {
  const content = [
    `a: ${IMAGE}:base-v4 b: ${IMAGE}:\${{ matrix.kind }}-v\${{ env.X }} c: ${IMAGE}:base-v4-rc`,
    `d: "${IMAGE}:"`,
    `e: ${IMAGE}:base-v4@sha256:abc`,
  ].join('\n');
  const result = await run([file('a.yml', content)], ['base-v5']);
  assert.equal(result.error, false);
  assert.deepEqual(
    result.stale.map((s) => s.tag),
    ['base-v4']
  );
  assert.deepEqual(
    result.invalid.map((i) => i.text),
    ['', '${{ matrix.kind }}-v${{ env.X }}', 'base-v4-rc', 'base-v4@sha256:abc']
  );
  assert.ok(result.invalid.every((i) => i.reason.length > 0));
});

test('参照が 1 つも無くても失敗にしない', async () => {
  const result = await run([file('a.yml', 'name: x\n')], ['base-v5']);
  assert.deepEqual(result, { error: false, stale: [], invalid: [], errors: [] });
  const none = await run([], ['base-v5']);
  assert.equal(none.error, false);
});

const tempDirs = [];
after(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const runScript = (script, env) =>
  execFileSync('node', [script], { encoding: 'utf8', env: { ...process.env, ...env } });

test('スクリプトは exit 0 で 1 行の JSON を出す', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-image-tag-'));
  tempDirs.push(dir);
  const workflows = join(dir, '.github', 'workflows');
  mkdirSync(join(workflows, 'scripts'), { recursive: true });
  writeFileSync(join(workflows, 'a.yml'), `container: ${IMAGE}:base-v4\n`);
  writeFileSync(join(workflows, 'b.yaml'), `container: ${IMAGE}:base-v3\n`);
  // 直下の *.yml と *.yaml だけを見る
  writeFileSync(join(workflows, 'c.md'), `${IMAGE}:base-v1\n`);
  writeFileSync(join(workflows, 'scripts', 'd.yml'), `${IMAGE}:base-v1\n`);
  const tagsFile = join(dir, 'tags.json');
  writeFileSync(tagsFile, JSON.stringify(['base-v4', 'base-v5']));
  const script = resolve(fileURLToPath(import.meta.url), '..', '..', 'check-ci-image-tag.mjs');
  const env = { CI_IMAGE_TAGS_FILE: tagsFile, WORKFLOWS_DIR: workflows };
  const lines = runScript(script, env).trim().split('\n');
  assert.equal(lines.length, 1);
  assert.deepEqual(JSON.parse(lines[0]), {
    error: false,
    stale: [
      { file: '.github/workflows/a.yml', tag: 'base-v4', version: 4, latest: 5 },
      { file: '.github/workflows/b.yaml', tag: 'base-v3', version: 3, latest: 5 },
    ],
    invalid: [],
    errors: [],
  });

  // null は取得失敗。失敗でも exit 0 で 1 行の JSON
  writeFileSync(tagsFile, 'null');
  const failedLines = runScript(script, env).trim().split('\n');
  assert.equal(failedLines.length, 1);
  const failed = JSON.parse(failedLines[0]);
  assert.equal(failed.error, true);
  assert.deepEqual(failed.stale, []);
  assert.equal(failed.errors.length, 1);

  // 実際に読めないディレクトリでも、exit 0 で失敗を返す
  writeFileSync(tagsFile, JSON.stringify(['base-v5']));
  const missing = JSON.parse(
    runScript(script, { ...env, WORKFLOWS_DIR: join(dir, 'missing', 'workflows') }).trim()
  );
  assert.equal(missing.error, true);
  assert.deepEqual(missing.stale, []);
  assert.deepEqual(missing.invalid, []);
  assert.equal(missing.errors.length, 1);

  // 中のファイルが 1 つでも読めなければ、全体を失敗として返す
  symlinkSync(join(dir, 'nowhere.yml'), join(workflows, 'broken.yml'));
  const brokenFile = JSON.parse(runScript(script, env).trim());
  assert.equal(brokenFile.error, true);
  assert.deepEqual(brokenFile.stale, []);
  assert.deepEqual(brokenFile.invalid, []);
});
