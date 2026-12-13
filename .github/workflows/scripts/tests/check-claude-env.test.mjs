import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkScript,
  KEY_PLACEHOLDERS,
  parseMajor,
  parsePlaywrightVersion,
  readAssignment,
} from '../check-claude-env.mjs';

const EXPECTED = { nodeMajor: '26', playwrightVersion: '1.65.2' };

test('parseMajor は .node-version からメジャーを読む', () => {
  assert.equal(parseMajor('26\n'), '26');
  assert.equal(parseMajor('v26.13.0'), '26');
  assert.equal(parseMajor('lts/*'), null);
});

test('parsePlaywrightVersion は devDependencies から版を読む', () => {
  assert.equal(parsePlaywrightVersion('{"devDependencies":{"@playwright/test":"1.65.2"}}'), '1.65.2');
  assert.equal(parsePlaywrightVersion('{"devDependencies":{}}'), null);
  assert.equal(parsePlaywrightVersion('not json'), null);
});

test('readAssignment は代入の値を読む', () => {
  assert.equal(readAssignment('NODE_MAJOR=26\n', 'NODE_MAJOR'), '26');
  assert.equal(readAssignment("X='a'\n", 'X'), 'a');
  assert.equal(readAssignment('# NODE_MAJOR=26\n', 'NODE_MAJOR'), null);
});

test('版が一致し鍵が無ければ通る', () => {
  assert.deepEqual(checkScript('NODE_MAJOR=26\n', EXPECTED), []);
  assert.deepEqual(checkScript('NODE_MAJOR=26\nPLAYWRIGHT_VERSION=1.65.2\n', EXPECTED), []);
});

test('NODE_MAJOR が無ければ落ちる', () => {
  assert.equal(checkScript('echo hi\n', EXPECTED).length, 1);
});

test('NODE_MAJOR が違えば落ちる', () => {
  const errors = checkScript('NODE_MAJOR=24\n', EXPECTED);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /24/);
});

test('PLAYWRIGHT_VERSION が違えば落ちる', () => {
  const errors = checkScript('NODE_MAJOR=26\nPLAYWRIGHT_VERSION=1.60.0\n', EXPECTED);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /1\.60\.0/);
});

test('アクセスキー ID の形があれば落ちる', () => {
  assert.equal(checkScript('NODE_MAJOR=26\nK=AKIAABCDEFGHIJKLMNOP\n', EXPECTED).length, 1);
  assert.equal(checkScript('NODE_MAJOR=26\nK=ASIAABCDEFGHIJKLMNOP\n', EXPECTED).length, 1);
});

test('aws_secret_access_key を書くのに印が無ければ落ちる', () => {
  const errors = checkScript('NODE_MAJOR=26\naws_secret_access_key = x\n', EXPECTED);
  assert.equal(errors.length, KEY_PLACEHOLDERS.length);
});

test('aws_secret_access_key を書き、印が両方あれば通る', () => {
  const content = `NODE_MAJOR=26\n${KEY_PLACEHOLDERS.join('\n')}\naws_secret_access_key = x\n`;
  assert.deepEqual(checkScript(content, EXPECTED), []);
});
