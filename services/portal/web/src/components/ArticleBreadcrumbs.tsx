import NextLink from 'next/link';
import { Breadcrumbs } from '@mui/material';
import { Link } from '@nagiyu/ui';
import type { BreadcrumbEntry } from '@/lib/breadcrumb';

interface ArticleBreadcrumbsProps {
  /** 先頭から現在のページまでの項目。最後の項目が現在のページ */
  entries: BreadcrumbEntry[];
}

/**
 * 記事詳細の題名の上に出すパンくず
 *
 * 最後の項目は現在のページなのでリンクにせず `aria-current="page"` を付ける。
 * 長い題名はスマホで幅を広げないよう、単語の途中でも折り返す。
 */
export default function ArticleBreadcrumbs({ entries }: ArticleBreadcrumbsProps) {
  return (
    <Breadcrumbs
      aria-label="パンくず"
      sx={{ mb: 2, fontSize: '0.875rem', '& li': { minWidth: 0, overflowWrap: 'anywhere' } }}
    >
      {entries.map((entry, index) =>
        index === entries.length - 1 ? (
          <span key={entry.path} aria-current="page">
            {entry.name}
          </span>
        ) : (
          <Link key={entry.path} asChild>
            <NextLink href={entry.path}>{entry.name}</NextLink>
          </Link>
        )
      )}
    </Breadcrumbs>
  );
}
