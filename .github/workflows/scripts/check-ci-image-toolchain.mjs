/**
 * CI の共通のイメージ (`.github/ci-image/Dockerfile`) の Node と Playwright の版が、
 * `@nagiyu/toolchain` の宣言とそろっているかを検査するスクリプト。
 *
 * 利用側のリポジトリは toolchain の `engines.node` と `@playwright/test` の版に従うが、
 * E2E はイメージに焼いたブラウザで動く。ブラウザは Playwright の版ごとに違うため、
 * イメージと toolchain の版がずれると、利用側の CI がブラウザを見つけられずに落ちる。
 * そのずれを、イメージ側・toolchain 側のどちらを変えた PR でも CI で落とす。
 * 読めない書き方は、検査から漏れないよう黙って通さず落とす。
 * npm の依存を増やさないため、Node の標準モジュールだけで書く。
 *
 * 使い方:
 *   node .github/workflows/scripts/check-ci-image-toolchain.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
// 実行場所に依存せず、リポジトリ内のファイルを解決するため
const REPO_ROOT = resolve(SCRIPT_DIR, '..', '..', '..');

const DOCKERFILE = '.github/ci-image/Dockerfile';
const PACKAGE_JSON = 'packages/toolchain/package.json';
const PLAYWRIGHT_PACKAGE = '@playwright/test';

const MESSAGES = {
  NO_TOOLCHAIN_DECLARATION:
    `toolchain が ${PLAYWRIGHT_PACKAGE} も engines.node も持ちません (検査の対象が空です)。` +
    'イメージとそろえる版は toolchain に宣言してください',
  PLAYWRIGHT_ARG_MISSING: 'ARG PLAYWRIGHT_VERSION= が見つかりません',
  PLAYWRIGHT_PEER_UNREADABLE: (range) =>
    `toolchain の ${PLAYWRIGHT_PACKAGE} "${range}" を読めません。ブラウザは版ごとに違うため、x.y.z の完全一致で書いてください`,
  PLAYWRIGHT_MISMATCH: (image, toolchain) =>
    `イメージの Playwright は ${image} ですが、toolchain の ${PLAYWRIGHT_PACKAGE} は ${toolchain} です。` +
    'イメージは VERSION を上げて作り直し、toolchain と同じ版にしてください',
  NODE_FROM_MISSING: 'FROM node:<tag> が見つかりません (Node のベースイメージを読めません)',
  NODE_TAG_UNREADABLE: (image) => `FROM ${image} からメジャー版を読めません (例: node:26-slim)`,
  ENGINES_UNREADABLE: (range) =>
    `toolchain の engines.node "${range}" を読めません。対応する書き方は ">=A <B" (A・B はメジャーまたは x.y.z) だけです`,
  NODE_OUT_OF_RANGE: (image, major, range) =>
    `イメージの Node は ${image} (メジャー ${major}) ですが、toolchain の engines.node "${range}" の範囲の外です。` +
    'イメージは VERSION を上げて作り直し、toolchain の範囲に入る Node にしてください',
  OK: (playwright, node) => `CI のイメージは toolchain とそろっています (Playwright ${playwright}、Node ${node})`,
  FAILED: (count) => `CI のイメージと toolchain がそろっていない、または読めない箇所が ${count} 件あります`,
};

/**
 * Dockerfile から、検査に使う記述を集める。
 * @param {string} content Dockerfile の中身
 * @returns {{
 *   playwright: { line: number, version: string } | null,
 *   nodeFroms: { line: number, image: string }[],
 * }}
 */
export function scanDockerfile(content) {
  const stages = new Set();
  let playwright = null;
  const nodeFroms = [];

  content.split(/\r?\n/).forEach((text, index) => {
    const line = index + 1;

    // ステージごとに同名の ARG が再宣言されるため、既定値を持つ最初のものを正とする
    const arg = text.match(/^\s*ARG\s+PLAYWRIGHT_VERSION=(\S+)/i);
    if (arg && !playwright) playwright = { line, version: arg[1] };

    const from = text.match(/^\s*FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?/i);
    if (!from) return;
    const image = from[1];
    // 前のステージを指す FROM は、そのステージの FROM で検査済みのため
    const isPreviousStage = stages.has(image.toLowerCase());
    if (from[2]) stages.add(from[2].toLowerCase());
    if (isPreviousStage) return;
    if (/^node:/.test(image)) nodeFroms.push({ line, image });
  });

  return { playwright, nodeFroms };
}

