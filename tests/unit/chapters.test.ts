import { describe, expect, it } from 'vitest';
import { CHAPTERS, chapterVh, formatAltitude } from '../../src/config/chapters';
import { readingFocus } from '../../src/config/reading';

describe('chapters', () => {
  it('ids are unique and every chapter has scroll length', () => {
    const ids = CHAPTERS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    CHAPTERS.forEach((c) => expect(chapterVh(c, 2)).toBeGreaterThan(50));
  });
  it('dashboard chapters stay reasonably short (no "stuck" scrolling)', () => {
    const vh = (id: string) => chapterVh(CHAPTERS.find((c) => c.id === id)!, 2);
    expect(vh('signals')).toBeLessThanOrEqual(320);
    expect(vh('lab')).toBeLessThanOrEqual(450);
    expect(vh('core')).toBeLessThanOrEqual(560);
  });
});

describe('formatAltitude', () => {
  it('formats orbit, metres and digital', () => {
    expect(formatAltitude(35_786_000)).toMatch(/km$/);
    expect(formatAltitude(320)).toBe('320 m');
    expect(formatAltitude(0.4)).toBe('0.4 m');
    expect(formatAltitude(-1e9)).toMatch(/DIGITAL/);
  });
});

describe('readingFocus', () => {
  it('is 0–1 and never exceeds 1', () => {
    for (const c of CHAPTERS)
      for (let p = 0; p <= 1; p += 0.05) {
        const f = readingFocus(c.id, p);
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThanOrEqual(1);
      }
  });
});

describe('descent → city handoff', () => {
  it('is seamless (no veil / flash between them)', () => {
    expect(CHAPTERS.find((c) => c.id === 'descent')!.out.kind).toBe('none');
  });
});
