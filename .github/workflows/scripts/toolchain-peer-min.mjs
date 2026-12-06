/**
 * `@nagiyu/toolchain` の peerDependencies から、各道具の範囲の下限を求めるスクリプト。
 *
 * 範囲の下限でも道具が組み合わせて動くことを CI で確かめるため、
 * `npm install` にそのまま渡せる `name@version` の並びを標準出力に出す。
 * 範囲の書き方を読み違えると下限でない版を確かめてしまうため、
 * 読めない書き方は黙って通さず落とす。
 * npm の依存を増やさないため、Node の標準モジュールだけで書く。
 *
 * 使い方:
 *   node .github/workflows/scripts/toolchain-peer-min.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
// 実行場所に依存せず、リポジトリ内のファイルを解決するため
const REPO_ROOT = resolve(SCRIPT_DIR, '..', '..', '..');

const PACKAGE_JSON = 'packages/toolchain/package.json';

const ERROR_MESSAGES = {
  UNSUPPORTED_RANGE: (name, range) =>
    `${name} の範囲 "${range}" を読めません。対応する書き方は ^x.y.z / ~x.y.z / ^N / x.y.z (完全一致) だけです。` +
    '新しい書き方を使うなら、下限の求め方を toolchain-peer-min.mjs に足してください',
  NO_PEERS: 'peerDependencies が空です (確かめる対象がありません)',
};

/**
 * 範囲の下限の版を返す。
 * @param {string} name 道具の名前 (エラーメッセージ用)
 * @param {string} range `^x.y.z` / `~x.y.z` / `^N` / `x.y.z` (完全一致) のいずれか
 * @returns {string}
 */
export function minVersion(name, range) {
  // 完全一致は、その版が下限かつ上限になる
  const exact = range.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (exact) {
    return range;
  }
  const match = range.match(/^[\^~](\d+)(?:\.(\d+)\.(\d+))?$/);
  if (!match) {
    throw new Error(ERROR_MESSAGES.UNSUPPORTED_RANGE(name, range));
  }
  // `~N` の欠けた minor・patch は 0 として下限になるが、`~N` は曖昧なので受けない
  if (range.startsWith('~') && match[2] === undefined) {
    throw new Error(ERROR_MESSAGES.UNSUPPORTED_RANGE(name, range));
  }
  return `${match[1]}.${match[2] ?? '0'}.${match[3] ?? '0'}`;
}

/**
 * peerDependencies の全項目を `name@下限` の並びにする。
 * @param {Record<string, string>} peers
 * @returns {string[]}
 */
export function minSpecs(peers) {
  const entries = Object.entries(peers ?? {});
  if (entries.length === 0) {
    throw new Error(ERROR_MESSAGES.NO_PEERS);
  }
  return entries.map(([name, range]) => `${name}@${minVersion(name, range)}`);
}

function main() {
  try {
    const pkg = JSON.parse(readFileSync(resolve(REPO_ROOT, PACKAGE_JSON), 'utf8'));
    console.log(minSpecs(pkg.peerDependencies).join(' '));
    return 0;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
