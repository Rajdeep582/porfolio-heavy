import { expect, test } from '@playwright/test';
import { openSite, scrollToChapter, watchErrors } from './helpers';

/** Returns text/elements that are clipped by their card or overflow horizontally. */
async function clipped(page: import('@playwright/test').Page, sel: string) {
  return page.evaluate((sel) => {
    const out: string[] = [];
    for (const card of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      if (getComputedStyle(card).visibility === 'hidden' || card.offsetHeight === 0) continue;
      const cr = card.getBoundingClientRect();
      if (cr.top < -1 || cr.bottom > innerHeight + 1) out.push(`card off-screen: ${card.className}`);
      for (const e of Array.from(card.querySelectorAll<HTMLElement>('h3, p, span, li'))) {
        const r = e.getBoundingClientRect();
        if (!r.width || !e.textContent?.trim()) continue;
        if (r.bottom > cr.bottom + 1 || r.right > cr.right + 1) out.push(`clipped: "${e.textContent.trim().slice(0, 40)}"`);
        if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible') out.push(`overflow: "${e.textContent.trim().slice(0, 40)}"`);
      }
    }
    return Array.from(new Set(out));
  }, sel);
}

test('skills: one big card; every domain fits and is readable', async ({ page }) => {
  const errors = watchErrors(page);
  await openSite(page);
  const card = page.locator('.sx1__card');
  for (const p of [0.12, 0.3, 0.42, 0.55, 0.68, 0.8, 0.88]) {
    await scrollToChapter(page, 'core', p, 1400);
    await expect(card).toBeInViewport({ ratio: 0.98 });
    // Exactly one domain is shown, and nothing in it is clipped by the card.
    await expect(page.locator('.sx1-panel.is-active')).toHaveCount(1);
    expect(await clipped(page, '.sx1__card')).toEqual([]);
    // Tool names are large enough to read.
    const fs = await page.locator('.sx1-panel.is-active .sx1-tool__name').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(fs).toBeGreaterThanOrEqual(15);
  }
  await expect(page.locator('[data-total="domains"]')).toHaveText(/0?7/);
  expect(errors).toEqual([]);
});

test('skills: only the current domain is visible (previous one is removed)', async ({ page }) => {
  await openSite(page);
  await scrollToChapter(page, 'core', 0.42, 1600);
  const visible = await page.locator('.sx1-panel').evaluateAll((els) =>
    els.filter((e) => Number(getComputedStyle(e.querySelector('.sx1-panel__name')!).opacity) > 0.5).length,
  );
  expect(visible).toBe(1);
});

test('in progress: the front card is on screen and readable', async ({ page }) => {
  await openSite(page);
  await scrollToChapter(page, 'lab', 0.5, 1500);
  const card = page.locator('.wip-card.is-active');
  await expect(card).toHaveCount(1);
  await expect(card).toBeInViewport();
  expect(await clipped(page, '.wip-card.is-active')).toEqual([]);
});

test('achievements: front card is large, readable and side cards come forward on click', async ({ page }) => {
  const errors = watchErrors(page);
  await openSite(page);
  await scrollToChapter(page, 'signals', 0.12, 1500);
  const front = page.locator('.aw-card.is-active');
  await expect(front).toHaveCount(1);
  const box = (await front.boundingBox())!;
  expect(box.width).toBeGreaterThan(260);
  expect(box.height).toBeGreaterThan(300);
  await expect(front).toBeInViewport({ ratio: 0.95 });
  expect(await clipped(page, '.aw-card.is-active')).toEqual([]);
  // Placeholder profile links must not be clickable links yet.
  await expect(page.locator('a.aw-card[href*="PLACEHOLDER"]')).toHaveCount(0);
  // Bring the second card forward.
  // Click the visible (right-hand) edge of the side card, as a visitor would.
  const second = page.locator('.aw-card').nth(1);
  const sb = (await second.boundingBox())!;
  await page.mouse.click(Math.min(sb.x + sb.width - 18, page.viewportSize()!.width - 8), sb.y + sb.height / 2);
  await page.waitForTimeout(2200);
  await expect(page.locator('.aw-card').nth(1)).toHaveClass(/is-active/);
  expect(errors).toEqual([]);
});

test('menu navigates to Contact', async ({ page, isMobile }) => {
  await openSite(page);
  await page.locator('.nav__menu').click();
  await expect(page.locator('#site-menu')).toHaveClass(/is-open/);
  await page.locator('.menu__link', { hasText: 'Contact' }).click();
  await expect(page.locator('[data-chapter="transmit"]')).toHaveClass(/is-active/, { timeout: 20_000 });
  void isMobile;
});

test('no section-title pop-ups; experience captions sit on screen and stay compact', async ({ page }) => {
  await openSite(page);
  await scrollToChapter(page, 'origin', 0.3, 1500);
  await expect(page.locator('.slate')).toHaveCount(0);
  const cap = page.locator('.journey__item').filter({ has: page.locator('.journey__title') });
  const visible = await cap.evaluateAll((els) => els.filter((e) => Number(getComputedStyle(e).opacity) > 0.5).map((e) => e.getBoundingClientRect().toJSON()));
  expect(visible.length).toBe(1);
  const r = visible[0] as DOMRect;
  const vw = page.viewportSize()!;
  expect(r.right).toBeLessThanOrEqual(vw.width + 1);
  expect(r.bottom).toBeLessThanOrEqual(vw.height + 1);
  expect(r.width).toBeLessThanOrEqual(Math.min(480, vw.width));
});
