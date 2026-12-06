import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkCiImage, imageMajor, parseEngineRange, scanDockerfile } from '../check-ci-image-toolchain.mjs';

const DOCKERFILE = [
  'ARG PLAYWRIGHT_VERSION=1.65.1',
  '',
  'FROM node:26-slim AS base',
  'FROM base AS chromium',
  'ARG PLAYWRIGHT_VERSION',
  'FROM base AS webkit',
].join('\n');

const PKG = { engines: { node: '>=26 <27' }, peerDependencies: { '@playwright/test': '1.65.1' } };

test('Dockerfile から最初の ARG と node の FROM を読む (前のステージ参照は除く)', () => {
  const { playwright, nodeFroms } = scanDockerfile(DOCKERFILE);
  assert.deepEqual(playwright, { line: 1, version: '1.65.1' });
  assert.deepEqual(nodeFroms, [{ line: 3, image: 'node:26-slim' }]);
});

test('imageMajor はタグの先頭のメジャーを読む', () => {
  assert.equal(imageMajor('node:26-slim'), '26');
  assert.equal(imageMajor('node:26.1.0'), '26');
  assert.equal(imageMajor('node:26'), '26');
  assert.equal(imageMajor('node:lts'), null);
});

test('parseEngineRange は >=A <B を読む', () => {
  assert.deepEqual(parseEngineRange('>=26 <27'), { min: 26, max: 26 });
  assert.deepEqual(parseEngineRange('>=26.0.0 <27.0.0'), { min: 26, max: 26 });
  assert.deepEqual(parseEngineRange('>=26 <27.1.0'), { min: 26, max: 27 });
  assert.deepEqual(parseEngineRange('>=24 <27'), { min: 24, max: 26 });
});

test('parseEngineRange は読めない書き方で null', () => {
  for (const range of ['^26', '26', '>=26', '>=26 <27 || >=28', '>26 <27', '*']) {
    assert.equal(parseEngineRange(range), null, range);
  }
});

test('そろっていれば通る', () => {
  assert.deepEqual(checkCiImage(DOCKERFILE, PKG), []);
});

test('Playwright の版がずれると行番号つきで落ちる', () => {
  const errors = checkCiImage(DOCKERFILE.replace('1.65.1', '1.64.0'), PKG);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].line, 1);
  assert.match(errors[0].message, /1\.64\.0.*1\.65\.1/);
});

test('Node のメジャーが範囲の外なら落ちる', () => {
  const errors = checkCiImage(DOCKERFILE.replace('node:26-slim', 'node:24-slim'), PKG);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].line, 3);
  assert.match(errors[0].message, /範囲の外/);
});

test('toolchain の Playwright が完全一致でなければ落ちる', () => {
  const errors = checkCiImage(DOCKERFILE, { ...PKG, peerDependencies: { '@playwright/test': '^1.65.1' } });
  assert.match(errors[0].message, /読めません/);
});

test('engines.node が読めなければ落ちる', () => {
  const errors = checkCiImage(DOCKERFILE, { ...PKG, engines: { node: '^26' } });
  assert.match(errors[0].message, /読めません/);
});

test('Dockerfile に ARG・node の FROM が無ければ落ちる', () => {
  const errors = checkCiImage('FROM ubuntu:24.04\n', PKG);
  assert.equal(errors.length, 2);
});

test('node のタグを読めなければ落ちる', () => {
  const errors = checkCiImage(DOCKERFILE.replace('node:26-slim', 'node:lts-slim'), PKG);
  assert.match(errors[0].message, /メジャー版を読めません/);
});

test('toolchain が両方とも持たなければ落ちる', () => {
  assert.equal(checkCiImage(DOCKERFILE, {}).length, 1);
  assert.equal(checkCiImage(DOCKERFILE, { peerDependencies: { jest: '^30' } }).length, 1);
});

test('片方だけ宣言していれば、その分だけ検査する', () => {
  assert.deepEqual(checkCiImage(DOCKERFILE, { engines: PKG.engines }), []);
  assert.deepEqual(checkCiImage(DOCKERFILE, { peerDependencies: PKG.peerDependencies }), []);
});
