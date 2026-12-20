import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  ERROR_MESSAGES,
  INVALID_REASONS,
  checkCiImageTag,
  fetchTags,
  findReferences,
  nextPageUrl,
} from '../check-ci-image-tag.mjs';

const IMAGE = 'ghcr.io/nagiyu/nagiyu-platform/ci';

const file = (name, content) => ({ file: `.github/workflows/${name}`, content });

const run = async (files, tags) =>
  checkCiImageTag({
    readFiles: async () => files,
    getTags: async () => tags,
  });

const tagsOf = (result) => result.stale.map((s) => `${s.tag}->${s.latest}`);

test('文字列の種類と式の種類の参照を集める', () => {
  const refs = findReferences([
    file(
      'a.yml',
      [`    container: ${IMAGE}:base-v4`, `    container: "${IMAGE}:\${{ matrix.kind }}-v7"`].join(
        '\n'
      )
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

test('フローの並びやシェルの括弧の中の参照も読む', () => {
  const content = [
    `image: [${IMAGE}:base-v1, ${IMAGE}:base-v2]`,
    `run: x=$(echo ${IMAGE}:base-v3)`,
    `run: echo \${X:-${IMAGE}:base-v4}`,
  ].join('\n');
  assert.deepEqual(
    findReferences([file('a.yml', content)]).map((r) => r.version),
    [1, 2, 3, 4]
  );
});

test('参照の終わりの記号の直前の参照も読む', () => {
  const content = [
    `a: ${IMAGE}:base-v1;echo`,
    `b: ${IMAGE}:base-v2&&echo`,
    `c: ${IMAGE}:base-v3|cat`,
    `d: ${IMAGE}:base-v4>f`,
    `e: ${IMAGE}:base-v5<f`,
    'f: x=`echo ' + IMAGE + ':base-v6`',
    `g: '${IMAGE}:base-v7'`,
    `h: "${IMAGE}:base-v8"`,
    `i: ${IMAGE}:base-v9\tx`,
    `j: [${IMAGE}:base-v10]`,
  ].join('\n');
  assert.deepEqual(
    findReferences([file('a.yml', content)]).map((r) => r.version),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  );
});

test('NBSP は参照の終わりにしない', async () => {
  const result = await run([file('a.yml', `a: ${IMAGE}:base-v3\u00a0x`)], ['base-v3', 'base-v4']);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => i.text),
    ['base-v3\u00a0x']
  );
});

test('U+2028・U+2029 は参照の終わりにしない', async () => {
  const content = [`a: ${IMAGE}:base-v3\u2028x`, `b: ${IMAGE}:base-v3\u2029y`].join('\n');
  const result = await run([file('a.yml', content)], ['base-v3', 'base-v4']);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => i.text),
    ['base-v3\u2028x', 'base-v3\u2029y']
  );
});

test('ASCII でない英数字は、種類としても版としても読まない', async () => {
  const content = [
    `a: ${IMAGE}:\uff42\uff41\uff53\uff45-v1`,
    `b: ${IMAGE}:base\uff11-v1`,
    `c: ${IMAGE}:ba\uff53e-v1`,
    `d: ${IMAGE}:caf\u00e9-v1`,
    `e: ${IMAGE}:base-v\uff11`,
  ].join('\n');
  // ASCII に寄せて読む作り (NFKC や、ダイアクリティカルマークを外すもの) なら一覧のタグに当たるよう、寄せた先のタグを一覧に置く
  const result = await run([file('a.yml', content)], ['base-v1', 'base1-v1', 'cafe-v1']);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => `${i.text}|${i.reason}`).sort(),
    ['\uff42\uff41\uff53\uff45-v1', 'base\uff11-v1', 'ba\uff53e-v1', 'caf\u00e9-v1', 'base-v\uff11']
      .map((text) => `${text}|${INVALID_REASONS.UNREADABLE}`)
      .sort()
  );
});

test('式の中の ASCII でない英数字は、式の一部として読む', async () => {
  const result = await run(
    [file('a.yml', `a: ${IMAGE}:\${{ matrix.\uff4b }}-v1`)],
    ['base-v1', 'base-v2']
  );
  assert.deepEqual(tagsOf(result), ['${{ matrix.\uff4b }}-v1->2']);
});

test('${{ のあとの、半角の空白かタブの直後の # から後ろはコメントとして除き、残った閉じない ${{ は判定できない参照に積む', async () => {
  const result = await run(
    [file('a.yml', `a: ${IMAGE}:\${{ a #b }}-v1`), file('b.yml', `b: ${IMAGE}:\${{ a\t#b }}-v1`)],
    ['base-v1', 'base-v2']
  );
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => `${i.file}|${i.text}|${i.reason}`),
    [
      `.github/workflows/a.yml|\${{|${INVALID_REASONS.UNREADABLE}`,
      `.github/workflows/b.yml|\${{|${INVALID_REASONS.UNREADABLE}`,
    ]
  );
});

