import { buildArticleBreadcrumbEntries, toAbsoluteBreadcrumbItems } from '@/lib/breadcrumb';

describe('breadcrumb', () => {
  it('ホーム、技術記事、記事の順で項目を組み立てる', () => {
    expect(buildArticleBreadcrumbEntries('題名', 'sample')).toEqual([
      { name: 'ホーム', path: '/' },
      { name: '技術記事', path: '/tech' },
      { name: '題名', path: '/tech/sample' },
    ]);
  });

  it('JSON-LD 用にサイトの URL を前置した絶対 URL にする', () => {
    expect(toAbsoluteBreadcrumbItems(buildArticleBreadcrumbEntries('題名', 'sample'))).toEqual([
      { name: 'ホーム', url: 'https://nagiyu.com/' },
      { name: '技術記事', url: 'https://nagiyu.com/tech' },
      { name: '題名', url: 'https://nagiyu.com/tech/sample' },
    ]);
  });
});
