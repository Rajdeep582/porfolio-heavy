import { useCallback, useEffect, useRef, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import gsap from 'gsap';
import { Chapter } from './Chapter';
import { achievements, counters, type Achievement } from '../../content/achievements';
import { SIGNAL_RANGE } from '../../config/timeline';
import { Copy } from '../ui/primitives';
import { useScrub } from '../../hooks/useScrub';
import { isRealUrl } from '../../content/placeholder';
import { useLocalIndex, useLocalProgress } from '../../hooks/useChapter';
import { localProgress, scrollToY } from '../../core/scroll';

const KIND_LABEL: Record<Achievement['kind'], string> = { profile: 'Coding profile', badge: 'Badge', cert: 'Certification', award: 'Award' };
const TIER_LABEL = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' } as const;
/** Cards = achievements + one "next" slot that waits for future entries. */
const N = achievements.length;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Continuous focus index with a dwell: each card pauses centred before the next one slides in. */
function focusAt(p: number) {
  const f = Math.min(N - 1, Math.max(0, ((p - SIGNAL_RANGE[0]) / (SIGNAL_RANGE[1] - SIGNAL_RANGE[0])) * (N - 1)));
  const i = Math.floor(f);
  return i + smooth(0.35, 0.75, f - i);
}
const progressFor = (i: number) => SIGNAL_RANGE[0] + (i / Math.max(1, N - 1)) * (SIGNAL_RANGE[1] - SIGNAL_RANGE[0]);

function Visual({ a }: { a: Achievement }) {
  if (a.stat)
    return (
      <div className="aw-vis aw-vis--stat" aria-hidden="true">
        <span className="aw-vis__orbit" />
        <span className="aw-vis__orbit aw-vis__orbit--2" />
        <span className="aw-vis__stat display">{a.stat}</span>
        {a.statLabel && <span className="aw-vis__label mono">{a.statLabel}</span>}
      </div>
    );
  return (
    <div className="aw-vis aw-vis--medals" aria-hidden="true">
      {(a.tiers ?? []).map((t) => (
        <span key={t} className={`aw-medal aw-medal--${t}`}>
          <span className="aw-medal__face">
            <span className="aw-medal__tier mono">{TIER_LABEL[t]}</span>
            <span className="aw-medal__star">★</span>
          </span>
        </span>
      ))}
    </div>
  );
}

/**
 * CH 08 — Achievements as a 3D card carousel. Scroll brings each card to the
 * front (it pauses there to be read), neighbours fan out to the sides. The front
 * card tilts toward the pointer and links to the profile; clicking a side card
 * brings it to the front.
 */
export function AchievementsSection() {
  const ref = useRef<HTMLElement>(null);
  const cards = useRef<(HTMLElement | null)[]>([]);
  const counted = useRef(false);
  const focus = useLocalIndex('signals', (p) => Math.round(focusAt(p)));

  // Carousel layout, written straight to style on every scroll update (no React re-render).
  const layout = useCallback((p: number) => {
    const f = focusAt(p);
    const enter = smooth(0.0, SIGNAL_RANGE[0], p);
    const leave = smooth(SIGNAL_RANGE[1] + 0.02, 1, p);
    const w = cards.current[0]?.offsetWidth ?? 380;
    cards.current.forEach((el, i) => {
      if (!el) return;
      const d = i - f;
      const ad = Math.abs(d);
      const cd = Math.max(-1.6, Math.min(1.6, d));
      const x = cd * w * 0.68 + (d - cd) * w * 0.2;
      const y = (1 - enter) * (140 + i * 30) + ad * 14 - leave * 60;
      const z = -ad * 170;
      const ry = -cd * 26;
      const s = 1 - Math.min(ad, 2) * 0.075;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) scale(${s.toFixed(3)})`;
      const op = Math.max(0, Math.min(1, (1.9 - ad) * 1.2)) * enter * (1 - leave);
      el.style.opacity = String(op);
      el.style.pointerEvents = op > 0.2 ? 'auto' : 'none';
      el.style.zIndex = String(100 - Math.round(ad * 10));
      el.style.setProperty('--dim', String(Math.min(1, ad)));
    });
  }, []);
  useLocalProgress('signals', layout);
  useEffect(() => {
    layout(localProgress('signals'));
    const onResize = () => layout(localProgress('signals'));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [layout]);

  useScrub(ref, (tl, el) => {
    const q = <T extends Element>(sel: string) => Array.from(el.querySelectorAll<T>(sel));
    tl.fromTo(q('.dash-scrim'), { opacity: 0 }, { opacity: 1, duration: 0.05 }, 0);
    tl.to(q('.dash-scrim'), { opacity: 0, duration: 0.06 }, 0.93);
    tl.fromTo(q('.aw__head [data-in]'), { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.03, stagger: 0.008, ease: 'power2.out' }, 0.004);
    tl.fromTo(q('.aw__rail'), { opacity: 0 }, { opacity: 1, duration: 0.04 }, 0.04);
    tl.fromTo(el.querySelector('.aw__rail-fill'), { scaleX: 0 }, { scaleX: 1, duration: SIGNAL_RANGE[1] - SIGNAL_RANGE[0], ease: 'none' }, SIGNAL_RANGE[0]);
    tl.to(q('.aw__head, .aw__rail'), { opacity: 0, y: -24, duration: 0.06, ease: 'power2.in' }, 0.93);
  });

  // Count up once on reveal.
  const runCount = () => {
    if (counted.current || !ref.current) return;
    counted.current = true;
    ref.current.querySelectorAll<HTMLElement>('[data-count]').forEach((n) => {
      const target = Number(n.dataset.count);
      const o = { v: 0 };
      gsap.to(o, { v: target, duration: 1.6, ease: 'power2.out', onUpdate: () => (n.textContent = Math.round(o.v).toLocaleString('en-IN')) });
    });
  };
  useLocalProgress('signals', (p) => p > 0.02 && p < 1 && runCount());

  // Pointer tilt + sheen on the front card.
  const onMove = (e: RPointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    el.style.setProperty('--rx', `${((0.5 - y) * 10).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${((x - 0.5) * 12).toFixed(2)}deg`);
  };
  const onLeave = (e: RPointerEvent<HTMLElement>) => {
    e.currentTarget.style.setProperty('--rx', '0deg');
    e.currentTarget.style.setProperty('--ry', '0deg');
  };
  const bringToFront = (i: number) => {
    const sec = ref.current;
    if (!sec) return;
    const top = sec.getBoundingClientRect().top + window.scrollY;
    const len = sec.offsetHeight - window.innerHeight;
    scrollToY(top + progressFor(i) * len);
  };

  return (
    <Chapter id="signals" ref={ref}>
      <div className="dash-scrim" aria-hidden="true" />
      <div className="aw">
        <header className="aw__head">
          <div>
            <p className="mono label" data-in="" data-decode="">
              Recognition
            </p>
            <h2 id="h-signals" className="h2 display aw__title" data-in="">
              Achievements
            </h2>
          </div>
          <ul className="aw__counters" aria-label="In numbers" data-in="">
            {counters.map((c, i) => (
              <li key={i} className="counter">
                <span className="counter__value display">
                  {typeof c.value === 'number' ? <span data-count={c.value}>0</span> : <span className="ph">{c.value}</span>}
                  {c.suffix}
                </span>
                <Copy className="counter__label mono" text={c.label} />
              </li>
            ))}
          </ul>
        </header>

        <div className="aw__stage">
          {achievements.map((a, i) => {
            const live = isRealUrl(a.url);
            const front = i === focus;
            const style = { '--a1': a.accent?.[0] ?? '#3EF2FF', '--a2': a.accent?.[1] ?? '#8b5cff' } as CSSProperties;
            const body = (
              <span className="aw-card__inner">
                <span className="aw-card__glare" aria-hidden="true" />
                <span className="aw-card__top mono">
                  <span className="aw-card__brand">{a.issuer}</span>
                  <span className="aw-card__kind">{KIND_LABEL[a.kind]}</span>
                </span>
                <Visual a={a} />
                <span className="aw-card__title">{a.title}</span>
                {a.tags && (
                  <span className="aw-card__tags">
                    {a.tags.map((t) => (
                      <span key={t} className="chip mono">
                        {t}
                      </span>
                    ))}
                  </span>
                )}
                <span className={`aw-card__cta mono${live ? '' : ' is-soon'}`}>
                  {live ? (a.cta ?? 'Open') : 'Profile link coming soon'}
                  <span aria-hidden="true">{live ? '↗' : '·'}</span>
                </span>
              </span>
            );
            const common = {
              ref: (el: HTMLElement | null) => (cards.current[i] = el),
              className: `dash-card aw-card${front ? ' is-active' : ''}`,
              style,
              onPointerMove: front ? onMove : undefined,
              onPointerLeave: onLeave,
            };
            return live && front ? (
              <a key={i} {...common} href={a.url} target="_blank" rel="noopener noreferrer" aria-label={`${a.title} — ${a.cta ?? 'open'} (opens in a new tab)`}>
                {body}
              </a>
            ) : (
              <button key={i} type="button" {...common} onClick={() => (front ? undefined : bringToFront(i))} aria-label={front ? a.title : `Show ${a.title}`}>
                {body}
              </button>
            );
          })}
        </div>

        <div className="aw__rail" aria-hidden="true">
          <span className="aw__rail-line" />
          <span className="aw__rail-fill" />
          <ol className="aw__rail-dots">
            {Array.from({ length: N }, (_, i) => (
              <li key={i} className={i <= focus ? 'is-on' : ''} />
            ))}
          </ol>
          <span className="aw__hint mono">Scroll to browse · click a card to bring it forward</span>
        </div>
      </div>
    </Chapter>
  );
}
