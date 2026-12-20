/**
 * workflow が指す CI の共通イメージのタグが、公開済みの最新の版より古いことを見つけるスクリプト。
 *
 * イメージは `@nagiyu/toolchain` の版を変えずに作り直されることがあり、
 * 使う側のタグは自分で替えない限り古いまま残る。替える機会を `@nagiyu/toolchain` の更新に
 * 限らないため、週次チェックで古さを知らせる。
 * 最新の版は、使う側が替えられる公開済みのタグ (GHCR のタグの一覧) から取る。
 * 公開は種類ごとに成否が分かれるため、種類ごとに見て、出ていないタグへ替えるよう知らせない。
 * 取得や読み取りに失敗したものを 0 件として報告すると「古い参照は無い」に見えてしまうため、
 * 失敗は errors に積んで 0 件と区別する。workflow の参照ごとの問題 (読めない書き方、
 * 指す種類や版が一覧に無い) は実行の失敗ではないので invalid に積み、黙って飛ばさない。
 * 失敗しても exit 0 で JSON を出すのは、他の検査スクリプトと同じく、
 * 本文で `取得失敗` と知らせて起票まで進めるため。
 * npm の依存を増やさないため、Node の標準モジュールだけで書く。
 *
 * 出力 (1 行の JSON):
 *   {"error":bool,"stale":[{"file","tag","version","latest"}],"invalid":[{"file","text","reason"}],"errors":["..."]}
 *
 * テスト用の環境変数 (外部呼び出しや探す場所を差し替える):
 *   CI_IMAGE_TAGS_FILE - タグの一覧 (文字列の配列) の JSON。null は取得失敗
 *   WORKFLOWS_DIR      - workflow を探すディレクトリ
 *
 * 使い方:
 *   node .github/workflows/scripts/check-ci-image-tag.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
// 実行場所に依存せず、リポジトリ内のファイルを解決するため
const REPO_ROOT = resolve(SCRIPT_DIR, '..', '..', '..');

const WORKFLOWS_DIR = '.github/workflows';
const IMAGE_PREFIX = 'ghcr.io/nagiyu/nagiyu-platform/ci:';
const GHCR_TOKEN_URL =
  'https://ghcr.io/token?scope=repository:nagiyu/nagiyu-platform/ci:pull';
const GHCR_TAGS_URL = 'https://ghcr.io/v2/nagiyu/nagiyu-platform/ci/tags/list?n=1000';
const FETCH_TIMEOUT_MS = 30_000;

// 種類の部分は文字列か `${{ ... }}` の式。版の後ろに文字が続くもの (`base-v4-rc` など) は当てない
const REFERENCE_PATTERN =
  /((?:\$\{\{[^}]*\}\}|[A-Za-z0-9_.-])+?)-v(\d+)(?![A-Za-z0-9_.-])/y;
const REFERENCE_TEXT_PATTERN = /(?:\$\{\{[^}]*\}\}|[^\s'"])*/y;
const PUBLISHED_TAG_PATTERN = /^([A-Za-z0-9_.-]+?)-v(\d+)$/;

const ERROR_MESSAGES = {
  TAGS_FETCH_FAILED: (reason) => `CI の共通イメージのタグの一覧を取得できません: ${reason}`,
  NO_VERSIONED_TAGS: 'CI の共通イメージのタグの一覧に、<種類>-v<整数> の形のタグがありません',
  WORKFLOWS_READ_FAILED: (reason) => `workflow を読めません: ${reason}`,
  TAGS_FIXTURE_NULL: 'フィクスチャがタグの一覧の取得失敗を示しています',
};

const INVALID_REASONS = {
  UNREADABLE: '参照の書き方を読めません。<種類>-v<整数> の形で書いてください',
  KIND_NOT_FOUND: '指す種類のタグが、公開済みのタグの一覧にありません',
  VERSION_NOT_FOUND: '参照の版のタグを持つ種類が、公開済みのタグの一覧にありません',
};