test('タグの一覧のうち、ASCII でない英数字を含むタグは除く', async () => {
  const result = await run(
    [file('a.yml', `${IMAGE}:\${{ matrix.k }}-v9`)],
    // 種類が全角の英字か数字のタグと、ASCII の外のラテン文字のタグを、どれも除くことを見る。
    // 形の合うタグが 1 つも無いと一覧の失敗になるので、ASCII のタグを 1 つ置く。
    ['base-v3', '\uff42\uff41\uff53\uff45-v9', 'base\uff11-v9', 'caf\u00e9-v9']
  );
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => i.reason),
    [INVALID_REASONS.VERSION_NOT_FOUND]
  );
  // 版が全角の数字のタグを除かず残す作りでは、種類があるので理由が「版が無い」になる。除けば種類が無い
  const digit = await run([file('a.yml', `${IMAGE}:other-v1`)], ['base-v1', 'other-v\uff19']);
  assert.deepEqual(digit.errors, []);
  assert.deepEqual(digit.stale, []);
  assert.deepEqual(
    digit.invalid.map((i) => i.reason),
    [INVALID_REASONS.KIND_NOT_FOUND]
  );
});

test('全角の空白は参照の終わりにしない', async () => {
  const result = await run([file('a.yml', `a: ${IMAGE}:base-v3\u3000x`)], ['base-v3', 'base-v4']);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => i.text),
    ['base-v3\u3000x']
  );
});

test('判定できない参照の文字列は、式の外の参照の終わりで切り、式の中では切らない', async () => {
  const content = [
    `a: [${IMAGE}:x-rc1, y]`,
    `b: $(echo ${IMAGE}:x-rc2)`,
    `c: \${X:-${IMAGE}:x-rc3}`,
    `d: '${IMAGE}:x-rc4' f`,
    `e: "${IMAGE}:x-rc5"`,
    `f: ${IMAGE}:x-rc6 g`,
    `g: ${IMAGE}:x-rc7\tg`,
    `h: ${IMAGE}:x-rc8;g`,
    `i: ${IMAGE}:\${{ matrix.a b }}-v\${{ x }} g`,
    `j: [${IMAGE}:x-rc9]`,
    `k: ${IMAGE}:x-rca&g`,
    `l: ${IMAGE}:x-rcb|g`,
    `m: ${IMAGE}:x-rcc<g`,
    `n: ${IMAGE}:x-rcd>g`,
    'o: `' + IMAGE + ':x-rce`',
    `p: ${IMAGE}:\${{ matrix.kind-v1`,
  ].join('\n');
  const result = await run([file('a.yml', content)], ['base-v1']);
  assert.deepEqual(
    result.invalid.map((i) => i.text),
    [
      '${{',
      '${{ matrix.a b }}-v${{ x }}',
      'x-rc1',
      'x-rc2',
      'x-rc3',
      'x-rc4',
      'x-rc5',
      'x-rc6',
      'x-rc7',
      'x-rc8',
      'x-rc9',
      'x-rca',
      'x-rcb',
      'x-rcc',
      'x-rcd',
      'x-rce',
    ]
  );
});

test('-v<整数> が複数あるときは、参照の終わりの直前のものを版とする', async () => {
  const refs = findReferences([file('a.yml', `${IMAGE}:a-v1-v2`)]);
  assert.deepEqual(
    refs.map(({ kind, version }) => ({ kind, version })),
    [{ kind: 'a-v1', version: 2 }]
  );
  // 一覧の側も、末尾の -v<整数> を版として読むので、参照と同じ種類にそろう
  const result = await run([file('a.yml', `${IMAGE}:a-v1-v2`)], ['a-v1-v2', 'a-v1-v3']);
  assert.deepEqual(tagsOf(result), ['a-v1-v2->3']);
});

test('行頭のコメントの中の参照は数えない', async () => {
  const content = [
    `  # container: ${IMAGE}:base-v1`,
    `# ${IMAGE}:base-v2`,
    `container: ${IMAGE}:base-v3`,
  ].join('\n');
  assert.deepEqual(
    findReferences([file('a.yml', content)]).map((r) => r.version),
    [3]
  );
});

test('行末のコメントの中の参照は数えない', async () => {
  const content = `container: ${IMAGE}:base-v3 # 以前は ${IMAGE}:base-v1`;
  const result = await run([file('a.yml', content)], ['base-v1', 'base-v3', 'base-v5']);
  assert.deepEqual(tagsOf(result), ['base-v3->5']);
});

test('タブの直後の # も、コメントの始まりにする', () => {
  const content = `container: ${IMAGE}:base-v3\t# ${IMAGE}:base-v1`;
  assert.deepEqual(
    findReferences([file('a.yml', content)]).map((r) => r.version),
    [3]
  );
});

test('半角の空白・タブの直後でない # は、コメントの始まりにしない', () => {
  const content = `run: echo x#${IMAGE}:base-v3`;
  assert.deepEqual(
    findReferences([file('a.yml', content)]).map((r) => r.version),
    [3]
  );
});

