/**
 * Per-frame shared effect channels. Chapters write, PostFX / veil read.
 * Mutable singleton — never React state. No three.js import here so the
 * DOM bundle stays free of WebGL code.
 */
export const fx = {
  /** Extra flash requested by a chapter (0–1), e.g. Return's internal stage cuts. */
  flash: 0,
  flashColor: '#E8ECF5',
  /** Final veil value written by TransitionDriver (0–1). */
  veil: 0,
  /** Chromatic aberration amount (0–1). */
  aberration: 0,
  /** Additive bloom boost. */
  bloom: 0,
  /** World-space DOF focus distance (high tier). */
  focus: 8,
  focusRange: 6,
  /** 0 = cyan, 1 = crimson alert (CH 05 cyber moment). */
  alert: 0,
  /** Portal zoom (case-study open) 0–1. */
  portal: 0,
  /** Fade-cut used for long navigation jumps (menu / altimeter). */
  navFlash: 0,
  navColor: '#05070D',
};

export const pointer = { x: 0, y: 0, fine: false };

if (typeof window !== 'undefined') {
  pointer.fine = window.matchMedia?.('(pointer: fine)').matches ?? false;
  window.addEventListener(
    'pointermove',
    (e) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
    },
    { passive: true },
  );
}