/** UTF-16 のコード単位の順で比べる。 */
function compareStrings(a, b) {
  if (a < b) {
    return -1;
  }
  return a > b ? 1 : 0;
}

/** 同じ key を 1 つにまとめ、file、second の順に並べる。 */
function uniqueSorted(items, secondKey) {
  const seen = new Set();
  const unique = [];
  for (const item of items) {
    const key = `${item.file}\0${item[secondKey]}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }
  return unique.sort(
    (a, b) => compareStrings(a.file, b.file) || compareStrings(a[secondKey], b[secondKey]),
  );
}

/**
 * タグの一覧を、種類ごとの公開済みの版の集合にまとめる。
 * @param {string[]} tags
 * @returns {Map<string, Set<number>>}
 */
function versionsByKind(tags) {
  const kinds = new Map();
  for (const tag of tags) {
    const match = typeof tag === 'string' ? tag.match(PUBLISHED_TAG_PATTERN) : null;
    if (!match) {
      continue;
    }
    if (!kinds.has(match[1])) {
      kinds.set(match[1], new Set());
    }
    kinds.get(match[1]).add(Number(match[2]));
  }
  if (kinds.size === 0) {
    throw new Error(ERROR_MESSAGES.NO_VERSIONED_TAGS);
  }
  return kinds;
}

/**
 * タグの一覧から、種類ごとの最大の版を返す。
 * @param {string[]} tags
 * @returns {Map<string, number>}
 */
export function latestByKind(tags) {
  const latest = new Map();
  for (const [kind, versions] of versionsByKind(tags)) {
    latest.set(kind, Math.max(...versions));
  }
  return latest;
}

/**
 * 行ごとに読み、コメント以外の参照を、読める (matched) ものと読めない (unreadable) ものに分ける。
 * @param {{ file: string, content: string }[]} files
 */
function scanReferences(files) {
  const matched = [];
  const unreadable = [];
  for (const { file, content } of files) {
    for (const line of content.split(/\r?\n/)) {
      if (line.trimStart().startsWith('#')) {
        continue;
      }
      let from = line.indexOf(IMAGE_PREFIX);
      while (from !== -1) {
        const start = from + IMAGE_PREFIX.length;
        REFERENCE_PATTERN.lastIndex = start;
        const match = REFERENCE_PATTERN.exec(line);
        if (match) {
          const tag = line.slice(start, REFERENCE_PATTERN.lastIndex);
          matched.push({
            file,
            tag,
            kind: tag.includes('${{') ? null : match[1],
            version: Number(match[2]),
          });
        } else {
          REFERENCE_TEXT_PATTERN.lastIndex = start;
          REFERENCE_TEXT_PATTERN.exec(line);
          unreadable.push({
            file,
            text: line.slice(start, REFERENCE_TEXT_PATTERN.lastIndex),
            reason: INVALID_REASONS.UNREADABLE,
          });
        }
        from = line.indexOf(IMAGE_PREFIX, start);
      }
    }
  }
  return { matched, unreadable };
}

/**
 * workflow の中の、CI の共通イメージの参照のうち、読めるものを集める。
 * @param {{ file: string, content: string }[]} files
 * @returns {{ file: string, tag: string, kind: string | null, version: number }[]}
 */
export function findReferences(files) {
  return scanReferences(files).matched;
}

/**
 * 参照ごとに最新の版と比べ、古いものと判定できないものを集める。
 * 式の種類の最新は、参照の版のタグを持つ種類の最大の版の最小 (その版のときにあった種類が、
 * そろって出ている版) とし、作るのをやめた古い種類に引きずられないようにする。
 */
function evaluateReferences(references, kinds) {
  const stale = [];
  const invalid = [];
  for (const ref of references) {
    let latest;
    if (ref.kind === null) {
      const maxima = [...kinds.values()]
        .filter((versions) => versions.has(ref.version))
        .map((versions) => Math.max(...versions));
      if (maxima.length === 0) {
        invalid.push({ file: ref.file, text: ref.tag, reason: INVALID_REASONS.VERSION_NOT_FOUND });
        continue;
      }
      latest = Math.min(...maxima);
    } else {
      const versions = kinds.get(ref.kind);
      if (!versions) {
        invalid.push({ file: ref.file, text: ref.tag, reason: INVALID_REASONS.KIND_NOT_FOUND });
        continue;
      }
      latest = Math.max(...versions);
    }
    if (ref.version < latest) {
      stale.push({ file: ref.file, tag: ref.tag, version: ref.version, latest });
    }
  }
  return { stale, invalid };
}

/**
 * 古い参照を集める。
 * @param {object} params
 * @param {() => Promise<{ file: string, content: string }[]>} params.readFiles
 * @param {() => Promise<string[]>} params.getTags
 */
export async function checkCiImageTag({ readFiles, getTags }) {
  // 片方が失敗しても、もう片方の失敗も 0 件に見せないため両方を呼ぶ
  const [filesResult, tagsResult] = await Promise.allSettled([readFiles(), getTags()]);
  const errors = [];

  if (filesResult.status === 'rejected') {
    errors.push(ERROR_MESSAGES.WORKFLOWS_READ_FAILED(filesResult.reason?.message ?? filesResult.reason));
  }

  let kinds = null;
  if (tagsResult.status === 'rejected') {
    errors.push(
      ERROR_MESSAGES.TAGS_FETCH_FAILED(tagsResult.reason?.message ?? tagsResult.reason),
    );
  } else {
    try {
      kinds = versionsByKind(tagsResult.value);
    } catch (error) {
      errors.push(error.message);
    }
  }

  if (filesResult.status === 'rejected') {
    return { error: true, stale: [], invalid: [], errors };
  }

  const { matched, unreadable } = scanReferences(filesResult.value);
  let stale = [];
  let invalid = unreadable;
  if (kinds) {
    const evaluated = evaluateReferences(matched, kinds);
    stale = evaluated.stale;
    invalid = [...unreadable, ...evaluated.invalid];
  }

  return {
    error: errors.length > 0,
    stale: uniqueSorted(stale, 'tag'),
    invalid: uniqueSorted(invalid, 'text'),
    errors,
  };
}

/** GHCR の匿名トークンでタグの一覧を取る。 */
async function fetchTags() {
  try {
    const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    const tokenResponse = await fetch(GHCR_TOKEN_URL, { signal });
    if (!tokenResponse.ok) {
      throw new Error(`トークン取得 HTTP ${tokenResponse.status}`);
    }
    const { token } = await tokenResponse.json();
    const response = await fetch(GHCR_TAGS_URL, {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const { tags } = await response.json();
    if (!Array.isArray(tags)) {
      throw new Error('tags が配列ではありません');
    }
    return tags;
  } catch (error) {
    throw new Error(error.message);
  }
}

/** 環境変数のフィクスチャがあれば、外部呼び出しと探す場所をそれに差し替える。 */
function resolveSources(env) {
  const tagsFile = env.CI_IMAGE_TAGS_FILE;
  const dir = resolve(env.WORKFLOWS_DIR || resolve(REPO_ROOT, WORKFLOWS_DIR));
  // file はリポジトリのルート (workflow のディレクトリの親の親) からの相対パスにする
  const root = resolve(dir, '..', '..');
  return {
    getTags: tagsFile
      ? async () => {
          const tags = JSON.parse(readFileSync(tagsFile, 'utf8'));
          if (tags === null) {
            throw new Error(ERROR_MESSAGES.TAGS_FIXTURE_NULL);
          }
          return tags;
        }
      : fetchTags,
    readFiles: async () =>
      readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.ya?ml$/.test(entry.name))
        .map((entry) => resolve(dir, entry.name))
        .map((path) => ({
          file: relative(root, path).split('\\').join('/'),
          content: readFileSync(path, 'utf8'),
        })),
  };
}

async function main() {
  const result = await checkCiImageTag(resolveSources(process.env));
  console.log(JSON.stringify(result));
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await main());
}