test('引用符の中でも、半角の空白の直後の # から後ろはコメントとして除く', () => {
  const content = `run: echo "a # ${IMAGE}:base-v3"`;
  assert.deepEqual(findReferences([file('a.yml', content)]), []);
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

test('一部の種類だけが新しい版に出ているとき、ほかの種類の文字列の参照には知らせない', async () => {
  const files = [file('a.yml', `container: ${IMAGE}:base-v4\ncontainer: ${IMAGE}:e2e-v4`)];
  const result = await run(files, ['base-v4', 'base-v5', 'e2e-v4']);
  assert.deepEqual(tagsOf(result), ['base-v4->5']);
  assert.deepEqual(result.invalid, []);
});

test('式の種類は、絞った種類すべてに出ている最大の版と比べる', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:\${{ matrix.kind }}-v4`)];
  const result = await run(files, ['base-v4', 'base-v5', 'base-v6', 'e2e-v4', 'e2e-v5']);
  assert.deepEqual(tagsOf(result), ['${{ matrix.kind }}-v4->5']);
  // 古い参照として出せるときは、一部の種類にだけ新しい版があっても判定できない参照にしない
  assert.deepEqual(result.invalid, []);
});

test('式の種類は、一部の種類にしか出ていない版を知らせず、判定できない参照として出す', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:\${{ matrix.kind }}-v4`)];
  const result = await run(files, ['base-v4', 'base-v5', 'e2e-v4']);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(result.invalid, [
    {
      file: '.github/workflows/a.yml',
      text: '${{ matrix.kind }}-v4',
      reason: INVALID_REASONS.NO_COMMON_NEWER,
    },
  ]);
});

test('式の種類は、どの種類にも新しい版があっても、そろって出ている版が無ければ判定できない参照として出す', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:\${{ matrix.k }}-v1`)];
  const result = await run(files, ['a-v1', 'a-v2', 'b-v1', 'b-v3']);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => i.reason),
    [INVALID_REASONS.NO_COMMON_NEWER]
  );
});

test('式の種類は、すべての種類に出ている版のうち最大のものを知らせる', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:\${{ matrix.kind }}-v4`)];
  const result = await run(files, ['base-v4', 'base-v6', 'e2e-v4', 'e2e-v5', 'e2e-v6']);
  assert.deepEqual(tagsOf(result), ['${{ matrix.kind }}-v4->6']);
  assert.deepEqual(result.invalid, []);
});

test('式の種類は、参照の版より前に作るのをやめた種類に引きずられない', async () => {
  // old は v3 までで作るのをやめた種類。v4 のタグを持たないので比べない
  const files = [file('a.yml', `image: ${IMAGE}:\${{ matrix.kind }}-v4`)];
  const result = await run(files, ['base-v4', 'base-v5', 'e2e-v4', 'e2e-v5', 'old-v2', 'old-v3']);
  assert.deepEqual(tagsOf(result), ['${{ matrix.kind }}-v4->5']);
  assert.deepEqual(result.invalid, []);
});

test('式の外の文字列で、比べる種類を絞る', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:e2e-\${{ matrix.browser }}-v4`)];
  // 絞らなければ base が v4 で止まっていて知らせないが、絞れば e2e-chromium の v5 を知らせる
  const result = await run(files, ['e2e-chromium-v4', 'e2e-chromium-v5', 'base-v4']);
  assert.deepEqual(result.stale, [
    { file: '.github/workflows/a.yml', tag: 'e2e-${{ matrix.browser }}-v4', version: 4, latest: 5 },
  ]);
  assert.deepEqual(result.invalid, []);
});

test('式の部分は空にも当たる', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:e2e\${{ matrix.suffix }}-v4`)];
  const result = await run(files, ['e2e-v4', 'e2e-v5']);
  assert.deepEqual(tagsOf(result), ['e2e${{ matrix.suffix }}-v4->5']);
});

