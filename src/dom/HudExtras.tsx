import { useEffect, useRef, useState } from 'react';
import { CHAPTERS } from '../config/chapters';
import { scroll, subscribeScroll } from '../core/scroll';
import { selectMode, useExperience } from '../store/useExperience';
import { scramble } from './ui/primitives';

const FPS = 24;
const FILM_SECONDS = 210;

/** Viewfinder corners + film timecode (scroll = timeline) + REC indicator. */
export function Viewfinder() {
  const tc = useRef<HTMLSpanElement>(null);
  const mode = useExperience(selectMode);
  const chapter = useExperience((s) => s.chapter);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = 0;
      const t = scroll.global * FILM_SECONDS;
      const f = Math.floor((t % 1) * FPS);
      const s = Math.floor(t) % 60;
      const m = Math.floor(t / 60);
      if (tc.current) tc.current.textContent = `TC 00:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`;
    };
    const un = subscribeScroll(() => {
      if (!raf) raf = requestAnimationFrame(draw);
    });
    draw();
    return () => {
      un();
      cancelAnimationFrame(raf);
    };
  }, []);
  if (mode === 'fallback') return null;
  return (
    <div className={`viewfinder${chapter === 'orbit' ? ' is-hidden' : ''}`} aria-hidden="true">
      <i className="vf vf--tl" />
      <i className="vf vf--tr" />
      <i className="vf vf--bl" />
      <i className="vf vf--br" />
      <div className="vf-tc mono">
        <span className="vf-rec">REC</span>
        <span ref={tc}>TC 00:00:00:00</span>
      </div>
    </div>
  );
}

/** Film slate that flashes the chapter name when a new chapter starts. */
export function ChapterSlate() {
  const chapter = useExperience((s) => s.chapter);
  const introDone = useExperience((s) => s.introDone);
  const mode = useExperience(selectMode);
  const [shown, setShown] = useState<string | null>(null);
  const title = useRef<HTMLSpanElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (!introDone) return;
    if (first.current) {
      first.current = false;
      return;
    }
    // Seamless handoffs (descent → city) get no title card.
    if (chapter === 'origin') return;
    setShown(chapter);
    const t = window.setTimeout(() => setShown(null), 2600);
    return () => window.clearTimeout(t);
  }, [chapter, introDone]);

  useEffect(() => {
    if (shown && title.current) scramble(title.current, title.current.dataset.text || '', 480);
  }, [shown]);

  if (mode === 'fallback') return null;
  const i = CHAPTERS.findIndex((c) => c.id === (shown ?? chapter));
  const def = CHAPTERS[i];
  return (
    <div className={`slate mono${shown ? ' is-on' : ''}`} aria-hidden="true">
      <span className="slate__ch">CH {String(i + 1).padStart(2, '0')}</span>
      <span className="slate__bar" />
      <span ref={title} className="slate__title" data-text={def.title.toUpperCase()}>
        {def.title.toUpperCase()}
      </span>
      <span className="slate__take">{def.label.toUpperCase()}</span>
    </div>
  );
}

/** Cursor-follow spotlight on HUD panels (sets --mx/--my on the hovered panel). */
export function usePanelSpotlight() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let last: HTMLElement | null = null;
    const onMove = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('.panel') ?? null;
      if (last && last !== el) last.classList.remove('is-lit');
      last = el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
      el.classList.add('is-lit');
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
}
