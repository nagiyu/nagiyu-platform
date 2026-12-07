/**
 * `@nagiyu/toolchain` の範囲の外に出た、道具と Node の新しい版を見つけるスクリプト。
 *
 * 外のリポジトリは道具を直接持たず `@nagiyu/toolchain` だけを入れるため、
 * その側の `npm outdated` は束ねた道具の新しいメジャーを挙げない。
 * 範囲を上げるかを決める材料を出す役目は、このリポジトリの週次チェックにある。
 * 取得に失敗したものを 0 件として報告すると「範囲の外は無い」に見えてしまうため、
 * 失敗は errors に積んで 0 件と区別する。範囲の書き方を読み違えて黙って通すことも避け、
 * 読めない書き方も errors に積む。
 * 失敗しても exit 0 で JSON を出すのは、他の検査スクリプトと同じく、
 * 本文で `取得失敗` と知らせて起票まで進めるため。
 * npm の依存を増やさないため、Node の標準モジュールだけで書く。
 *
 * 出力 (1 行の JSON):
 *   {"error":bool,"outOfRange":[{"name","range","latest"}],"errors":["..."]}
 *
 * テスト用の環境変数 (外部呼び出しをファイルで差し替える):
 *   TOOLCHAIN_LATEST_FILE - `{ "<道具名>": "<latest>" | null }` の JSON。null は取得失敗
 *   NODE_INDEX_FILE       - https://nodejs.org/dist/index.json 相当の JSON
 *
 * 使い方:
 *   node .github/workflows/scripts/check-toolchain-range.mjs
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { minVersion } from './toolchain-peer-min.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
// 実行場所に依存せず、リポジトリ内のファイルを解決するため
const REPO_ROOT = resolve(SCRIPT_DIR, '..', '..', '..');

const PACKAGE_JSON = 'packages/toolchain/package.json';
const NODE_INDEX_URL = 'https://nodejs.org/dist/index.json';
const NODE_NAME = 'node';
const FETCH_TIMEOUT_MS = 30_000;

const ERROR_MESSAGES = {
  UNSUPPORTED_NODE_RANGE: (range) =>
    `${NODE_NAME} の範囲 "${range}" を読めません。対応する書き方は >=A <B だけです`,
  FETCH_FAILED: (name, reason) => `${name} の最新の版を取得できません: ${reason}`,
  INVALID_VERSION: (name, version) => `${name} の最新の版 "${version}" を読めません`,
  NODE_NO_LTS: 'Node の index に LTS の版がありません',
  NODE_BAD_INDEX: 'Node の index を読めません',
  PACKAGE_JSON_FAILED: (reason) => `${PACKAGE_JSON} を読めません: ${reason}`,
  NO_PEERS: 'peerDependencies が空です (確かめる対象がありません)',
};

/** @param {string} version `x.y.z` @returns {number[]} */
function parseVersion(version) {
  return version.split('.').map(Number);
}

/** 3 要素の版を比べ、a が大きければ正、小さければ負、同じなら 0 を返す。 */
function compareVersions(a, b) {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) {
      return a[i] - b[i];
    }
  }
  return 0;
}

/**
 * 範囲の上限 (その版を含まない) を返す。
 * 範囲の解釈は toolchain-peer-min.mjs の minVersion と同じ書き方だけを受ける。
 * @param {string} name 道具の名前 (エラーメッセージ用)
 * @param {string} range
 * @returns {number[]}
 */
export function upperBound(name, range) {
  // 読めない書き方は minVersion が落とす。ここで受ける範囲は下限と同じ書き方に限る
  const [major, minor, patch] = parseVersion(minVersion(name, range));
  if (/^\d/.test(range)) {
    // 完全一致は、その版だけが範囲に入る
    return [major, minor, patch + 1];
  }
  if (range.startsWith('~')) {
    return [major, minor + 1, 0];
  }
  // `^N` は minor・patch を問わないので、メジャーが 0 でも次のメジャー未満になる
  if (major > 0 || !range.includes('.')) {
    return [major + 1, 0, 0];
  }
  // 0.x の ^ は、先頭の 0 でない桁を固定する (semver)
  return minor > 0 ? [0, minor + 1, 0] : [0, 0, patch + 1];
}

/**
 * 最新の版が範囲の上限を超えているかを返す。
 * latest タグに出るのは通常安定版だが、プレリリースなら比較から除外する。
 * @returns {boolean | null} 比較から除外したときは null
 */
export function exceedsRange(name, range, latest) {
  if (latest.includes('-')) {
    return null;
  }
  if (!/^\d+\.\d+\.\d+$/.test(latest)) {
    throw new Error(ERROR_MESSAGES.INVALID_VERSION(name, latest));
  }
  return compareVersions(parseVersion(latest), upperBound(name, range)) >= 0;
}

