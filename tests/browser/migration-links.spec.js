import { expect, test } from '@playwright/test';

const repo = 'https://github.com/onemealforward/omf';
const beginnerTasks = repo + '/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22';

test('published mission, evidence, and submission links use the organization repository', async ({ page }) => {
  // Keep the actual published mission visible even after its real expiry.
  await page.clock.install({ time: new Date('2026-12-08T12:00:00.000Z') });
  await page.goto('/');

  await expect(page.getByRole('link', { name: 'Repository', exact: true })).toHaveAttribute('href', repo);
  await expect(page.getByRole('link', { name: 'Suggest an organization request' }))
    .toHaveAttribute('href', repo + '/issues/new?template=mission.yml');

  const card = page.locator('.mission-card').filter({
    has: page.getByRole('heading', { name: 'Write a plain-language mission submission walkthrough' })
  });
  await expect(card.locator('[data-mission-action]')).toHaveAttribute('href', repo + '/issues/1');
  await expect(card.getByRole('link', { name: /Evidence/ })).toHaveAttribute('href', repo + '/issues/1');
});

test('load-error fallback links to beginner tasks in the organization repository', async ({ page }) => {
  await page.route('**/data/missions.json', route => route.abort());
  await page.goto('/');

  await expect(page.locator('#result-count')).toContainText('could not be loaded');
  const fallback = page.locator('#empty').getByRole('link', { name: 'browse real tasks on GitHub' });
  await expect(fallback).toBeVisible();
  await expect(fallback).toHaveAttribute('href', beginnerTasks);
});

test.describe('JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });

  test('no-script fallback links to beginner tasks in the organization repository', async ({ page }) => {
    await page.goto('/');

    const fallback = page.getByRole('link', { name: 'browse all beginner tasks on GitHub' });
    await expect(fallback).toBeVisible();
    await expect(fallback).toHaveAttribute('href', beginnerTasks);
  });
});
