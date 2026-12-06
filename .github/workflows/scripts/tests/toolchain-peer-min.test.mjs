import assert from 'node:assert/strict';
import { test } from 'node:test';
import { minSpecs, minVersion } from '../toolchain-peer-min.mjs';

test('^x.y.z と ~x.y.z は書かれた版が下限', () => {
  assert.equal(minVersion('a', '^30.5.2'), '30.5.2');
  assert.equal(minVersion('a', '~6.0.3'), '6.0.3');
});

test('完全一致の x.y.z はその版が下限', () => {
  assert.equal(minVersion('a', '1.65.1'), '1.65.1');
});

test('^N は minor と patch を 0 として下限にする', () => {
  assert.equal(minVersion('a', '^30'), '30.0.0');
});

test('読めない書き方は落ちる', () => {
  for (const range of ['*', '>=6', '^6 || ^7', '6.0', '~6', 'latest', '^6.0.3-beta.1']) {
    assert.throws(() => minVersion('a', range), /読めません/, range);
  }
});

test('全項目を name@version の並びにする', () => {
  assert.deepEqual(minSpecs({ typescript: '~6.0.3', '@types/node': '^26.6.6' }), [
    'typescript@6.0.3',
    '@types/node@26.6.6',
  ]);
});

test('peerDependencies が空なら落ちる', () => {
  assert.throws(() => minSpecs({}), /空です/);
  assert.throws(() => minSpecs(undefined), /空です/);
});