test('中に } を含む式も、1 つの式として読む', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:\${{ fromJSON('{"a":"base"}').a }}-v4`)];
  const result = await run(files, ['base-v4', 'base-v5']);
  assert.deepEqual(tagsOf(result), [`\${{ fromJSON('{"a":"base"}').a }}-v4->5`]);
});

test('式の中に U+2028・U+2029 があっても、1 つの式として読む', async () => {
  const content = [`a: ${IMAGE}:\${{ a\u2028 }}-v3`, `b: ${IMAGE}:\${{ b\u2029 }}-v3`].join('\n');
  const result = await run([file('a.yml', content)], ['base-v3', 'base-v4']);
  assert.deepEqual(tagsOf(result), ['${{ a\u2028 }}-v3->4', '${{ b\u2029 }}-v3->4']);
});

test('2 つの式とその間を、1 つの式として読まない', async () => {
  const content = `run: docker pull ${IMAGE}:\${{ matrix.kind }} && echo \${{ env.V }}-v4`;
  const result = await run([file('a.yml', content)], ['base-v4', 'base-v5']);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => i.text),
    ['${{ matrix.kind }}']
  );
});

test('版の直後に参照の終わりでない文字が続く参照は、読めない書き方として扱う', async () => {
  const texts = [
    'base-v4.1',
    'base-v4.',
    'base-v4:x',
    'base-v4+1',
    'base-v4a',
    'base-v4_x',
    'base-v4/x',
    'base-v3${{ x }}',
    'base-v3#x',
  ];
  const content = texts.map((t) => `run: echo ${IMAGE}:${t}`).join('\n');
  const result = await run([file('a.yml', content)], ['base-v3', 'base-v4', 'base-v5']);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => i.text),
    [
      'base-v3#x',
      'base-v3${{ x }}',
      'base-v4+1',
      'base-v4.',
      'base-v4.1',
      'base-v4/x',
      'base-v4:x',
      'base-v4_x',
      'base-v4a',
    ]
  );
  assert.ok(result.invalid.every((i) => i.reason === INVALID_REASONS.UNREADABLE));
});

test('stale と invalid は、同じものを 1 つにまとめ、ファイル、タグの順にコード単位の順で並べる', async () => {
  const files = [
    file(
      'b.yml',
      [
        `${IMAGE}:e2e-v3`,
        `${IMAGE}:base-v4`,
        `${IMAGE}:base-v4`,
        `${IMAGE}:z-rc`,
        `${IMAGE}:z-rc`,
        `${IMAGE}:b-rc`,
      ].join('\n')
    ),
    file(
      'a.yml',
      [`${IMAGE}:e2e-v3`, `${IMAGE}:base-v4`, `${IMAGE}:e2e-v3`, `${IMAGE}:y-rc`].join('\n')
    ),
    // コード単位の順では、大文字が小文字より前に来る
    file('B.yml', [`${IMAGE}:e2e-v3`, `${IMAGE}:Z-rc`, `${IMAGE}:a-rc`].join('\n')),
  ];
  const result = await run(files, ['base-v4', 'base-v5', 'e2e-v3', 'e2e-v5']);
  assert.deepEqual(
    result.stale.map((s) => `${s.file}|${s.tag}`),
    [
      '.github/workflows/B.yml|e2e-v3',
      '.github/workflows/a.yml|base-v4',
      '.github/workflows/a.yml|e2e-v3',
      '.github/workflows/b.yml|base-v4',
      '.github/workflows/b.yml|e2e-v3',
    ]
  );
  assert.deepEqual(
    result.invalid.map((i) => `${i.file}|${i.text}`),
    [
      '.github/workflows/B.yml|Z-rc',
      '.github/workflows/B.yml|a-rc',
      '.github/workflows/a.yml|y-rc',
      '.github/workflows/b.yml|b-rc',
      '.github/workflows/b.yml|z-rc',
    ]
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
});

test('タグの一覧に <種類>-v<整数> の形が無ければ error になり、読める参照を invalid に積まない', async () => {
  const result = await run([file('a.yml', `${IMAGE}:base-v4`)], ['latest', 'base', 'base-v']);
  assert.equal(result.error, true);
  assert.deepEqual(result.errors, [ERROR_MESSAGES.NO_VERSIONED_TAGS]);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(result.invalid, []);
});

test('タグの一覧が文字列の配列でなければ error になり、読めない参照だけ invalid に積む', async () => {
  for (const tags of [{ a: 1 }, 'base-v5', ['base-v5', 1]]) {
    const result = await run([file('a.yml', `${IMAGE}:base-v4\n${IMAGE}:base-v4-rc`)], tags);
    assert.equal(result.error, true);
    assert.deepEqual(result.errors, [
      ERROR_MESSAGES.TAGS_FETCH_FAILED(ERROR_MESSAGES.TAGS_NOT_STRING_ARRAY),
    ]);
    assert.deepEqual(result.stale, []);
    assert.deepEqual(
      result.invalid.map((i) => i.text),
      ['base-v4-rc']
    );
  }
});

test('種類ごとの最新の版は、版を数として比べて決める', async () => {
  const result = await run([file('a.yml', `${IMAGE}:base-v3`)], ['base-v3', 'base-v10', 'base-v9']);
  assert.deepEqual(tagsOf(result), ['base-v3->10']);
});

test('タグの一覧のうち、種類と版の形に合わないタグは除く', async () => {
  const tags = ['base-v3', 'base-v4', 'latest', 'base-v5-rc', 'base-v05'];
  const result = await run([file('a.yml', `${IMAGE}:base-v3`)], tags);
  assert.deepEqual(tagsOf(result), ['base-v3->4']);
});

test('版が 0 の参照とタグも読む', async () => {
  const result = await run([file('a.yml', `${IMAGE}:base-v0`)], ['base-v0', 'base-v1']);
  assert.deepEqual(tagsOf(result), ['base-v0->1']);
});

test('タグの一覧のうち、式を含むタグは除く', async () => {
  // 式を含むタグを種類として読むと、式の種類の参照の v9 が当たって判定できてしまう
  const result = await run(
    [file('a.yml', `${IMAGE}:\${{ matrix.k }}-v9`)],
    ['base-v3', '${{ x }}-v9']
  );
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => i.reason),
    [INVALID_REASONS.VERSION_NOT_FOUND]
  );
});

test('版の先頭に 0 を付けた参照は、読めない書き方として扱う', async () => {
  const result = await run([file('a.yml', `${IMAGE}:base-v03`)], ['base-v3', 'base-v5']);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => `${i.text}|${i.reason}`),
    [`base-v03|${INVALID_REASONS.UNREADABLE}`]
  );
});

test('種類に _ と . を含む参照も読む', async () => {
  const result = await run([file('a.yml', `${IMAGE}:a_b.c-v1`)], ['a_b.c-v1', 'a_b.c-v2']);
  assert.deepEqual(tagsOf(result), ['a_b.c-v1->2']);
});

test('文字列の種類が一覧に無ければ invalid に積み、error にせず、ほかを続ける', async () => {
  const files = [file('a.yml', `${IMAGE}:ghost-v1\n${IMAGE}:base-v4`)];
  const result = await run(files, ['base-v4', 'base-v5']);
  assert.equal(result.error, false);
  assert.deepEqual(
    result.invalid.map((i) => `${i.text}|${i.reason}`),
    [`ghost-v1|${INVALID_REASONS.KIND_NOT_FOUND}`]
  );
  assert.deepEqual(tagsOf(result), ['base-v4->5']);
});

test('文字列の種類の、一覧に無い版を指す参照は invalid に積む', async () => {
  const files = [file('a.yml', `${IMAGE}:base-v99\n${IMAGE}:base-v3`)];
  const result = await run(files, ['base-v4', 'base-v5']);
  assert.equal(result.error, false);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => `${i.text}|${i.reason}`),
    [
      `base-v3|${INVALID_REASONS.VERSION_NOT_FOUND}`,
      `base-v99|${INVALID_REASONS.VERSION_NOT_FOUND}`,
    ]
  );
});

test('式の種類の参照で、参照の版のタグを持つ種類が無ければ invalid に積み、error にしない', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:\${{ matrix.kind }}-v9`)];
  const result = await run(files, ['base-v4', 'e2e-v5']);
  assert.equal(result.error, false);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(
    result.invalid.map((i) => `${i.text}|${i.reason}`),
    [`\${{ matrix.kind }}-v9|${INVALID_REASONS.VERSION_NOT_FOUND}`]
  );
});

