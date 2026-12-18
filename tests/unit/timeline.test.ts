import { describe, expect, it } from 'vitest';
import { builtLayout, coreSpans, CORE_RANGE, labSpans, LAB_RANGE, signalSpans, SIGNAL_RANGE, spread } from '../../src/config/timeline';

describe('spread', () => {
  it('splits a range into equal, ordered, non-overlapping spans', () => {
    const s = spread(4, 0.1, 0.9, 1);
    expect(s).toHaveLength(4);
    s.forEach((x, i) => {
      expect(x.a).toBeLessThan(x.c);
      expect(x.c).toBeLessThan(x.b);
      if (i) expect(x.a).toBeCloseTo(s[i - 1].b, 6);
    });
    expect(s[0].a).toBeCloseTo(0.1, 6);
    expect(s[3].b).toBeCloseTo(0.9, 6);
  });
  it('handles a single item', () => {
    const [x] = spread(1, 0.2, 0.8, 1);
    expect(x.c).toBeCloseTo(0.5, 6);
  });
});

describe('chapter ranges', () => {
  it.each([
    ['skills', coreSpans(7), CORE_RANGE],
    ['in progress', labSpans(3), LAB_RANGE],
    ['achievements', signalSpans(4), SIGNAL_RANGE],
  ] as const)('%s spans stay inside their range', (_n, spans, range) => {
    expect(spans[0].a).toBeGreaterThanOrEqual(range[0] - 1e-9);
    expect(spans[spans.length - 1].b).toBeLessThanOrEqual(range[1] + 1e-9);
  });
});

describe('builtLayout', () => {
  it('maps progress to project index and local t', () => {
    const L = builtLayout(3);
    expect(L.at(0).index).toBe(-1);
    expect(L.at(L.intro + L.per * 0.5).index).toBe(0);
    expect(L.at(0.9999).index).toBe(2);
    const t = L.at(L.intro + L.per * 1.25);
    expect(t.index).toBe(1);
    expect(t.t).toBeCloseTo(0.25, 5);
  });
});
