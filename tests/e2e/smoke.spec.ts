import { expect, test } from '@playwright/test';
import { openSite, watchErrors } from './helpers';

test('loads cleanly with name, role and no runtime errors', async ({ page }) => {
  const errors = watchErrors(page);
  await openSite(page);
  await expect(page).toHaveTitle(/Rajdeep Biswas/);
  await expect(page.locator('.hero__title')).toContainText('RAJDEEP', { ignoreCase: true });
  await expect(page.locator('.hero__sub')).not.toContainText('PLACEHOLDER');
  expect(errors).toEqual([]);
});

test('every chapter becomes active and shows its stage', async ({ page }) => {
  const errors = watchErrors(page);
  await openSite(page);
  const ids = await page.locator('[data-chapter]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.chapter!));
  expect(ids.length).toBeGreaterThanOrEqual(9);
  for (const id of ids) {
    await page.evaluate((id) => {
      const el = document.querySelector<HTMLElement>(`[data-chapter="${id}"]`)!;
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + 0.5 * Math.max(0, el.offsetHeight - window.innerHeight));
    }, id);
    await expect(page.locator(`[data-chapter="${id}"]`)).toHaveClass(/is-active/);
  }
  expect(errors).toEqual([]);
});

test('loader progress only moves forward, never freezes, and hands off to the hero', async ({ page }) => {
  // Record every change of the % readout in-page, with timestamps (independent of test polling).
  await page.addInitScript(() => {
    const w = window as unknown as { __pct: [number, number][] };
    w.__pct = [];
    const sample = () => {
      const el = document.querySelector('.boot__pct span');
      if (el) {
        const v = Number(el.textContent);
        const last = w.__pct[w.__pct.length - 1];
        if (!last || last[1] !== v) w.__pct.push([performance.now(), v]);
      }
      if (!document.documentElement.classList.contains('is-booted')) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.goto('/?tier=low');
  await expect(page.locator('.loader')).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator('.hero__title')).toBeVisible();
  const pct = await page.evaluate(() => (window as unknown as { __pct: [number, number][] }).__pct);
  const values = pct.map((p) => p[1]);
  expect(values.length).toBeGreaterThan(5);
  for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
  expect(values[values.length - 1]).toBe(100);
  // Many distinct steps = it moved continuously rather than jumping between a few plateaus.
  // (Software-GL CI machines render slowly, so the bar is modest here.)
  expect(new Set(values).size).toBeGreaterThan(10);
});
