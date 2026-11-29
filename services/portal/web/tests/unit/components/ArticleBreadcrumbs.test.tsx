import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import ArticleBreadcrumbs from '@/components/ArticleBreadcrumbs';
import { buildArticleBreadcrumbEntries } from '@/lib/breadcrumb';

describe('ArticleBreadcrumbs', () => {
  const renderIt = () =>
    render(<ArticleBreadcrumbs entries={buildArticleBreadcrumbEntries('記事の題名', 'sample')} />);

  it('ホームと技術記事は該当ページへのリンクになる', () => {
    renderIt();
    expect(screen.getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: '技術記事' })).toHaveAttribute('href', '/tech');
  });

  it('最後の項目はリンクにならず aria-current を持つ', () => {
    renderIt();
    expect(screen.queryByRole('link', { name: '記事の題名' })).not.toBeInTheDocument();
    expect(screen.getByText('記事の題名')).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });
});
