/**
 * workflow が指す CI の共通のイメージのタグが、公開済みの最新の版より古いことを見つけるスクリプト。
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
const GHCR_ORIGIN = 'https://ghcr.io';
const GHCR_TAGS_PATH = '/v2/nagiyu/nagiyu-platform/ci/tags/list';
// トークンの取得と、タグの一覧のすべてのページの取得を合わせた上限
const FETCH_TIMEOUT_MS = 30_000;
// Link が循環しても止まるようにする上限
const MAX_TAG_PAGES = 100;

// 式は `}}` までを 1 つのまとまりとし、中の `}` や空白で切らない
const EXPRESSION = String.raw`\$\{\{.*?\}\}`;
// 種類の部分は文字列か式。版の直後が空白・引用符・行末でないもの (`base-v4-rc`、`base-v4@sha256:...` など) は当てない
const REFERENCE_PATTERN = new RegExp(
  String.raw`((?:${EXPRESSION}|[A-Za-z0-9_.-])+?)-v(\d+)(?=$|[\s'"])`,
  'y',
);
const REFERENCE_TEXT_PATTERN = new RegExp(String.raw`(?:${EXPRESSION}|[^\s'"])*`, 'y');
const EXPRESSION_PATTERN = new RegExp(EXPRESSION, 'g');
const PUBLISHED_TAG_PATTERN = /^([A-Za-z0-9_.-]+?)-v(\d+)$/;

const ERROR_MESSAGES = {
  TAGS_FETCH_FAILED: (reason) => `CI の共通のイメージのタグの一覧を取得できません: ${reason}`,
  NO_VERSIONED_TAGS: 'CI の共通のイメージのタグの一覧に、<種類>-v<整数> の形のタグがありません',
  WORKFLOWS_READ_FAILED: (reason) => `workflow を読めません: ${reason}`,
  TAGS_FIXTURE_NULL: 'フィクスチャがタグの一覧の取得失敗を示しています',
  TAGS_NOT_STRING_ARRAY: 'タグの一覧が文字列の配列ではありません',
  TOKEN_HTTP: (status) => `GHCR のトークンの取得が HTTP ${status} で失敗しました`,
  TAGS_HTTP: (status) => `GHCR のタグの一覧の取得が HTTP ${status} で失敗しました`,
  TOO_MANY_PAGES: `GHCR のタグの一覧が ${MAX_TAG_PAGES} ページを超えました`,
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

/**
 * file と `secondKey` の値の組みが同じものを 1 つにまとめ、file、`secondKey` の値の順に並べる。
 * @param {object[]} items
 * @param {string} secondKey
 */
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
  if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === 'string')) {
    throw new Error(ERROR_MESSAGES.TAGS_NOT_STRING_ARRAY);
  }
  const kinds = new Map();
  for (const tag of tags) {
    const match = tag.match(PUBLISHED_TAG_PATTERN);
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
 * タグの一覧から、種類ごとの最大の版を返す。`<種類>-v<整数>` の形でないタグは無視する。
 * @param {string[]} tags
 * @returns {Map<string, number>}
 * @throws 文字列の配列でないとき、または形の合うタグが 1 つも無いとき
 */
export function latestByKind(tags) {
  const latest = new Map();
  for (const [kind, versions] of versionsByKind(tags)) {
    latest.set(kind, Math.max(...versions));
  }
  return latest;
}

/** YAML の行末のコメントを除く。引用符の中の `#` と、空白の直後でない `#` はコメントにしない。 */
function stripComment(line) {
  let quote = null;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quote) {
      if (c === quote) {
        quote = null;
      }
    } else if (c === "'" || c === '"') {
      quote = c;
    } else if (c === '#' && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i);
    }
  }
  return line;
}

