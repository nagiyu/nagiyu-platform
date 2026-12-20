import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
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

test('コメント行の参照は数えない', async () => {
  const content = [
    `  # container: ${IMAGE}:base-v1`,
    `# ${IMAGE}:base-v2`,
    `    container: ${IMAGE}:base-v3`,
  ].join('\n');
  assert.deepEqual(
    findReferences([file('a.yml', content)]).map((r) => r.version),
    [3]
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

test('式の種類は、一部の種類が新しい版に出ていないうちは、新しい版を知らせない', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:\${{ matrix.kind }}-v4`)];
  const result = await run(files, ['base-v4', 'base-v5', 'e2e-v4']);
  assert.deepEqual(result.stale, []);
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
    file('b.yml', [`${IMAGE}:e2e-v3`, `${IMAGE}:base-v4`, `${IMAGE}:base-v4`, `${IMAGE}:z-rc`, `${IMAGE}:z-rc`].join('\n')),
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
    ['.github/workflows/a.yml|y-rc', '.github/workflows/b.yml|z-rc']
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
});

test('種類ごとの最大の版にまとめる', () => {
  const latest = latestByKind(['base-v3', 'base-v10', 'e2e-v2', 'latest', 'x-v1-rc']);
  assert.equal(latest.get('base'), 10);
  assert.equal(latest.get('e2e'), 2);
  assert.equal(latest.size, 2);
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
  const failTags = await checkCiImageTag({
    readFiles: async () => {
      readCalled = true;
      throw new Error('読み取りの失敗');
    },
    getTags: async () => {
      throw new Error('取得の失敗');
    },
  });
  assert.equal(readCalled, true);
  assert.equal(failTags.errors.length, 2);
  assert.deepEqual(failTags.stale, []);
  assert.deepEqual(failTags.invalid, []);

  const noShape = await checkCiImageTag({
    readFiles: async () => {
      throw new Error('読み取りの失敗');
    },
    getTags: async () => ['latest'],
  });
  assert.equal(noShape.error, true);
  assert.equal(noShape.errors.length, 2);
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
  ].join('\n');
  const result = await run([file('a.yml', content)], ['base-v5']);
  assert.equal(result.error, false);
  assert.deepEqual(
    result.stale.map((s) => s.tag),
    ['base-v4']
  );
  assert.deepEqual(result.invalid.map((i) => i.text).sort(), [
    '',
    'base-v4-rc',
    '${{ matrix.kind }}-v${{ env.X }}',
  ].sort());
  assert.ok(result.invalid.every((i) => i.reason.length > 0));
});

test('参照が 1 つも無くても失敗にしない', async () => {
  const result = await run([file('a.yml', 'name: x\n')], ['base-v5']);
  assert.deepEqual(result, { error: false, stale: [], invalid: [], errors: [] });
  const none = await run([], ['base-v5']);
  assert.equal(none.error, false);
});

test('スクリプトは exit 0 で 1 行の JSON を出す', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-image-tag-'));
  const workflows = join(dir, '.github', 'workflows');
  mkdirSync(workflows, { recursive: true });
  writeFileSync(join(workflows, 'a.yml'), `container: ${IMAGE}:base-v4\n`);
  const tagsFile = join(dir, 'tags.json');
  writeFileSync(tagsFile, JSON.stringify(['base-v4', 'base-v5']));
  const script = resolve(fileURLToPath(import.meta.url), '..', '..', 'check-ci-image-tag.mjs');
  const out = execFileSync('node', [script], {
    encoding: 'utf8',
    env: { ...process.env, CI_IMAGE_TAGS_FILE: tagsFile, WORKFLOWS_DIR: workflows },
  });
  const lines = out.trim().split('\n');
  assert.equal(lines.length, 1);
  assert.deepEqual(JSON.parse(lines[0]), {
    error: false,
    stale: [{ file: '.github/workflows/a.yml', tag: 'base-v4', version: 4, latest: 5 }],
    invalid: [],
    errors: [],
  });

  // null は取得失敗。失敗でも exit 0
  writeFileSync(tagsFile, 'null');
  const failed = JSON.parse(
    execFileSync('node', [script], {
      encoding: 'utf8',
      env: { ...process.env, CI_IMAGE_TAGS_FILE: tagsFile, WORKFLOWS_DIR: workflows },
    }).trim()
  );
  assert.equal(failed.error, true);
});