test('式の種類の参照で、式の外の文字列に合う種類が無ければ invalid に積む', async () => {
  const files = [file('a.yml', `image: ${IMAGE}:e2e-\${{ matrix.b }}-v1`)];
  const result = await run(files, ['base-v1']);
  assert.equal(result.error, false);
  assert.deepEqual(
    result.invalid.map((i) => i.reason),
    [INVALID_REASONS.KIND_NOT_FOUND]
  );
});

test('判定できない参照の理由は、場面ごとに違う', () => {
  assert.equal(new Set(Object.values(INVALID_REASONS)).size, Object.keys(INVALID_REASONS).length);
  assert.ok(Object.values(INVALID_REASONS).every((r) => typeof r === 'string' && r.length > 0));
});

test('判定できない参照には、理由が付く', async () => {
  const content = [
    `${IMAGE}:ghost-v1`,
    `${IMAGE}:base-v9`,
    `${IMAGE}:base-v4-rc`,
    `${IMAGE}:\${{ x }}-v9`,
  ].join('\n');
  const result = await run([file('a.yml', content)], ['base-v4']);
  assert.deepEqual(
    result.invalid.map((i) => `${i.text}|${i.reason}`),
    [
      `\${{ x }}-v9|${INVALID_REASONS.VERSION_NOT_FOUND}`,
      `base-v4-rc|${INVALID_REASONS.UNREADABLE}`,
      `base-v9|${INVALID_REASONS.VERSION_NOT_FOUND}`,
      `ghost-v1|${INVALID_REASONS.KIND_NOT_FOUND}`,
    ]
  );
});

test('読めない書き方は、出てくる 1 つずつ invalid に積み、error にしない', async () => {
  const content = [
    `a: ${IMAGE}:base-v4 b: ${IMAGE}:\${{ matrix.kind }}-v\${{ env.X }} c: ${IMAGE}:base-v4-rc`,
    `e: ${IMAGE}:base-v4@sha256:abc`,
    `f: ${IMAGE}:-v4`,
  ].join('\n');
  const result = await run([file('a.yml', content)], ['base-v4', 'base-v5']);
  assert.equal(result.error, false);
  assert.deepEqual(tagsOf(result), ['base-v4->5']);
  assert.deepEqual(
    result.invalid.map((i) => i.text),
    ['${{ matrix.kind }}-v${{ env.X }}', '-v4', 'base-v4-rc', 'base-v4@sha256:abc']
  );
});