/**
 * `>=A <B` の範囲から、上限のメジャー (B) を返す。
 * @param {string} range
 * @returns {number}
 */
export function nodeUpperMajor(range) {
  const match = range.match(/^>=(\d+) <(\d+)$/);
  if (!match) {
    throw new Error(ERROR_MESSAGES.UNSUPPORTED_NODE_RANGE(range));
  }
  return Number(match[2]);
}

/**
 * Node の index から、LTS の最新の版 (`x.y.z`) を返す。
 * index は新しい順に並ぶ。`lts` は LTS でなければ false、LTS なら名前の文字列になる。
 * @param {unknown} index
 * @returns {string}
 */
export function latestNodeLts(index) {
  if (!Array.isArray(index)) {
    throw new Error(ERROR_MESSAGES.NODE_BAD_INDEX);
  }
  const entry = index.find((e) => e && e.lts !== false && typeof e.version === 'string');
  if (!entry) {
    throw new Error(ERROR_MESSAGES.NODE_NO_LTS);
  }
  const version = entry.version.replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(ERROR_MESSAGES.INVALID_VERSION(NODE_NAME, entry.version));
  }
  return version;
}

/**
 * 範囲の外に出た新しい版を集める。
 * @param {object} params
 * @param {{ peerDependencies?: Record<string, string>, engines?: { node?: string } }} params.pkg
 * @param {(name: string) => Promise<string>} params.getLatest 道具の latest タグの版を返す
 * @param {() => Promise<unknown>} params.getNodeIndex Node の index を返す
 * @returns {Promise<{ error: boolean, outOfRange: { name: string, range: string, latest: string }[], errors: string[] }>}
 */
export async function checkRange({ pkg, getLatest, getNodeIndex }) {
  const outOfRange = [];
  const errors = [];

  const peers = Object.entries(pkg.peerDependencies ?? {});
  if (peers.length === 0) {
    errors.push(ERROR_MESSAGES.NO_PEERS);
  }
  for (const [name, range] of peers) {
    try {
      // 範囲を先に読み、読めない書き方なら取得せずに失敗にする
      upperBound(name, range);
      const latest = await getLatest(name);
      if (exceedsRange(name, range, latest)) {
        outOfRange.push({ name, range, latest });
      }
    } catch (error) {
      errors.push(error.message);
    }
  }

  const nodeRange = pkg.engines?.node;
  try {
    if (typeof nodeRange !== 'string') {
      throw new Error(ERROR_MESSAGES.UNSUPPORTED_NODE_RANGE(String(nodeRange)));
    }
    const upperMajor = nodeUpperMajor(nodeRange);
    const latest = latestNodeLts(await getNodeIndex());
    if (Number(latest.split('.')[0]) >= upperMajor) {
      outOfRange.push({ name: NODE_NAME, range: nodeRange, latest });
    }
  } catch (error) {
    errors.push(error.message);
  }

  return { error: errors.length > 0, outOfRange, errors };
}

/** レジストリの latest タグを `npm view` で取る。 */
function npmViewLatest(name) {
  try {
    const out = execFileSync('npm', ['view', name, 'dist-tags.latest'], {
      encoding: 'utf8',
      timeout: FETCH_TIMEOUT_MS,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return Promise.resolve(out.trim());
  } catch (error) {
    return Promise.reject(new Error(ERROR_MESSAGES.FETCH_FAILED(name, error.message.split('\n')[0])));
  }
}

async function fetchNodeIndex() {
  try {
    const response = await fetch(NODE_INDEX_URL, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    throw new Error(ERROR_MESSAGES.FETCH_FAILED(NODE_NAME, error.message));
  }
}

/** 環境変数のフィクスチャがあれば、外部呼び出しをそれに差し替える。 */
function resolveSources(env) {
  const latestFile = env.TOOLCHAIN_LATEST_FILE;
  const indexFile = env.NODE_INDEX_FILE;
  return {
    getLatest: latestFile
      ? async (name) => {
          const value = JSON.parse(readFileSync(latestFile, 'utf8'))[name];
          if (typeof value !== 'string') {
            throw new Error(ERROR_MESSAGES.FETCH_FAILED(name, 'フィクスチャに版がありません'));
          }
          return value;
        }
      : npmViewLatest,
    getNodeIndex: indexFile
      ? async () => JSON.parse(readFileSync(indexFile, 'utf8'))
      : fetchNodeIndex,
  };
}

async function main() {
  let result;
  try {
    const pkg = JSON.parse(readFileSync(resolve(REPO_ROOT, PACKAGE_JSON), 'utf8'));
    result = await checkRange({ pkg, ...resolveSources(process.env) });
  } catch (error) {
    result = {
      error: true,
      outOfRange: [],
      errors: [ERROR_MESSAGES.PACKAGE_JSON_FAILED(error.message)],
    };
  }
  console.log(JSON.stringify(result));
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await main());
}
