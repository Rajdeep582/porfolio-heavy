import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CHAPTERS, type ChapterId } from '../config/chapters';
import { useExperience } from '../store/useExperience';
import { readingFocus } from '../config/reading';
import { fx } from './fx';

gsap.registerPlugin(ScrollTrigger);

export type LayoutEntry = { id: ChapterId; top: number; height: number };

/**
 * Single source of truth for scroll → film timeline mapping.
 * Mutable (read every frame by WebGL), never stored in React state.
 */
export const scroll = {
  y: 0,
  velocity: 0,
  vh: typeof window !== 'undefined' ? window.innerHeight : 800,
  max: 1,
  layout: [] as LayoutEntry[],
  /** Index of the chapter that contains the scroll position. */
  index: 0,
  /** Local progress (0–1) inside the active chapter. */
  local: 0,
  /** Global progress (0–1) across the whole page. */
  global: 0,
};

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

let lenis: Lenis | null = null;
let damp = 1;
let lastRead = -1;
/** Elements that read --read (set there, not on :root: a root custom property restyles the whole page). */
let readTargets: HTMLElement[] = [];
/** performance.now() of the last scroll movement (heavy work waits for calm). */
export const scrollActivity = { last: 0 };
/** True while the page is moving or moved within `ms`. */
export const isScrolling = (ms = 260) => performance.now() - scrollActivity.last < ms;
export const getLenis = () => lenis;

export function measureLayout() {
  scroll.vh = window.innerHeight;
  const fallback = document.documentElement.classList.contains('is-fallback');
  scroll.layout = CHAPTERS.map((c, i) => {
    const el = document.getElementById(`ch-${c.id}`);
    if (!el) return { id: c.id, top: 0, height: 0 };
    const r = el.getBoundingClientRect();
    // Non-last chapters carry a 100svh sticky tail that overlaps the next chapter.
    const tail = !fallback && i < CHAPTERS.length - 1 ? window.innerHeight : 0;
    return { id: c.id, top: r.top + window.scrollY, height: Math.max(1, r.height - tail) };
  });
  scroll.max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  readTargets = Array.from(document.querySelectorAll<HTMLElement>('.chapter .stage'));
  lastRead = -1;
  updateFromY(window.scrollY);
}

export function updateFromY(y: number) {
  if (y !== scroll.y) scrollActivity.last = performance.now();
  scroll.y = y;
  scroll.global = clamp01(y / scroll.max);
  const L = scroll.layout;
  if (!L.length) return;
  let i = 0;
  for (let k = 0; k < L.length; k++) if (y >= L[k].top - 0.5) i = k;
  scroll.index = i;
  scroll.local = clamp01((y - L[i].top) / span(i));
  useExperience.getState().setChapter(L[i].id);
  const read = Math.round(readingFocus(L[i].id, scroll.local) * 100) / 100;
  if (read !== lastRead) {
    lastRead = read;
    const v = String(read);
    for (const el of readTargets) el.style.setProperty('--read', v);
  }
  listeners.forEach((fn) => fn());
}