test('判定できない参照の文字列は、空のこともある', async () => {
  const result = await run([file('a.yml', `d: "${IMAGE}:"`)], ['base-v5']);
  assert.deepEqual(
    result.invalid.map((i) => i.text),
    ['']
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

test('workflow もタグの一覧も失敗したら、読み取り、タグの一覧の順に errors に積む', async () => {
  const bothFailed = await checkCiImageTag({
    readFiles: async () => {
      throw new Error('読み取りの失敗');
    },
    getTags: async () => {
      throw new Error('取得の失敗');
    },
  });
  assert.deepEqual(bothFailed.errors, [
    ERROR_MESSAGES.WORKFLOWS_READ_FAILED('読み取りの失敗'),
    ERROR_MESSAGES.TAGS_FETCH_FAILED('取得の失敗'),
  ]);
  assert.deepEqual(bothFailed.stale, []);
  assert.deepEqual(bothFailed.invalid, []);

  // 取得はできたが形の合うタグが無いときも、読み取りの後に積む
  const readFailedAndNoShape = await checkCiImageTag({
    readFiles: async () => {
      throw new Error('読み取りの失敗');
    },
    getTags: async () => ['latest'],
  });
  assert.deepEqual(readFailedAndNoShape.errors, [
    ERROR_MESSAGES.WORKFLOWS_READ_FAILED('読み取りの失敗'),
    ERROR_MESSAGES.NO_VERSIONED_TAGS,
  ]);
});

test('参照が 1 つも無くても失敗にしない', async () => {
  const result = await run([file('a.yml', 'name: x\n')], ['base-v5']);
  assert.deepEqual(result, { error: false, stale: [], invalid: [], errors: [] });
  const none = await run([], ['base-v5']);
  assert.equal(none.error, false);
});

test('Link の rel に next を含む URL を、次のページとして読む', () => {
  const path = '/v2/nagiyu/nagiyu-platform/ci/tags/list?last=x';
  assert.equal(nextPageUrl(`<${path}>; rel="next"`), `https://ghcr.io${path}`);
  assert.equal(nextPageUrl(`<${path}>; rel=next`), `https://ghcr.io${path}`);
  assert.equal(nextPageUrl(`<${path}>; rel="next last"`), `https://ghcr.io${path}`);
  assert.equal(nextPageUrl(`<${path}>; rel="NEXT"`), `https://ghcr.io${path}`);
  assert.equal(nextPageUrl(`</a>; rel="prev", <${path}>; rel="next"`), `https://ghcr.io${path}`);
  assert.equal(nextPageUrl(`<${path}>; rel="prev"`), null);
  assert.equal(nextPageUrl(null), null);
});

test('Link の URL の中の , で切らない', () => {
  const path = '/v2/nagiyu/nagiyu-platform/ci/tags/list?last=a,b';
  assert.equal(nextPageUrl(`<${path}>; rel="next"`), `https://ghcr.io${path}`);
});

test('Link の相対の URL は、今のページの URL を基準に解決する', () => {
  assert.equal(
    nextPageUrl('<?last=a>; rel="next"', 'https://ghcr.io/v2/nagiyu/nagiyu-platform/ci/tags/list'),
    'https://ghcr.io/v2/nagiyu/nagiyu-platform/ci/tags/list?last=a'
  );
});

test('Link のオリジンが https://ghcr.io でなければ、失敗にする', () => {
  for (const url of [
    'https://example.com/x',
    'https://ghcr.io.example.com/x',
    'http://ghcr.io/x',
    'https://ghcr.io:8443/x',
    'https://ghcr.io@example.com/x',
  ]) {
    assert.throws(() => nextPageUrl(`<${url}>; rel="next"`), {
      message: ERROR_MESSAGES.FOREIGN_NEXT_PAGE(new URL(url).toString()),
    });
  }
});

/** fetch の代わり。URL ごとの応答を返し、呼ばれた URL とヘッダーを控える。 */
function fakeFetch(responses) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url: String(url), init });
    const r = typeof responses === 'function' ? responses(String(url)) : responses[String(url)];
    if (!r) {
      throw new Error(`想定しない URL: ${url}`);
    }
    return {
      ok: (r.status ?? 200) < 400,
      status: r.status ?? 200,
      json: async () => r.body,
      headers: { get: (name) => (name.toLowerCase() === 'link' ? (r.link ?? null) : null) },
    };
  };
  return { impl, calls };
}

const TOKEN_URL = 'https://ghcr.io/token?scope=repository:nagiyu/nagiyu-platform/ci:pull';
const TAGS_URL = 'https://ghcr.io/v2/nagiyu/nagiyu-platform/ci/tags/list';

test('タグの一覧は、トークンを付けて、Link を辿ってすべてのページを読む', async () => {
  const { impl, calls } = fakeFetch({
    [TOKEN_URL]: { body: { token: 't' } },
    [TAGS_URL]: {
      body: { tags: ['base-v1'] },
      link: '</v2/nagiyu/nagiyu-platform/ci/tags/list?last=base-v1>; rel="next"',
    },
    [`${TAGS_URL}?last=base-v1`]: { body: { tags: ['base-v2'] } },
  });
  assert.deepEqual(await fetchTags(impl), ['base-v1', 'base-v2']);
  assert.equal(calls.length, 3);
  assert.equal(calls[1].init.headers.Authorization, 'Bearer t');
  assert.equal(calls[2].init.headers.Authorization, 'Bearer t');
});

test('Link の相対の URL を、今のページの URL を基準に辿る', async () => {
  const { impl, calls } = fakeFetch({
    [TOKEN_URL]: { body: { token: 't' } },
    [TAGS_URL]: { body: { tags: ['base-v1'] }, link: '<?last=base-v1>; rel="next"' },
    [`${TAGS_URL}?last=base-v1`]: { body: { tags: ['base-v2'] } },
  });
  assert.deepEqual(await fetchTags(impl), ['base-v1', 'base-v2']);
  assert.equal(calls[2].url, `${TAGS_URL}?last=base-v1`);
});

test('タグの一覧が null のページは、タグが無いとして読む', async () => {
  const { impl } = fakeFetch({
    [TOKEN_URL]: { body: { token: 't' } },
    [TAGS_URL]: { body: { tags: null } },
  });
  assert.deepEqual(await fetchTags(impl), []);
});

const withToken = (tagsResponse) =>
  fakeFetch({ [TOKEN_URL]: { body: { token: 't' } }, [TAGS_URL]: tagsResponse }).impl;

test('トークンの取得に失敗したら、理由を添えて失敗にする', async () => {
  await assert.rejects(fetchTags(fakeFetch({ [TOKEN_URL]: { status: 500 } }).impl), {
    message: ERROR_MESSAGES.TOKEN_HTTP(500),
  });
});

test('トークンの応答にトークンが無ければ、理由を添えて失敗にする', async () => {
  for (const body of [{}, null]) {
    await assert.rejects(fetchTags(fakeFetch({ [TOKEN_URL]: { body } }).impl), {
      message: ERROR_MESSAGES.TOKEN_MISSING,
    });
  }
});

