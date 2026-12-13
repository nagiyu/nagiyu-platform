/**
 * Claude Code on the web の Setup Script の正本 (`.claude/environments/*.sh`) を検査するスクリプト。
 *
 * 正本は claude.ai の画面へ貼る 1 枚で完結させるため、Node と Playwright の版を直書きしており、
 * `.node-version` やルートの package.json を上げても追従漏れに気づけない。
 * また画面に貼る前に鍵へ置き換える印を持つので、鍵そのものが正本に混ざる事故も止める。
 * npm の依存を増やさないため、Node の標準モジュールだけで書く。
 *
 * 使い方:
 *   node .github/workflows/scripts/check-claude-env.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
// 実行場所に依存せず、リポジトリ内のファイルを解決するため
const REPO_ROOT = resolve(SCRIPT_DIR, '..', '..', '..');

const ENV_DIR = '.claude/environments';
const NODE_VERSION_FILE = '.node-version';
const PACKAGE_JSON = 'package.json';
const PLAYWRIGHT_PACKAGE = '@playwright/test';

/** 貼る前に鍵へ置き換える印 */
export const KEY_PLACEHOLDERS = ['__NAGIYU_CLAUDE_KEY_ID__', '__NAGIYU_CLAUDE_KEY_SECRET__'];

const ACCESS_KEY_ID_PATTERN = /(AKIA|ASIA)[A-Z0-9]{16}/;

const MESSAGES = {
  BASE_UNREADABLE: `${NODE_VERSION_FILE} からメジャー版を読めません (例: 26)`,
  PLAYWRIGHT_BASE_UNREADABLE: `${PACKAGE_JSON} の devDependencies から ${PLAYWRIGHT_PACKAGE} の版を読めません`,
  NO_SCRIPT: `${ENV_DIR}/*.sh が 1 つもありません (検査の対象が空です)`,
  NODE_MAJOR_MISSING: `NODE_MAJOR= の行がありません。Node の版を、${NODE_VERSION_FILE} と同じメジャーで書いてください`,
  NODE_MAJOR_MISMATCH: (found, expected) =>
    `NODE_MAJOR が ${found} ですが、${NODE_VERSION_FILE} は ${expected} です。そろえてください`,
  PLAYWRIGHT_MISMATCH: (found, expected) =>
    `PLAYWRIGHT_VERSION が ${found} ですが、${PACKAGE_JSON} の ${PLAYWRIGHT_PACKAGE} は ${expected} です。そろえてください`,
  ACCESS_KEY_FOUND: 'AWS のアクセスキー ID の形の文字列があります。鍵は正本に書かず、印のままにしてください',
  PLACEHOLDER_MISSING: (placeholder) =>
    `aws_secret_access_key を書いていますが、印 ${placeholder} がありません。鍵は印で差し込む形にしてください`,
  OK: (count) => `${count} 件の Setup Script が、版・鍵の検査を通りました`,
  FAILED: (count) => `Setup Script に問題が ${count} 件あります`,
};

/**
 * メジャー版の文字列 (`26`、`v26.13.0` など) からメジャーを取り出す。
 * @param {string} text
 * @returns {string | null}
 */
export function parseMajor(text) {
  const match = text.trim().match(/^v?(\d+)(?:\.\d+)*$/);
  return match ? match[1] : null;
}

/**
 * package.json の内容から @playwright/test の版を取り出す。
 * @param {string} text package.json の中身
 * @returns {string | null}
 */
export function parsePlaywrightVersion(text) {
  try {
    const version = JSON.parse(text)?.devDependencies?.[PLAYWRIGHT_PACKAGE];
    return typeof version === 'string' ? version : null;
  } catch {
    return null;
  }
}

/**
 * スクリプトの先頭付近の `NAME=値` の代入から値を取り出す。
 * @param {string} content
 * @param {string} name
 * @returns {string | null}
 */
export function readAssignment(content, name) {
  const match = content.match(new RegExp(`^${name}=['"]?([^'"\\s#]+)['"]?`, 'm'));
  return match ? match[1] : null;
}

/**
 * 1 つの Setup Script の検査結果を、エラーメッセージの配列にする。
 * @param {string} content スクリプトの中身
 * @param {{ nodeMajor: string, playwrightVersion: string | null }} expected 基準の版
 * @returns {string[]}
 */
export function checkScript(content, expected) {
  const errors = [];

  const nodeMajor = readAssignment(content, 'NODE_MAJOR');
  if (nodeMajor === null) {
    errors.push(MESSAGES.NODE_MAJOR_MISSING);
  } else if (nodeMajor !== expected.nodeMajor) {
    errors.push(MESSAGES.NODE_MAJOR_MISMATCH(nodeMajor, expected.nodeMajor));
  }

  const playwright = readAssignment(content, 'PLAYWRIGHT_VERSION');
  if (playwright !== null && playwright !== expected.playwrightVersion) {
    errors.push(MESSAGES.PLAYWRIGHT_MISMATCH(playwright, expected.playwrightVersion ?? '(読めません)'));
  }

  if (ACCESS_KEY_ID_PATTERN.test(content)) {
    errors.push(MESSAGES.ACCESS_KEY_FOUND);
  }

  if (content.includes('aws_secret_access_key')) {
    for (const placeholder of KEY_PLACEHOLDERS) {
      if (!content.includes(placeholder)) errors.push(MESSAGES.PLACEHOLDER_MISSING(placeholder));
    }
  }

  return errors;
}

function main() {
  const nodeMajor = parseMajor(readFileSync(join(REPO_ROOT, NODE_VERSION_FILE), 'utf8'));
  if (!nodeMajor) {
    console.error(`::error file=${NODE_VERSION_FILE}::${MESSAGES.BASE_UNREADABLE}`);
    return 1;
  }
  const playwrightVersion = parsePlaywrightVersion(readFileSync(join(REPO_ROOT, PACKAGE_JSON), 'utf8'));
  if (!playwrightVersion) {
    console.error(`::error file=${PACKAGE_JSON}::${MESSAGES.PLAYWRIGHT_BASE_UNREADABLE}`);
    return 1;
  }

  const files = readdirSync(join(REPO_ROOT, ENV_DIR))
    .filter((name) => name.endsWith('.sh'))
    .sort();
  if (files.length === 0) {
    console.error(`::error::${MESSAGES.NO_SCRIPT}`);
    return 1;
  }

  let count = 0;
  for (const name of files) {
    const path = `${ENV_DIR}/${name}`;
    const errors = checkScript(readFileSync(join(REPO_ROOT, path), 'utf8'), { nodeMajor, playwrightVersion });
    for (const message of errors) {
      console.error(`::error file=${path}::${message}`);
    }
    count += errors.length;
  }
  if (count > 0) {
    console.error(MESSAGES.FAILED(count));
    return 1;
  }
  console.log(MESSAGES.OK(files.length));
  return 0;
}

// テストから import したときに検査を走らせないため
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
