import type { ChapterId } from './chapters';
import { builtLayout, originSpans, RETURN_ORBIT_AT, spread, type Span } from './timeline';
import { journey } from '../content/journey';
import { skills } from '../content/skills';
import { achievements } from '../content/achievements';
import { visibleProjectsNow } from '../hooks/useVisibleProjects';

/**
 * "Reading zones": chapter-local windows where a card or headline the visitor
 * should read is on screen. While inside one, wheel/touch input is damped so a
 * fast flick glides through instead of skipping the copy.
 */
function zones(id: ChapterId): Span[] {
  switch (id) {
    case 'orbit':
      return [{ a: 0, b: 0.16, c: 0.06 }];
    case 'descent':
      return [{ a: 0.36, b: 0.68, c: 0.52 }];
    case 'origin':
      return originSpans(journey.length);
    case 'room':
      return spread(2, 0.1, 0.78);
    case 'core':
      return [{ a: 0.02, b: 0.98, c: 0.5 }];
    case 'built': {
      const n = Math.max(1, visibleProjectsNow().length);
      const L = builtLayout(n);
      const out: Span[] = [{ a: 0, b: L.intro * 0.85, c: L.intro * 0.4 }];
      for (let i = 0; i < n; i++) {
        const s = L.seg(i);
        const w = s.b - s.a;
        out.push({ a: s.a + w * 0.3, b: s.a + w * 0.84, c: s.a + w * 0.57 });
      }
      return out;
    }
    case 'lab':
      return [{ a: 0.02, b: 0.98, c: 0.5 }];
    case 'signals':
      return [{ a: 0.02, b: 0.98, c: 0.5 }];
    case 'transmit':
      return [{ a: RETURN_ORBIT_AT, b: 1.01, c: 0.8 }];
    default:
      return [];
  }
}

const cache = new Map<string, Span[]>();

/** 0 = free scroll, 1 = fully inside a reading window. */
export function readingFocus(id: ChapterId, p: number): number {
  const key = `${id}:${id === 'built' ? visibleProjectsNow().length : 0}`;
  let z = cache.get(key);
  if (!z) cache.set(key, (z = zones(id)));
  let f = 0;
  for (const s of z) {
    const w = s.b - s.a;
    const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
    const v = ease((p - s.a) / (w * 0.22)) * (1 - ease((p - (s.b - w * 0.22)) / (w * 0.22)));
    if (v > f) f = v;
  }
  return f;
}
