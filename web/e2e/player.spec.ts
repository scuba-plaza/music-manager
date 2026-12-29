import type { Page } from '@playwright/test';
import { expect, openAll, row, test } from './fixtures.ts';

const bar = (page: Page) => page.getByRole('region', { name: 'Player' });

test('x plays a song to its end, then the next one of the album, and then the music stops', async ({ page }) => {
  await openAll(page);
  await row(page, 'So What').click();

  await page.keyboard.press('x');

  await expect(bar(page)).toContainText('So What · Miles Davis');
  await expect(bar(page)).toContainText('Kind of Blue · 1 of 2');
  await expect(bar(page)).toContainText('Blue in Green · Miles Davis', { timeout: 10_000 });
  await expect(row(page, 'Blue in Green').last()).toHaveAttribute('aria-selected', 'true');
  await expect(bar(page)).toHaveCount(0, { timeout: 10_000 });
});

test('the player leaves the keys and the list in view', { tag: '@narrow' }, async ({ page }) => {
  await openAll(page);
  await row(page, 'So What').click();
  await page.keyboard.press('x');
  await expect(bar(page).getByRole('button', { name: 'Pause' })).toBeVisible();
  await page.keyboard.press('x');

  await expect(bar(page)).toBeInViewport({ ratio: 1 });
  await expect(row(page, 'So What')).toBeInViewport();
  await expect(page.getByRole('contentinfo')).toBeInViewport({ ratio: 1 });
});
