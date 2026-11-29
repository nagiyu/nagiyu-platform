import { test, expect } from '@playwright/test';

const ARTICLE_PATH = '/tech/cdk-cross-stack-ssm-parameter-store';

test.describe('記事ページのパンくず', () => {
  test('題名の上にパンくずが出て、技術記事のリンクで一覧に遷移する', async ({ page }) => {
    await page.goto(ARTICLE_PATH);

    const nav = page.getByRole('navigation', { name: 'パンくず' });
    await expect(nav).toBeVisible();
    await expect(nav.getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    await expect(nav.locator('[aria-current="page"]')).toBeVisible();

    await nav.getByRole('link', { name: '技術記事' }).click();
    await expect(page).toHaveURL(/\/tech$/);
  });
});
