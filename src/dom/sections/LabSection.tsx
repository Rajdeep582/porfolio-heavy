import { useRef, type CSSProperties } from 'react';
import { Chapter } from './Chapter';
import { inProgress, KIND_COLOR, type WorkItem } from '../../content/lab';
import { labSpans, LAB_RANGE } from '../../config/timeline';
import { Copy } from '../ui/primitives';
import { useScrub } from '../../hooks/useScrub';
import { useLocalIndex } from '../../hooks/useChapter';
import { isPlaceholder } from '../../content/placeholder';

const pct = (v: number | string) => (typeof v === 'number' ? Math.max(0, Math.min(1, v)) : null);
const SEGS = 20;

/** Pipeline shown on each card; the current stage follows the status. */
function stagesFor(w: WorkItem): { names: string[]; now: number } {
  if (w.kind === 'Certification' || w.kind === 'Learning') return { names: ['Enrol', 'Study', 'Practice', 'Exam'], now: 1 };
  const order = ['Researching', 'Prototyping', 'Building', 'Testing'];
  return { names: ['Research', 'Prototype', 'Build', 'Test'], now: Math.max(0, order.indexOf(w.status)) };
}
const secondTone: Record<string, string> = { Project: '#3d7bff', Research: '#ff7ad9', Certification: '#ff6b3d', Learning: '#16c8a4' };

/**
 * CH 07 — In Progress as a live build log. One pinned page: each scroll step
 * slides the next work card onto the stack (older ones recede behind it), its
 * progress segments light up and the pipeline shows where it stands.
 */
export function LabSection() {
  const ref = useRef<HTMLElement>(null);
  const spans = labSpans(inProgress.length);
  const active = useLocalIndex('lab', (p) => spans.findIndex((s) => p >= s.a && p < s.b));
  const finished = useLocalIndex('lab', (p) => (p >= LAB_RANGE[1] ? 1 : 0)) === 1;

  useScrub(ref, (tl, el) => {
    const q = <T extends Element>(sel: string) => Array.from(el.querySelectorAll<T>(sel));
    tl.fromTo(q('.dash-scrim'), { opacity: 0 }, { opacity: 1, duration: 0.05 }, 0);
    tl.to(q('.dash-scrim'), { opacity: 0, duration: 0.06 }, 0.93);
    tl.fromTo(q('.wip__head [data-in]'), { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.03, stagger: 0.008, ease: 'power2.out' }, 0.004);
    const cards = q<HTMLElement>('.wip-card');
    spans.forEach((s, i) => {
      const w = s.b - s.a;
      const card = cards[i];
      if (!card) return;
      // Slides up onto the stack.
      tl.fromTo(card, { yPercent: 70, rotateX: -18, scale: 0.96 }, { yPercent: 0, rotateX: 0, scale: 1, duration: w * 0.32, ease: 'power3.out' }, s.a);
      tl.fromTo(card, { opacity: 0 }, { opacity: 1, duration: w * 0.08, ease: 'none' }, s.a);
      // Earlier cards recede one step each time a new one lands.
      for (let k = 0; k < i; k++) {
        const depth = i - k;
        tl.to(cards[k], { yPercent: -8 * depth, scale: 1 - 0.06 * depth, opacity: depth > 2 ? 0 : 0.42 - 0.2 * (depth - 1), duration: w * 0.32, ease: 'power3.out' }, s.a);
      }
      // Progress: segments light up and the number counts.
      const p = Number(card.dataset.progress);
      const segs = Array.from(card.querySelectorAll<HTMLElement>('.wip-progress__segs span'));
      const out = card.querySelector<HTMLElement>('.wip-progress__pct');
      if (!Number.isNaN(p) && card.dataset.progress !== '') {
        const o = { v: 0 };
        tl.to(
          o,
          {
            v: p,
            duration: w * 0.45,
            ease: 'power2.out',
            onUpdate: () => {
              const lit = o.v * SEGS;
              segs.forEach((sg, j) => sg.style.setProperty('--on', String(Math.max(0, Math.min(1, lit - j)))));
              if (out) out.textContent = `${Math.round(o.v * 100)}%`;
            },
          },
          s.a + w * 0.18,
        );
      }
      tl.fromTo(card.querySelectorAll('.wip-stages li'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: w * 0.2, stagger: w * 0.05 }, s.a + w * 0.22);
    });
    tl.to(q('.wip'), { opacity: 0, y: -30, duration: 1 - LAB_RANGE[1] - 0.01, ease: 'power2.in' }, LAB_RANGE[1] + 0.01);
  });

  return (
    <Chapter id="lab" ref={ref}>
      <div className="dash-scrim" aria-hidden="true" />
      <div className="wip">
        <header className="wip__head">
          <p className="mono label" data-in="" data-decode="">
            Currently building
          </p>
          <h2 id="h-lab" className="h2 display wip__title" data-in="">
            In progress
          </h2>
          <p className="wip__lede" data-in="">
            Projects, research and certifications on my desk right now, with where each one stands.
          </p>
          <ol className="wip__index" data-in="">
            {inProgress.map((w, i) => (
              <li
                key={i}
                className={`${i === active ? 'is-active' : ''}${active > i || finished ? ' is-past' : ''}`}
                style={{ '--c': KIND_COLOR[w.kind] } as CSSProperties}
              >
                <i aria-hidden="true" />
                <span className="wip__index-name">{isPlaceholder(w.name) ? `${w.kind} ${String(i + 1).padStart(2, '0')}` : w.name}</span>
                <span className="wip__index-kind mono">{w.kind}</span>
              </li>
            ))}
          </ol>
        </header>

        <div className="wip__stack" style={{ perspective: '1200px' }}>
          {inProgress.map((w, i) => {
            const p = pct(w.progress);
            const st = stagesFor(w);
            return (
              <article
                key={i}
                className={`dash-card wip-card${i === active ? ' is-active' : ''}`}
                style={{ '--a1': KIND_COLOR[w.kind], '--a2': secondTone[w.kind], zIndex: i + 1 } as CSSProperties}
                data-progress={p ?? ''}
              >
                <div className="wip-card__top mono">
                  <span className="wip-badge">{w.kind}</span>
                  <span className="wip-status">
                    <i aria-hidden="true" />
                    {w.status}
                  </span>
                  {w.started && (
                    <span className="wip-card__since">
                      since <Copy text={w.started} />
                    </span>
                  )}
                </div>
                <h3 className="wip-card__name">
                  <Copy text={w.name} />
                </h3>
                <Copy as="p" className="wip-card__note" text={w.summary} />
                <div className={`wip-progress${p === null ? ' wip-progress--unset' : ''}`}>
                  <div className="wip-progress__row mono">
                    <span>Progress</span>
                    <span className="wip-progress__pct">{p === null ? '—' : '0%'}</span>
                  </div>
                  <div
                    className="wip-progress__segs"
                    role="meter"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={p === null ? 0 : Math.round(p * 100)}
                    aria-label="Progress"
                  >
                    {Array.from({ length: SEGS }, (_, j) => (
                      <span key={j} style={{ '--i': j } as CSSProperties} />
                    ))}
                  </div>
                </div>
                <ol className="wip-stages mono" aria-label="Pipeline">
                  {st.names.map((n, j) => (
                    <li key={n} className={j < st.now ? 'is-done' : j === st.now ? 'is-now' : ''}>
                      {n}
                    </li>
                  ))}
                </ol>
                <ul className="chips" aria-label="Stack">
                  {w.stack.map((t, k) => (
                    <li key={k} className="chip mono">
                      <Copy text={t} />
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </div>
    </Chapter>
  );
}
