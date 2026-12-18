import { expect, test } from '@playwright/test';
import { openSite, watchErrors } from './helpers';

test('reduced motion / no WebGL renders every section as readable flow', async ({ page }) => {
  const errors = watchErrors(page);
  // Fallback is the static mode used when the visitor prefers reduced motion (or has no WebGL).
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSite(page, '');
  await expect(page.locator('html')).toHaveClass(/is-fallback/);
  for (const h of ['Skills', 'In progress', 'Achievements']) await expect(page.getByRole('heading', { name: h, exact: true }).first()).toBeAttached();
  await expect(page.locator('.sx1-tool').first()).toBeVisible();
  await expect(page.locator('.aw-card').first()).toBeAttached();
  expect(errors).toEqual([]);
});