const listeners = new Set<() => void>();
/** Subscribe to scroll updates (DOM state that needs discrete updates). */
export function subscribeScroll(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Scroll span of a chapter. The last chapter ends when the page ends (height − 1 viewport). */
function span(i: number) {
  const e = scroll.layout[i];
  return i === scroll.layout.length - 1 ? Math.max(1, e.height - scroll.vh) : e.height;
}

/** Unclamped local progress of any chapter (negative before, >1 after). */
export function localProgress(id: ChapterId): number {
  const i = scroll.layout.findIndex((l) => l.id === id);
  if (i < 0) return 0;
  return (scroll.y - scroll.layout[i].top) / span(i);
}

/** Distance in viewport heights from the scroll position to the nearest chapter boundary. */
export function nearestBoundary(): { distVh: number; from: number } {
  const L = scroll.layout;
  let best = Infinity;
  let from = -1;
  for (let k = 1; k < L.length; k++) {
    const d = (scroll.y - L[k].top) / scroll.vh;
    if (Math.abs(d) < Math.abs(best)) {
      best = d;
      from = k - 1;
    }
  }
  return { distVh: best, from };
}

export function initScroll(smooth: boolean) {
  destroyScroll();
  const onNativeScroll = () => updateFromY(window.scrollY);
  window.addEventListener('scroll', onNativeScroll, { passive: true });
  cleanupFns.push(() => window.removeEventListener('scroll', onNativeScroll));

  if (smooth) {
    lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 0.85,
      touchMultiplier: 1.1,
      // Reading zones: damp input slightly while copy is on screen, never stop.
      virtualScroll: (d) => {
        const L = scroll.layout[scroll.index];
        const k = L ? 1 - 0.3 * readingFocus(L.id, scroll.local) : 1;
        damp += (k - damp) * 0.35;
        d.deltaY *= damp;
        d.deltaX *= damp;
        return true;
      },
    });
    lenis.on('scroll', (l: Lenis) => {
      scroll.velocity = l.velocity;
      scrollActivity.last = performance.now();
      ScrollTrigger.update();
    });
    const raf = (time: number) => lenis?.raf(time * 1000);
    // Prioritised: Lenis always updates before anything else in the frame (incl. the WebGL render).
    gsap.ticker.add(raf, false, true);
    gsap.ticker.lagSmoothing(0);
    cleanupFns.push(() => gsap.ticker.remove(raf));
  }

  let t: number | undefined;
  let lastW = window.innerWidth;
  let lastH = window.innerHeight;
  const onResize = (e?: Event) => {
    // Mobile URL-bar show/hide only changes the height a little; layout uses svh, so skip the costly refresh.
    if (e && e.type === 'resize' && window.innerWidth === lastW && Math.abs(window.innerHeight - lastH) < 160) return;
    lastW = window.innerWidth;
    lastH = window.innerHeight;
    window.clearTimeout(t);
    t = window.setTimeout(() => {
      measureLayout();
      ScrollTrigger.refresh();
    }, 150);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  const main = document.getElementById('main');
  let ro: ResizeObserver | null = null;
  if (main && 'ResizeObserver' in window) {
    ro = new ResizeObserver(() => onResize());
    ro.observe(main);
  }
  cleanupFns.push(() => {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    ro?.disconnect();
  });
  measureLayout();
}

const cleanupFns: Array<() => void> = [];
export function destroyScroll() {
  while (cleanupFns.length) cleanupFns.pop()!();
  lenis?.destroy();
  lenis = null;
}

export function scrollToY(y: number, immediate = false) {
  const reduce = !lenis;
  if (lenis) lenis.scrollTo(y, { immediate, duration: immediate ? 0 : 1.8, easing: (t) => 1 - Math.pow(1 - t, 4), force: true });
  else window.scrollTo({ top: y, behavior: immediate || reduce ? 'auto' : 'smooth' });
}

let jumping = false;
/**
 * Long jumps (more than one chapter away) fade to black, cut, and fade back in
 * (~0.75 s total) instead of flying through every chapter in between.
 */
export function scrollToChapter(id: ChapterId, offset = 0, immediate = false) {
  measureLayout();
  const i = scroll.layout.findIndex((l) => l.id === id);
  const e = scroll.layout[i];
  if (!e) return;
  const y = e.top + offset * e.height + 2;
  const far = Math.abs(i - scroll.index) > 1;
  const webgl = document.documentElement.classList.contains('is-webgl');
  if (!immediate && far && webgl && lenis) {
    if (jumping) return;
    jumping = true;
    gsap.killTweensOf(fx, 'navFlash');
    gsap
      .timeline({ onComplete: () => void (jumping = false) })
      .to(fx, { navFlash: 1, duration: 0.24, ease: 'power2.in' })
      .add(() => scrollToY(y, true))
      .to(fx, { navFlash: 0, duration: 0.55, ease: 'power2.out' }, '+=0.08');
    return;
  }
  scrollToY(y, immediate);
}

export function lockScroll(lock: boolean) {
  if (lenis) lock ? lenis.stop() : lenis.start();
  document.documentElement.classList.toggle('scroll-locked', lock);
}
