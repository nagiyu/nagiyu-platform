import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  checkRange,
  exceedsRange,
  latestNodeLts,
  nodeUpperMajor,
  upperBound,
} from '../check-toolchain-range.mjs';

const NODE_INDEX = [
  { version: 'v28.0.0', lts: false },
  { version: 'v27.1.0', lts: false },
  { version: 'v26.4.0', lts: 'Xxx' },
  { version: 'v24.9.0', lts: 'Yyy' },
];

const run = (pkg, latest, index = NODE_INDEX) =>
  checkRange({
    pkg,
    getLatest: async (name) => {
      const v = latest[name];
      if (v === undefined) throw new Error(`${name} の最新の版を取得できません: テスト`);
      return v;
    },
    getNodeIndex: async () => index,
  });

test('範囲の上限を求める', () => {
  assert.deepEqual(upperBound('a', '^30.5.2'), [31, 0, 0]);
  assert.deepEqual(upperBound('a', '^30'), [31, 0, 0]);
  assert.deepEqual(upperBound('a', '^0.3.1'), [0, 4, 0]);
  assert.deepEqual(upperBound('a', '^0.0.3'), [0, 0, 4]);
  assert.deepEqual(upperBound('a', '^0'), [1, 0, 0]);
  assert.deepEqual(upperBound('a', '~6.0.3'), [6, 1, 0]);
  assert.deepEqual(upperBound('a', '1.65.1'), [1, 65, 2]);
});

test('範囲の内の版は出さず、上限以上の版を出す', () => {
  assert.equal(exceedsRange('a', '^30.5.2', '30.9.0'), false);
  assert.equal(exceedsRange('a', '^30.5.2', '31.0.0'), true);
  assert.equal(exceedsRange('a', '~6.0.3', '6.0.9'), false);
  assert.equal(exceedsRange('a', '~6.0.3', '6.1.0'), true);
  assert.equal(exceedsRange('a', '1.65.1', '1.65.1'), false);
  assert.equal(exceedsRange('a', '1.65.1', '1.66.0'), true);
});

test('プレリリースの latest は比較から除外する', () => {
  assert.equal(exceedsRange('a', '^1.0.0', '2.0.0-beta.1'), null);
});

test('読めない版は落ちる', () => {
  assert.throws(() => exceedsRange('a', '^1.0.0', 'abc'), /読めません/);
});

test('Node の範囲は >=A <B だけ読む', () => {
  assert.equal(nodeUpperMajor('>=26 <27'), 27);
  for (const range of ['^26', '>=26', '>=26.1.0 <27', '26 || 27']) {
    assert.throws(() => nodeUpperMajor(range), /読めません/, range);
  }
});

test('Node は lts が false でない最新の版を選ぶ', () => {
  assert.equal(latestNodeLts(NODE_INDEX), '26.4.0');
  assert.throws(() => latestNodeLts([{ version: 'v28.0.0', lts: false }]), /LTS/);
  assert.throws(() => latestNodeLts({}), /読めません/);
});

const PKG = {
  peerDependencies: { typescript: '~6.0.3', jest: '^30.5.2' },
  engines: { node: '>=26 <27' },
};

test('範囲の外の道具と Node を出す', async () => {
  const result = await run(PKG, { typescript: '7.0.1', jest: '30.6.0' }, [
    { version: 'v28.1.0', lts: 'Zzz' },
  ]);
  assert.equal(result.error, false);
  assert.deepEqual(result.outOfRange, [
    { name: 'typescript', range: '~6.0.3', latest: '7.0.1' },
    { name: 'node', range: '>=26 <27', latest: '28.1.0' },
  ]);
});

test('範囲の中なら何も出さない', async () => {
  const result = await run(PKG, { typescript: '6.0.5', jest: '30.6.0' });
  assert.deepEqual(result, { error: false, outOfRange: [], errors: [] });
});

test('取得に失敗したものは errors に積み、ほかは続ける', async () => {
  const result = await run(PKG, { jest: '31.0.0' }, 'not-an-array');
  assert.equal(result.error, true);
  assert.equal(result.errors.length, 2);
  assert.match(result.errors[0], /typescript/);
  assert.deepEqual(result.outOfRange, [{ name: 'jest', range: '^30.5.2', latest: '31.0.0' }]);
});

test('読めない範囲は取得せずに errors に積む', async () => {
  let called = false;
  const result = await checkRange({
    pkg: { peerDependencies: { a: '>=6' }, engines: { node: '^26' } },
    getLatest: async () => {
      called = true;
      return '1.0.0';
    },
    getNodeIndex: async () => NODE_INDEX,
  });
  assert.equal(called, false);
  assert.equal(result.error, true);
  assert.equal(result.errors.length, 2);
  assert.match(result.errors[0], /読めません/);
  assert.match(result.errors[1], /読めません/);
});

test('peerDependencies が空なら失敗にする', async () => {
  const result = await run({ peerDependencies: {}, engines: { node: '>=26 <27' } }, {});
  assert.equal(result.error, true);
});

test('フィクスチャを渡すと、スクリプトは失敗しても exit 0 で 1 行の JSON を出す', () => {
  const dir = mkdtempSync(join(tmpdir(), 'toolchain-range-'));
  const latestFile = join(dir, 'latest.json');
  const indexFile = join(dir, 'index.json');
  const all = { typescript: '7.0.0', eslint: '10.15.0', prettier: '3.10.1', jest: '30.5.2',
    'ts-jest': '29.4.15', 'ts-node': '10.9.2', '@types/jest': '30.0.0', '@types/node': '26.6.6' };
  // @playwright/test は null (取得失敗)
  writeFileSync(latestFile, JSON.stringify({ ...all, '@playwright/test': null }));
  writeFileSync(indexFile, JSON.stringify(NODE_INDEX));
  const script = resolve(fileURLToPath(import.meta.url), '..', '..', 'check-toolchain-range.mjs');
  const out = execFileSync('node', [script], {
    encoding: 'utf8',
    env: { ...process.env, TOOLCHAIN_LATEST_FILE: latestFile, NODE_INDEX_FILE: indexFile },
  });
  const lines = out.trim().split('\n');
  assert.equal(lines.length, 1);
  const result = JSON.parse(lines[0]);
  assert.equal(result.error, true);
  assert.deepEqual(result.outOfRange.map((o) => o.name), ['typescript']);
  assert.match(result.errors[0], /@playwright\/test/);
});