/** 式を含む種類の部分を、当てはまる種類の名前の正規表現にする (式の部分は 1 文字以上の何か)。 */
function kindMatcher(kindPart) {
  const pattern = kindPart
    .split(EXPRESSION_PATTERN)
    .map((literal) => literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.+');
  return new RegExp(`^${pattern}$`);
}

/**
 * 行ごとに読み、コメント以外の参照を、読める (matched) ものと読めない (unreadable) ものに分ける。
 * @param {{ file: string, content: string }[]} files
 */
function scanReferences(files) {
  const matched = [];
  const unreadable = [];
  for (const { file, content } of files) {
    for (const line of content.split(/\r?\n/).map(stripComment)) {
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
            kind: match[1],
            isExpression: match[1].includes('${{'),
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
 * workflow の中の、CI の共通のイメージの参照のうち、読めるものを集める。
 * `kind` は文字列の種類なら種類の名前、式を含む種類なら `null`。
 * @param {{ file: string, content: string }[]} files
 * @returns {{ file: string, tag: string, kind: string | null, version: number }[]}
 */
export function findReferences(files) {
  return scanReferences(files).matched.map(({ file, tag, kind, isExpression, version }) => ({
    file,
    tag,
    kind: isExpression ? null : kind,
    version,
  }));
}

/**
 * 参照ごとに最新の版と比べ、古いものと判定できないものを集める。
 * 式を含む種類は、どの種類を指すかが分からないので、式の外の文字列が合い、参照の版のタグを持つ
 * 種類に絞る。そのうち参照の版より新しい版を持つ種類の最大の版の最小を、最新とする。
 * 参照の版で止まった種類 (作るのをやめた種類) は、新しい版を知らせない理由にしない。
 * @param {ReturnType<typeof scanReferences>['matched']} references
 * @param {string[]} tags 形が合うタグを含むことを確かめ済みの一覧
 */
function evaluateReferences(references, tags) {
  const versions = versionsByKind(tags);
  const latestOf = latestByKind(tags);
  const stale = [];
  const invalid = [];
  for (const ref of references) {
    let latest;
    if (ref.isExpression) {
      const matcher = kindMatcher(ref.kind);
      const candidates = [...versions]
        .filter(([kind, set]) => matcher.test(kind) && set.has(ref.version))
        .map(([kind]) => latestOf.get(kind));
      if (candidates.length === 0) {
        invalid.push({ file: ref.file, text: ref.tag, reason: INVALID_REASONS.VERSION_NOT_FOUND });
        continue;
      }
      const continuing = candidates.filter((max) => max > ref.version);
      latest = continuing.length > 0 ? Math.min(...continuing) : ref.version;
    } else {
      if (!latestOf.has(ref.kind)) {
        invalid.push({ file: ref.file, text: ref.tag, reason: INVALID_REASONS.KIND_NOT_FOUND });
        continue;
      }
      latest = latestOf.get(ref.kind);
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

  let tags = null;
  if (tagsResult.status === 'rejected') {
    errors.push(
      ERROR_MESSAGES.TAGS_FETCH_FAILED(tagsResult.reason?.message ?? tagsResult.reason),
    );
  } else {
    try {
      // 形を先に確かめ、評価の途中で失敗しないようにする
      versionsByKind(tagsResult.value);
      tags = tagsResult.value;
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
  if (tags) {
    const evaluated = evaluateReferences(matched, tags);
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

/** `Link` ヘッダーの `rel="next"` の URL を返す。無ければ null。 */
function nextPageUrl(link) {
  const match = link?.match(/<([^>]+)>\s*;\s*rel="next"/);
  return match ? new URL(match[1], GHCR_ORIGIN).toString() : null;
}

/**
 * GHCR の匿名トークンでタグの一覧を取る。一覧はページに分かれうるので、`Link` を辿ってすべて読む。
 * @returns {Promise<string[]>}
 */
async function fetchTags() {
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  const tokenResponse = await fetch(GHCR_TOKEN_URL, { signal });
  if (!tokenResponse.ok) {
    throw new Error(ERROR_MESSAGES.TOKEN_HTTP(tokenResponse.status));
  }
  const { token } = await tokenResponse.json();
  const tags = [];
  let url = new URL(GHCR_TAGS_PATH, GHCR_ORIGIN).toString();
  for (let page = 0; url; page += 1) {
    if (page >= MAX_TAG_PAGES) {
      throw new Error(ERROR_MESSAGES.TOO_MANY_PAGES);
    }
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal });
    if (!response.ok) {
      throw new Error(ERROR_MESSAGES.TAGS_HTTP(response.status));
    }
    const body = await response.json();
    if (!Array.isArray(body.tags)) {
      throw new Error(ERROR_MESSAGES.TAGS_NOT_STRING_ARRAY);
    }
    tags.push(...body.tags);
    url = nextPageUrl(response.headers.get('link'));
  }
  return tags;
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
        // シンボリックリンクも中身を読む。読めなければ失敗にして、0 件に見せない
        .filter((entry) => (entry.isFile() || entry.isSymbolicLink()) && /\.ya?ml$/.test(entry.name))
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