/**
 * `FROM node:<tag>` のイメージからメジャー版を読む。
 * @param {string} image
 * @returns {string | null}
 */
export function imageMajor(image) {
  const match = image.match(/^node:v?(\d+)(?:[.-]|$)/);
  return match ? match[1] : null;
}

/**
 * engines.node の `>=A <B` から、イメージのメジャーが入る範囲をメジャーで返す。
 * イメージはメジャーだけを指定するため、メジャーだけで判定する。
 * A・B が x.y.z のとき、その版を含みうるメジャーは範囲に入るものとして扱う。
 * @param {string} range
 * @returns {{ min: number, max: number } | null} max を含む。読めなければ null
 */
export function parseEngineRange(range) {
  const match = range.trim().match(/^>=\s*(\d+)(?:\.(\d+)\.(\d+))?\s+<\s*(\d+)(?:\.(\d+)\.(\d+))?$/);
  if (!match) return null;
  const min = Number(match[1]);
  const upperMajor = Number(match[4]);
  // `<27` と `<27.0.0` は 27 を含まないが、`<27.1.0` は 27.0.x を含む
  const upperIsBoundary = match[5] === undefined || (Number(match[5]) === 0 && Number(match[6]) === 0);
  const max = upperIsBoundary ? upperMajor - 1 : upperMajor;
  return { min, max };
}

/**
 * Dockerfile と toolchain の package.json を突き合わせる。
 * @param {string} dockerfileContent
 * @param {{ engines?: { node?: string }, peerDependencies?: Record<string, string> }} pkg
 * @returns {{ path: string, line?: number, message: string }[]}
 */
export function checkCiImage(dockerfileContent, pkg) {
  const playwrightRange = pkg.peerDependencies?.[PLAYWRIGHT_PACKAGE];
  const nodeRange = pkg.engines?.node;
  if (playwrightRange === undefined && nodeRange === undefined) {
    return [{ path: PACKAGE_JSON, message: MESSAGES.NO_TOOLCHAIN_DECLARATION }];
  }

  const { playwright, nodeFroms } = scanDockerfile(dockerfileContent);
  const errors = [];

  if (playwrightRange !== undefined) {
    if (!/^\d+\.\d+\.\d+$/.test(playwrightRange)) {
      errors.push({ path: PACKAGE_JSON, message: MESSAGES.PLAYWRIGHT_PEER_UNREADABLE(playwrightRange) });
    } else if (!playwright) {
      errors.push({ path: DOCKERFILE, message: MESSAGES.PLAYWRIGHT_ARG_MISSING });
    } else if (playwright.version !== playwrightRange) {
      errors.push({
        path: DOCKERFILE,
        line: playwright.line,
        message: MESSAGES.PLAYWRIGHT_MISMATCH(playwright.version, playwrightRange),
      });
    }
  }

  if (nodeRange !== undefined) {
    const range = parseEngineRange(nodeRange);
    if (!range) {
      errors.push({ path: PACKAGE_JSON, message: MESSAGES.ENGINES_UNREADABLE(nodeRange) });
    } else if (nodeFroms.length === 0) {
      errors.push({ path: DOCKERFILE, message: MESSAGES.NODE_FROM_MISSING });
    } else {
      for (const { line, image } of nodeFroms) {
        const major = imageMajor(image);
        if (major === null) {
          errors.push({ path: DOCKERFILE, line, message: MESSAGES.NODE_TAG_UNREADABLE(image) });
        } else if (Number(major) < range.min || Number(major) > range.max) {
          errors.push({
            path: DOCKERFILE,
            line,
            message: MESSAGES.NODE_OUT_OF_RANGE(image, major, nodeRange),
          });
        }
      }
    }
  }

  return errors;
}

function main() {
  let errors;
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(resolve(REPO_ROOT, PACKAGE_JSON), 'utf8'));
    errors = checkCiImage(readFileSync(resolve(REPO_ROOT, DOCKERFILE), 'utf8'), pkg);
  } catch (error) {
    console.error(`::error::${error.message}`);
    return 1;
  }
  for (const e of errors) {
    const location = e.line ? `file=${e.path},line=${e.line}` : `file=${e.path}`;
    console.error(`::error ${location}::${e.message}`);
  }
  if (errors.length > 0) {
    console.error(MESSAGES.FAILED(errors.length));
    return 1;
  }
  console.log(MESSAGES.OK(pkg.peerDependencies?.[PLAYWRIGHT_PACKAGE] ?? '-', pkg.engines?.node ?? '-'));
  return 0;
}

// テストから import したときに検査を走らせないため
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
