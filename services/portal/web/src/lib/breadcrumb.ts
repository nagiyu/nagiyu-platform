import { SITE } from './author';

/** パンくずの 1 項目。path はサイト内のパス (先頭 `/`) */
export type BreadcrumbEntry = {
  name: string;
  path: string;
};

/**
 * 記事詳細のパンくず (ホーム > 技術記事 > 記事) の項目を組み立てる。
 * 画面と JSON-LD が同じ並びから作られ、ずれないようにするため、項目の定義はここ 1 か所に置く。
 */
export function buildArticleBreadcrumbEntries(title: string, slug: string): BreadcrumbEntry[] {
  return [
    { name: 'ホーム', path: '/' },
    { name: '技術記事', path: '/tech' },
    { name: title, path: `/tech/${slug}` },
  ];
}

/** JSON-LD は絶対 URL を要求するため、サイトの URL を前置する */
export function toAbsoluteBreadcrumbItems(
  entries: BreadcrumbEntry[]
): { name: string; url: string }[] {
  return entries.map((entry) => ({ name: entry.name, url: `${SITE.url}${entry.path}` }));
}
