import { useEffect, useRef, useState } from 'react';
import { CHAPTERS, formatAltitude } from '../config/chapters';
import { scroll, scrollToChapter, subscribeScroll } from '../core/scroll';
import { useExperience } from '../store/useExperience';

/** Log-space interpolation so 35,786 km → 12 km reads like a real descent. */
function altitudeAt(index: number, local: number): number {
  const [a, b] = CHAPTERS[index].alt;
  if (a > 0 && b > 0) return Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * local);
  return a + (b - a) * local;
}

export function Altimeter() {
  const markerRef = useRef<HTMLDivElement>(null);
  const readRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const chapter = useExperience((s) => s.chapter);
  const layoutVersion = useExperience((s) => s.layoutVersion);
  const [ticks, setTicks] = useState<number[]>([]);

  useEffect(() => {
    const measure = () => setTicks(scroll.layout.map((l) => Math.min(1, l.top / scroll.max)));
    measure();
    window.addEventListener('resize', measure);
    const t = window.setTimeout(measure, 400);
    return () => {
      window.removeEventListener('resize', measure);
      window.clearTimeout(t);
    };
  }, [layoutVersion]);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const g = scroll.global;
      if (markerRef.current) markerRef.current.style.transform = `translateY(calc(${g} * var(--alt-h)))`;
      if (barRef.current) barRef.current.style.transform = `scaleX(${g})`;
      if (readRef.current) readRef.current.textContent = `ALT ${formatAltitude(altitudeAt(scroll.index, scroll.local))}`;
    };
    // Quiet HUD: rail + progress line show while scrolling, fade after a short idle.
    // Toggle on the two HUD elements only (a class on :root would restyle the whole page), and only on change.
    const els = Array.from(document.querySelectorAll<HTMLElement>('.altimeter, .progress-line'));
    let on = false;
    const set = (v: boolean) => {
      if (v === on) return;
      on = v;
      els.forEach((e) => e.classList.toggle('is-scrolling', v));
    };
    let idle = 0;
    let lastY = scroll.y;
    const un = subscribeScroll(() => {
      if (!raf) raf = requestAnimationFrame(update);
      if (Math.abs(scroll.y - lastY) < 1) return;
      lastY = scroll.y;
      set(true);
      window.clearTimeout(idle);
      idle = window.setTimeout(() => set(false), 1100);
    });
    update();
    return () => {
      un();
      cancelAnimationFrame(raf);
      window.clearTimeout(idle);
      set(false);
    };
  }, [ticks]);

  return (
    <>
      <nav className="altimeter mono" aria-label="Chapters">
        <div className="altimeter__scale" aria-hidden="true" />
        <ol>
          {CHAPTERS.map((c, i) => (
            <li key={c.id} style={{ top: `${(ticks[i] ?? i / CHAPTERS.length) * 100}%` }} className={`${c.tick ? 'is-major' : 'is-minor'}${chapter === c.id ? ' is-current' : ''}`}>
              <button type="button" onClick={() => scrollToChapter(c.id)} aria-current={chapter === c.id ? 'step' : undefined} data-magnetic>
                <span className="altimeter__label">{c.label}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="altimeter__marker" ref={markerRef} aria-hidden="true" />
        <span ref={readRef} className="altimeter__read" aria-hidden="true">
          ALT 35,786 km
        </span>
      </nav>
      <div className="progress-line" aria-hidden="true">
        <div ref={barRef} />
      </div>
    </>
  );
}
