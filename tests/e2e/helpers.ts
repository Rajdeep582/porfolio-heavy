import { expect, type Page } from '@playwright/test';

/** Collects page errors / console errors so every test can assert a clean run. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // GPU driver chatter from software rendering is not an app error.
    if (/GL Driver|GPU stall|WebGL|swiftshader/i.test(t)) return;
    errors.push(`console: ${t}`);
  });
  return errors;
}

/** Opens the site (low tier keeps CI fast) and waits for the loader to leave. */
export async function openSite(page: Page, query = '?tier=low') {
  await page.goto(`/${query}`, { waitUntil: 'load' });
  await expect(page.locator('.loader')).toHaveCount(0, { timeout: 60_000 });
}

/** Scrolls to chapter-local progress p (0–1) and lets smooth scroll settle. */
export async function scrollToChapter(page: Page, id: string, p: number, settle = 1200) {
  await page.evaluate(
    ([id, p]) => {
      const el = document.querySelector<HTMLElement>(`[data-chapter="${id}"]`)!;
      const top = el.getBoundingClientRect().top + window.scrollY;
      window.scrollTo(0, top + (p as number) * Math.max(0, el.offsetHeight - window.innerHeight));
    },
    [id, p] as const,
  );
  await page.waitForTimeout(settle);
}