test('一覧の取得に失敗したら、理由を添えて失敗にする', async () => {
  await assert.rejects(fetchTags(withToken({ status: 404 })), {
    message: ERROR_MESSAGES.TAGS_HTTP(404),
  });
});

test('一覧の応答に tags が無ければ、理由を添えて失敗にする', async () => {
  for (const body of [{}, null]) {
    await assert.rejects(fetchTags(withToken({ body })), {
      message: ERROR_MESSAGES.TAGS_BODY_INVALID,
    });
  }
});

test('一覧の tags が配列でなければ、理由を添えて失敗にする', async () => {
  await assert.rejects(fetchTags(withToken({ body: { tags: 'x' } })), {
    message: ERROR_MESSAGES.TAGS_NOT_STRING_ARRAY,
  });
});

test('Link が GHCR の外を指すときは、そこへトークンを送らずに失敗にする', async () => {
  for (const url of [
    'https://example.com/x',
    'https://ghcr.io.example.com/x',
    'http://ghcr.io/x',
    'https://ghcr.io:8443/x',
    'https://ghcr.io@example.com/x',
  ]) {
    const { impl, calls } = fakeFetch({
      [TOKEN_URL]: { body: { token: 't' } },
      [TAGS_URL]: { body: { tags: ['base-v1'] }, link: `<${url}>; rel="next"` },
    });
    await assert.rejects(
      fetchTags(impl),
      { message: ERROR_MESSAGES.FOREIGN_NEXT_PAGE(new URL(url).toString()) },
      url
    );
    assert.deepEqual(
      calls.map((c) => c.url),
      [TOKEN_URL, TAGS_URL],
      url
    );
  }
});

test('ページが 100 を超えたら、101 ページ目を取りに行く前に失敗にする', async () => {
  const { impl, calls } = fakeFetch((url) =>
    url === TOKEN_URL
      ? { body: { token: 't' } }
      : { body: { tags: [] }, link: '</v2/nagiyu/nagiyu-platform/ci/tags/list?last=x>; rel="next"' }
  );
  await assert.rejects(fetchTags(impl), { message: ERROR_MESSAGES.TOO_MANY_PAGES });
  assert.equal(calls.length, 1 + 100);
});

test('ちょうど 100 ページで終わる一覧は、すべて読む', async () => {
  const { impl, calls } = fakeFetch((url) => {
    if (url === TOKEN_URL) {
      return { body: { token: 't' } };
    }
    const page = Number(new URL(url).searchParams.get('page') ?? '1');
    return {
      body: { tags: [`base-v${page}`] },
      link:
        page < 100
          ? `</v2/nagiyu/nagiyu-platform/ci/tags/list?page=${page + 1}>; rel="next"`
          : null,
    };
  });
  const tags = await fetchTags(impl);
  assert.deepEqual(
    tags,
    Array.from({ length: 100 }, (_, i) => `base-v${i + 1}`)
  );
  assert.equal(calls.length, 1 + 100);
});

const tempDirs = [];
after(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const SCRIPT = resolve(fileURLToPath(import.meta.url), '..', '..', 'check-ci-image-tag.mjs');
const runScript = (env) =>
  execFileSync('node', [SCRIPT], { encoding: 'utf8', env: { ...process.env, ...env } });

test('スクリプトは exit 0 で 1 行の JSON を出し、直下の *.yml と *.yaml の通常のファイルだけを見て、シンボリックリンクは見ない', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-image-tag-'));
  tempDirs.push(dir);
  const workflows = join(dir, '.github', 'workflows');
  mkdirSync(join(workflows, 'scripts'), { recursive: true });
  mkdirSync(join(workflows, 'g.yml'));
  writeFileSync(join(workflows, 'a.yml'), `container: ${IMAGE}:base-v4\n`);
  writeFileSync(join(workflows, 'b.yaml'), `container: ${IMAGE}:base-v3\n`);
  writeFileSync(join(workflows, 'c.md'), `${IMAGE}:base-v1\n`);
  writeFileSync(join(workflows, 'scripts', 'd.yml'), `${IMAGE}:base-v1\n`);
  writeFileSync(join(dir, 'outside.yml'), `${IMAGE}:base-v1\n`);
  symlinkSync(join(dir, 'outside.yml'), join(workflows, 'e.yml'));
  symlinkSync(join(dir, 'nowhere.yml'), join(workflows, 'f.yml'));
  const tagsFile = join(dir, 'tags.json');
  writeFileSync(tagsFile, JSON.stringify(['base-v1', 'base-v3', 'base-v4', 'base-v5']));
  const env = { CI_IMAGE_TAGS_FILE: tagsFile, WORKFLOWS_DIR: workflows };

  const lines = runScript(env).trim().split('\n');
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
});

test('スクリプトは、タグの一覧の取得に失敗しても exit 0 で 1 行の JSON を出す', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-image-tag-'));
  tempDirs.push(dir);
  const workflows = join(dir, '.github', 'workflows');
  mkdirSync(workflows, { recursive: true });
  writeFileSync(join(workflows, 'a.yml'), `container: ${IMAGE}:base-v4\n`);
  const tagsFile = join(dir, 'tags.json');
  writeFileSync(tagsFile, 'null');

  const lines = runScript({ CI_IMAGE_TAGS_FILE: tagsFile, WORKFLOWS_DIR: workflows })
    .trim()
    .split('\n');
  assert.equal(lines.length, 1);
  const result = JSON.parse(lines[0]);
  assert.equal(result.error, true);
  assert.deepEqual(result.stale, []);
  assert.equal(result.errors.length, 1);
});

