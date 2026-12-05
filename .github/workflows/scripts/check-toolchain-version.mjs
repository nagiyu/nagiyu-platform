/**
 * `@nagiyu/toolchain` の package.json を変えた PR で、version の上げ忘れを検出するスクリプト。
 *
 * このパッケージは develop に入った時点で npm に出し、同じ版は再 publish できない。
 * 上げ忘れたまま取り込むと、peerDependencies だけ変わって利用側には届かないため、
 * 中身が変わっているのに version が base と同じ (または下がった) PR をマージ前に落とす。
 * 読めない版は黙って通さず落とす。
 * npm の依存を増やさないため、Node の標準モジュールだけで書く。
 *
 * 使い方:
 *   node .github/workflows/scripts/check-toolchain-version.mjs <base-ref>
 *   (引数の代わりに環境変数 BASE_REF でも渡せる)
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
// 実行場所に依存せず、リポジトリ内のファイルを解決するため
const REPO_ROOT = resolve(SCRIPT_DIR, '..', '..', '..');

const PACKAGE_JSON = 'packages/toolchain/package.json';

const ERROR_MESSAGES = {
  NO_BASE_REF: '比較元の ref を指定してください (引数か環境変数 BASE_REF)',
  UNREADABLE_VERSION: (version) => `version "${version}" を読めません。x.y.z か x.y.z-prerelease の形で書いてください`,
  VERSION_NOT_BUMPED: (version) =>
    `${PACKAGE_JSON} の中身が変わっていますが、version が比較元と同じ (${version}) です。` +
    'develop に入った時点で npm に出すため、中身を変える PR では version を上げてください',
  VERSION_NOT_GREATER: (base, current) =>
    `version が比較元 (${base}) より大きくありません (${current})。上げるか、元に戻してください`,
};

/**
 * semver を読む (ビルドメタデータは比較に影響しないため受けない)。
 * @param {string} version
 * @returns {{ core: number[], pre: string[] | null }}
 */
export function parseVersion(version) {
  const match = String(version).match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/);
  if (!match) {
    throw new Error(ERROR_MESSAGES.UNREADABLE_VERSION(version));
  }
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    pre: match[4] === undefined ? null : match[4].split('.'),
  };
}

/**
 * semver の優先順位で比べる。a が大きければ正、小さければ負、同じなら 0。
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    if (x.core[i] !== y.core[i]) return x.core[i] - y.core[i];
  }
  // プレリリースは、同じ x.y.z の正式版より小さい
  if (x.pre === null || y.pre === null) {
    return x.pre === y.pre ? 0 : x.pre === null ? 1 : -1;
  }
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];
    // 要素が少ないほうが小さい
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    if (p === q) continue;
    const pNum = /^\d+$/.test(p);
    const qNum = /^\d+$/.test(q);
    if (pNum && qNum) return Number(p) - Number(q);
    // 数字だけの識別子は英数字を含むものより小さい
    if (pNum !== qNum) return pNum ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

/**
 * 比較元と今の package.json から、版の上げ忘れを判定する。
 * @param {object | null} base 比較元の package.json (無ければ null。初回は通す)
 * @param {object} current 今の package.json
 * @returns {string[]} エラーメッセージ (問題が無ければ空)
 */
export function checkVersion(base, current) {
  if (base === null) return [];
  if (isDeepStrictEqual(base, current)) return [];
  if (base.version === current.version) {
    return [ERROR_MESSAGES.VERSION_NOT_BUMPED(current.version)];
  }
  if (compareVersions(current.version, base.version) <= 0) {
    return [ERROR_MESSAGES.VERSION_NOT_GREATER(base.version, current.version)];
  }
  return [];
}

/**
 * 比較元の ref の package.json を読む。ファイルが無ければ null。
 * @param {string} ref
 * @returns {object | null}
 */
function readBase(ref) {
  let text;
  try {
    text = execFileSync('git', ['show', `${ref}:${PACKAGE_JSON}`], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    // ref 自体が不正な場合まで「初回」とみなさないよう、ファイルが無い場合だけを見分ける
    const stderr = String(error.stderr ?? '');
    if (/exists on disk, but not in|does not exist in|path .* does not exist/.test(stderr)) {
      return null;
    }
    throw error;
  }
  return JSON.parse(text);
}

function main() {
  const ref = process.argv[2] ?? process.env.BASE_REF;
  if (!ref) {
    console.error(ERROR_MESSAGES.NO_BASE_REF);
    process.exit(1);
  }
  try {
    const current = JSON.parse(readFileSync(resolve(REPO_ROOT, PACKAGE_JSON), 'utf8'));
    const errors = checkVersion(readBase(ref), current);
    if (errors.length > 0) {
      for (const message of errors) console.error(`::error file=${PACKAGE_JSON}::${message}`);
      process.exit(1);
    }
    console.log('版の上げ忘れはありません');
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

// テストから import されたときは実行しない
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
