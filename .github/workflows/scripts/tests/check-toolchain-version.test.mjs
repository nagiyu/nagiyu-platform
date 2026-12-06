import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkVersion, compareVersions, parseVersion } from '../check-toolchain-version.mjs';

const pkg = (version, peer = '^1.0.0') => ({ name: 'x', version, peerDependencies: { a: peer } });

test('版の大小を比べる', () => {
  assert.ok(compareVersions('0.2.0', '0.1.9') > 0);
  assert.ok(compareVersions('1.0.0', '0.9.9') > 0);
  assert.ok(compareVersions('0.1.0', '0.1.1') < 0);
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
  assert.ok(compareVersions('0.10.0', '0.9.0') > 0);
});

test('プレリリースは同じ x.y.z の正式版より小さい', () => {
  assert.ok(compareVersions('0.2.0-next.0', '0.2.0') < 0);
  assert.ok(compareVersions('0.2.0', '0.2.0-next.0') > 0);
  assert.ok(compareVersions('0.2.0-next.1', '0.2.0-next.0') > 0);
  assert.ok(compareVersions('0.2.0-next.10', '0.2.0-next.9') > 0);
  assert.ok(compareVersions('0.2.0-next', '0.2.0-next.0') < 0);
  assert.ok(compareVersions('0.2.0-1', '0.2.0-alpha') < 0);
  assert.ok(compareVersions('0.2.0-alpha', '0.2.0-beta') < 0);
  assert.ok(compareVersions('0.2.0-next.0', '0.1.0') > 0);
});

test('読めない版は落ちる', () => {
  for (const v of ['', '1', '1.2', 'v1.2.3', '1.2.3.4', '1.2.3-', '^1.2.3', 'latest']) {
    assert.throws(() => parseVersion(v), /読めません/, v);
  }
  assert.throws(() => checkVersion(pkg('0.1.0'), pkg('abc', '^2.0.0')), /読めません/);
});

test('比較元が無ければ (初回) 通す', () => {
  assert.deepEqual(checkVersion(null, pkg('0.1.0')), []);
});

test('中身が同じなら version が同じでも通す', () => {
  assert.deepEqual(checkVersion(pkg('0.1.0'), pkg('0.1.0')), []);
});

test('キーの順が違うだけなら変更とみなさない', () => {
  const a = { name: 'x', version: '0.1.0' };
  const b = { version: '0.1.0', name: 'x' };
  assert.deepEqual(checkVersion(a, b), []);
});

test('中身が変わって version が同じなら落ちる', () => {
  const errors = checkVersion(pkg('0.1.0'), pkg('0.1.0', '^2.0.0'));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /上げてください/);
});

test('version が下がったら落ちる', () => {
  const errors = checkVersion(pkg('0.2.0'), pkg('0.1.0', '^2.0.0'));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /大きくありません/);
});

test('version が上がっていれば通す', () => {
  assert.deepEqual(checkVersion(pkg('0.1.0'), pkg('0.1.1', '^2.0.0')), []);
  assert.deepEqual(checkVersion(pkg('0.1.0'), pkg('0.2.0-next.0', '^2.0.0')), []);
});
