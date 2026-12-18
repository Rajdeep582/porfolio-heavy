import { useLayoutEffect, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { selectMode, useExperience } from '../store/useExperience';
import { scramble } from '../dom/ui/primitives';

gsap.registerPlugin(ScrollTrigger);

/**
 * Builds a GSAP timeline scrubbed by the section's scroll range.
 * Timeline positions are chapter-local progress (0 → 1), so changing a
 * chapter's length never breaks timing. Disabled in fallback mode.
 */
export function useScrub(
  ref: RefObject<HTMLElement>,
  build: (tl: gsap.core.Timeline, el: HTMLElement) => void,
  deps: unknown[] = [],
) {
  const mode = useExperience(selectMode);
  const layoutVersion = useExperience((s) => s.layoutVersion);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || mode === 'fallback' || mode === null) return;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: el, start: 'top top', end: () => `+=${Math.max(1, el.offsetHeight - window.innerHeight)}`, scrub: true, invalidateOnRefresh: true },
      });
      build(tl, el);
      tl.set({}, {}, 1);
    }, el);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, layoutVersion, ...deps]);
}

/**
 * Re-triggers the CSS reveal kit on an element (bracket draw-in, chip stagger,
 * heading mask) and decodes its `[data-decode]` mono labels.
 */
export function reveal(target: gsap.TweenTarget) {
  gsap.utils.toArray<HTMLElement>(target).forEach((el) => {
    if (!(el instanceof HTMLElement)) return;
    el.classList.remove('is-revealed');
    void el.offsetWidth;
    el.classList.add('is-revealed');
    el.querySelectorAll<HTMLElement>('[data-decode]').forEach((d) => {
      const text = d.dataset.decode || d.textContent || '';
      d.dataset.decode = text;
      scramble(d, text, 420);
    });
  });
}

function markAt(target: gsap.TweenTarget, at: number) {
  gsap.utils.toArray<HTMLElement>(target).forEach((el) => {
    if (el instanceof HTMLElement) el.dataset.at = at.toFixed(4);
  });
}

/**
 * Fade + lift an element in at `a` and out at `b` (local progress).
 * Uses opacity (not visibility) so screen readers can still reach the copy;
 * pointer-events follow visibility. `data-at` lets keyboard focus scroll here.
 */
export function windowed(
  tl: gsap.core.Timeline,
  target: gsap.TweenTarget,
  a: number,
  b: number,
  opts: { fade?: number; y?: number; x?: number; keepEnd?: boolean } = {},
) {
  const fade = opts.fade ?? 0.05;
  const y = opts.y ?? 28;
  const x = opts.x ?? 0;
  markAt(target, Math.min(0.999, Math.max(0.001, a <= 0 ? 0.01 : (a + Math.min(b, 1)) / 2)));
  if (a <= 0) {
    gsap.set(target, { opacity: 1, pointerEvents: 'auto' });
    reveal(target);
  } else
    tl.fromTo(
      target,
      { opacity: 0, y, x, pointerEvents: 'none' },
      { opacity: 1, y: 0, x: 0, pointerEvents: 'auto', duration: fade, ease: 'power2.out', onStart: () => reveal(target) },
      Math.max(0, a - fade),
    );
  if (!opts.keepEnd && b < 1) tl.to(target, { opacity: 0, y: -y * 0.6, pointerEvents: 'none', duration: fade, ease: 'power2.in' }, Math.min(1 - fade, b - fade));
}
