import { BUILT_INTRO_VH, BUILT_PER_PROJECT_VH } from './chapters';

/**
 * Shared timing between DOM overlays and WebGL scenes. All values are
 * chapter-local progress (0–1), so chapter lengths can change freely.
 */
export type Span = { a: number; b: number; c: number };

/** Evenly distribute n items across [start, end]; returns window + centre. */
export function spread(n: number, start: number, end: number, fill = 0.84): Span[] {
  const step = (end - start) / Math.max(1, n);
  return Array.from({ length: n }, (_, i) => {
    const c = start + step * (i + 0.5);
    const half = (step * fill) / 2;
    return { a: c - half, b: c + half, c };
  });
}

/** CH 02: about lines embedded in the clouds (centre progress per line). */
export const ABOUT_LINE_AT = [0.14, 0.32, 0.7, 0.86];

export const originSpans = (n: number) => spread(n, 0.15, 0.86);
/** CH 05 Skills dashboard: header, then one span per category card (cards stay filled). */
export const CORE_RANGE: [number, number] = [0.08, 0.9];
export const coreSpans = (n: number) => spread(n, CORE_RANGE[0], CORE_RANGE[1], 1);

/** CH 07 In Progress: cards stack one per span. */
export const LAB_RANGE: [number, number] = [0.1, 0.9];
export const labSpans = (n: number) => spread(n, LAB_RANGE[0], LAB_RANGE[1], 1);

/** CH 08 Achievements: pinned horizontal gallery travels across this range. */
export const SIGNAL_RANGE: [number, number] = [0.1, 0.88];
export const signalSpans = (n: number) => spread(n, SIGNAL_RANGE[0], SIGNAL_RANGE[1], 1);

/** Built-worlds layout: intro, then one segment per project. */
export function builtLayout(n: number) {
  const total = BUILT_INTRO_VH + BUILT_PER_PROJECT_VH * Math.max(1, n);
  const intro = BUILT_INTRO_VH / total;
  const per = BUILT_PER_PROJECT_VH / total;
  const seg = (i: number) => ({ a: intro + per * i, b: intro + per * (i + 1) });
  /** Map chapter-local progress → { index, t } where t is 0–1 inside the project segment. */
  const at = (p: number) => {
    if (p < intro) return { index: -1, t: p / intro };
    const i = Math.min(n - 1, Math.floor((p - intro) / per));
    return { index: i, t: (p - intro - per * i) / per };
  };
  return { intro, per, seg, at };
}

/** Phases inside one project segment. */
export const PROJECT_PHASE = { approach: [0, 0.3], hold: [0.3, 0.8], exit: [0.8, 1] } as const;

/** CH 09: local progress where the reverse zoom lands back in orbit (contact appears). */
export const RETURN_ORBIT_AT = 0.56;