test('スクリプトは、workflow のディレクトリが無ければ失敗として返す', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-image-tag-'));
  tempDirs.push(dir);
  const tagsFile = join(dir, 'tags.json');
  writeFileSync(tagsFile, JSON.stringify(['base-v5']));

  const result = JSON.parse(
    runScript({
      CI_IMAGE_TAGS_FILE: tagsFile,
      WORKFLOWS_DIR: join(dir, 'missing', 'workflows'),
    }).trim()
  );
  assert.equal(result.error, true);
  assert.deepEqual(result.stale, []);
  assert.deepEqual(result.invalid, []);
  assert.equal(result.errors.length, 1);
});

test('スクリプトの出力の file は、workflow のディレクトリの 2 つ上からのパスになる', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-image-tag-'));
  tempDirs.push(dir);
  const workflows = join(dir, 'x', 'y');
  mkdirSync(workflows, { recursive: true });
  writeFileSync(join(workflows, 'a.yml'), `container: ${IMAGE}:base-v4\n`);
  const tagsFile = join(dir, 'tags.json');
  writeFileSync(tagsFile, JSON.stringify(['base-v4', 'base-v5']));

  const result = JSON.parse(
    runScript({ CI_IMAGE_TAGS_FILE: tagsFile, WORKFLOWS_DIR: workflows }).trim()
  );
  assert.deepEqual(
    result.stale.map((s) => s.file),
    ['x/y/a.yml']
  );
});

test('取得の失敗の理由は、失敗の中身を添えて errors まで届く', async () => {
  const cases = [
    [fakeFetch({ [TOKEN_URL]: { status: 500 } }).impl, '500'],
    [withToken({ status: 404 }), '404'],
    [withToken({ body: { tags: [] }, link: '<https://example.com/x>; rel="next"' }), 'example.com'],
  ];
  for (const [impl, part] of cases) {
    const result = await checkCiImageTag({
      readFiles: async () => [],
      getTags: () => fetchTags(impl),
    });
    assert.equal(result.errors.length, 1, part);
    assert.ok(result.errors[0].includes(part), part);
  }
});

test('形の合うタグが無いときと、それ以外の一覧の失敗とで、理由を書き分ける', async () => {
  const noShape = await run([], ['latest']);
  const notArray = await run([], 'x');
  const fetchFailed = await checkCiImageTag({
    readFiles: async () => [],
    getTags: async () => {
      throw new Error('取得の失敗');
    },
  });
  assert.deepEqual(noShape.errors, [ERROR_MESSAGES.NO_VERSIONED_TAGS]);
  // 形の合うタグが無いのは、取得し直しても直らないので、取得の失敗と別に、公開の結果を確かめるよう促す
  const fetchFailedPrefix = ERROR_MESSAGES.TAGS_FETCH_FAILED('\0').split('\0')[0];
  assert.ok(!noShape.errors[0].startsWith(fetchFailedPrefix));
  assert.match(noShape.errors[0], /公開.*確かめ/);
  assert.deepEqual(notArray.errors, [
    ERROR_MESSAGES.TAGS_FETCH_FAILED(ERROR_MESSAGES.TAGS_NOT_STRING_ARRAY),
  ]);
  assert.deepEqual(fetchFailed.errors, [ERROR_MESSAGES.TAGS_FETCH_FAILED('取得の失敗')]);
});

test('形の合うタグが無いときも、読めない書き方の参照は invalid に積む', async () => {
  const result = await run([file('a.yml', `${IMAGE}:base-v4\n${IMAGE}:base-v4-rc`)], ['latest']);
  assert.deepEqual(
    result.invalid.map((i) => i.text),
    ['base-v4-rc']
  );
});

test('NBSP の直後の # は、コメントの始まりにしない', () => {
  const content = `run: echo x\u00a0#${IMAGE}:base-v1`;
  assert.deepEqual(
    findReferences([file('a.yml', content)]).map((r) => r.version),
    [1]
  );
});

test('U+2028・U+2029 では行を分けない', () => {
  const content = [`a: x\u2028# ${IMAGE}:base-v1`, `b: x\u2029# ${IMAGE}:base-v2`].join('\n');
  assert.deepEqual(
    findReferences([file('a.yml', content)]).map((r) => r.version),
    [1, 2]
  );
});

test('全角の空白の直後の # は、コメントの始まりにしない', () => {
  const content = `container: ${IMAGE}:base-v3\u3000#${IMAGE}:base-v1`;
  assert.deepEqual(
    findReferences([file('a.yml', content)]).map((r) => r.version),
    [1]
  );
});

test('CR だけの改行も行を分け、前の行のコメントを次の行に続けない', () => {
  const content = `a: x #c\rimage: ${IMAGE}:base-v4`;
  assert.deepEqual(
    findReferences([file('a.yml', content)]).map((r) => r.version),
    [4]
  );
});

test('CR だけの改行のあとの行頭の # も、コメントの始まりにする', () => {
  const content = `container: ${IMAGE}:base-v3\r# ${IMAGE}:base-v1\r\nimage: ${IMAGE}:base-v4\r\n`;
  assert.deepEqual(
    findReferences([file('a.yml', content)]).map((r) => r.version),
    [3, 4]
  );
});
