import React, { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { Chapter } from './Chapter';
import { skills } from '../../content/skills';
import { coreSpans, CORE_RANGE } from '../../config/timeline';
import { Copy } from '../ui/primitives';
import { useScrub } from '../../hooks/useScrub';
import { useLocalIndex } from '../../hooks/useChapter';
import { isPlaceholder } from '../../content/placeholder';
import { scrollToY } from '../../core/scroll';

const num = (v: number | string) => (typeof v === 'number' ? Math.max(0, Math.min(100, v)) : null);
const pad = (n: number) => String(n).padStart(2, '0');
/** Chips lean toward the pointer (cheap: CSS vars on the hovered chip only). */
const tilt = (e: React.PointerEvent<HTMLElement>) => {
  const chip = (e.target as HTMLElement).closest<HTMLElement>('.sx1-tool');
  e.currentTarget.querySelectorAll<HTMLElement>('.sx1-tool.is-hover').forEach((c) => c !== chip && c.classList.remove('is-hover'));
  if (!chip) return;
  const r = chip.getBoundingClientRect();
  chip.classList.add('is-hover');
  chip.style.setProperty('--tx', `${((e.clientX - r.left) / r.width - 0.5) * 8}px`);
  chip.style.setProperty('--ty', `${((e.clientY - r.top) / r.height - 0.5) * 6}px`);
  chip.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
};
const untilt = (e: React.PointerEvent<HTMLElement>) =>
  e.currentTarget.querySelectorAll<HTMLElement>('.sx1-tool.is-hover').forEach((c) => c.classList.remove('is-hover'));

/**
 * CH 05 — Skills as one full-screen card. Scrolling swaps its content domain by
 * domain: the old set leaves, the next one arrives, its tools fill in one after
 * another. The card's colours morph to each domain's accent.
 */
export function SkillsSection() {
  const ref = useRef<HTMLElement>(null);
  const spans = coreSpans(skills.length);
  const active = useLocalIndex('core', (p) => {
    const i = spans.findIndex((s) => p < s.b);
    return p < spans[0].a ? 0 : i < 0 ? skills.length - 1 : i;
  });
  const totalTools = skills.reduce((n, s) => n + s.items.length, 0);
  const toolNames = useMemo(() => skills.flatMap((s) => s.items.map((i) => i.name)).filter((n) => !isPlaceholder(n)), []);
  const cur = skills[Math.max(0, active)];

  // A light passes from tool to tool on the open domain, so the card feels alive even at rest.
  useEffect(() => {
    const root = ref.current;
    if (!root || active < 0) return;
    const chips = Array.from(root.querySelectorAll<HTMLElement>('.sx1-panel')[active]?.querySelectorAll<HTMLElement>('.sx1-tool') ?? []);
    if (!chips.length) return;
    let k = 0;
    const id = window.setInterval(() => {
      chips.forEach((c, j) => c.classList.toggle('is-lit', j === k % chips.length));
      k++;
    }, 1300);
    return () => {
      window.clearInterval(id);
      chips.forEach((c) => c.classList.remove('is-lit'));
    };
  }, [active]);

  useScrub(ref, (tl, el) => {
    const q = <T extends Element>(sel: string) => Array.from(el.querySelectorAll<T>(sel));
    tl.fromTo(q('.dash-scrim'), { opacity: 0 }, { opacity: 1, duration: 0.05 }, 0);
    tl.to(q('.dash-scrim'), { opacity: 0, duration: 0.06 }, 0.93);
    tl.fromTo(q('.sx1__head [data-in]'), { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.03, stagger: 0.008, ease: 'power2.out' }, 0.004);
    tl.fromTo(q('.sx1__card'), { opacity: 0, y: 60, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.05, ease: 'power3.out' }, 0.02);
    tl.fromTo(q('.sx1__ticker'), { opacity: 0 }, { opacity: 1, duration: 0.03 }, 0.04);

    const totals = { domains: 0, tools: 0 };
    const domEl = el.querySelector<HTMLElement>('[data-total="domains"]');
    const toolEl = el.querySelector<HTMLElement>('[data-total="tools"]');
    const draw = () => {
      if (domEl) domEl.textContent = pad(Math.round(totals.domains));
      if (toolEl) toolEl.textContent = pad(Math.round(totals.tools));
    };
    let toolsSoFar = 0;
    const panels = q<HTMLElement>('.sx1-panel');
    spans.forEach((s, i) => {
      const w = s.b - s.a;
      const panel = panels[i];
      if (!panel) return;
      const last = i === spans.length - 1;
      // Arrive.
      // Strictly sequential swap: the previous domain is fully gone before this one arrives (no overlap).
      const inAt = i === 0 ? 0.03 : s.a + w * 0.01;
      tl.fromTo(panel.querySelectorAll('[data-a]'), { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: w * 0.16, stagger: w * 0.025, ease: 'power3.out' }, inAt);
      // Tools fill one after another.
      const tiles = Array.from(panel.querySelectorAll<HTMLElement>('.sx1-tool'));
      tiles.forEach((tile, j) => {
        const t0 = (i === 0 ? 0.04 : s.a) + w * (0.06 + (0.42 * j) / Math.max(1, tiles.length));
        tl.fromTo(tile, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: w * 0.14, ease: 'power3.out' }, t0);
        const rule = tile.querySelector('.sx1-tool__rule');
        if (rule) tl.fromTo(rule, { scaleX: 0 }, { scaleX: 1, duration: w * 0.2, ease: 'power2.out' }, t0 + w * 0.02);
      });
      // Meter = share of this domain's tools listed (transform only: composited, no repaint).
      const fill = panel.querySelector<HTMLElement>('.sx1-meter__fill');
      if (fill) tl.fromTo(fill, { scaleX: 0 }, { scaleX: 1, duration: w * 0.55, ease: 'none' }, s.a + w * 0.1);
      toolsSoFar += tiles.length;
      tl.to(totals, { domains: i + 1, tools: toolsSoFar, duration: w * 0.55, ease: 'none', onUpdate: draw }, s.a + w * 0.1);
      // Leave (the next domain takes the card).
      if (!last) tl.to(panel.querySelectorAll('[data-a], .sx1-tool'), { opacity: 0, y: -24, duration: w * 0.08, stagger: w * 0.004, ease: 'power2.in' }, s.b - w * 0.13);
    });
    tl.to(q('.sx1'), { opacity: 0, y: -40, scale: 0.98, duration: 1 - CORE_RANGE[1] - 0.01, ease: 'power2.in' }, CORE_RANGE[1] + 0.01);
  });

  const jump = (i: number) => {
    const sec = ref.current;
    if (!sec) return;
    const s = spans[i];
    const top = sec.getBoundingClientRect().top + window.scrollY;
    scrollToY(top + (s.a + (s.b - s.a) * 0.6) * (sec.offsetHeight - window.innerHeight));
  };

  return (
    <Chapter id="core" ref={ref}>
      <div className="dash-scrim" aria-hidden="true" />
      <div className="sx1" style={{ '--a1': cur.accent[0], '--a2': cur.accent[1] } as CSSProperties}>
        <header className="sx1__head">
          <div>
            <p className="mono label" data-in="" data-decode="">
              Technical skills
            </p>
            <h2 id="h-core" className="h2 display sx1__title" data-in="">
              Skills
            </h2>
          </div>
          <dl className="sx1__stats" data-in="">
            <div>
              <dt className="mono">Domains</dt>
              <dd className="display">
                <span data-total="domains">00</span>
                <small>/{pad(skills.length)}</small>
              </dd>
            </div>
            <div>
              <dt className="mono">Tools</dt>
              <dd className="display">
                <span data-total="tools">00</span>
                <small>/{pad(totalTools)}</small>
              </dd>
            </div>
          </dl>
        </header>

        <section className="dash-card is-active sx1__card" aria-live="polite">
          <span className="sx1__glow" aria-hidden="true" />
          <span className="sx1__corners" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <div className="sx1__deck">
            {skills.map((s, i) => {
              const rated = s.items.map((it) => num(it.level)).filter((x): x is number => x !== null);
              const avg = rated.length ? Math.round(rated.reduce((a, b) => a + b, 0) / rated.length) : null;
              return (
                <article key={s.id} className={`sx1-panel${i === active ? ' is-active' : ''}`} aria-hidden={i !== active}>
                  <div className="sx1-panel__side">
                    <p className="sx1-panel__idx mono" data-a="">
                      <span className="sx1-code">{s.code}</span>
                      Domain {pad(i + 1)} / {pad(skills.length)}
                    </p>
                    <h3 className="sx1-panel__name display" data-a="">
                      {s.name}
                    </h3>
                    <div className="sx1-panel__meta" data-a="">
                      <span className="sx1-panel__big display">{pad(s.items.length)}</span>
                      <span className="sx1-panel__small mono">
                        {s.items.length === 1 ? 'Tool' : 'Tools'}
                        {avg !== null && <em>{avg}% avg.</em>}
                      </span>
                    </div>
                    <span className="sx1-meter" data-a="" aria-hidden="true">
                      <i className="sx1-meter__fill" />
                    </span>
                  </div>
                  <ol className={`sx1-tools${s.items.length > 4 ? ' sx1-tools--two' : ''}`} onPointerMove={tilt} onPointerLeave={untilt}>
                    {s.items.map((it, k) => {
                      const lv = num(it.level);
                      return (
                        <li key={k} className="sx1-tool" data-level={lv ?? ''} style={{ '--k': k } as CSSProperties}>
                          <span className="sx1-tool__idx mono" aria-hidden="true">
                            {pad(k + 1)}
                          </span>
                          <span className="sx1-tool__name">
                            <Copy text={it.name} />
                          </span>
                          {lv !== null ? <span className="sx1-tool__pct mono">{lv}%</span> : <span className="sx1-tool__mark" aria-hidden="true" />}
                          <span className="sx1-tool__rule" aria-hidden="true" />
                        </li>
                      );
                    })}
                  </ol>
                </article>
              );
            })}
          </div>
          <nav className="sx1__dots" aria-label="Skill domains">
            {skills.map((s, i) => (
              <button
                key={s.id}
                type="button"
                className={`sx1__dot mono${i === active ? ' is-active' : ''}${i < active ? ' is-past' : ''}`}
                onClick={() => jump(i)}
                aria-current={i === active ? 'step' : undefined}
              >
                <i />
                <span>{s.code}</span>
              </button>
            ))}
          </nav>
        </section>

        <div className="sx1__ticker" aria-hidden="true">
          <div className="sx1__ticker-track">
            {[0, 1].map((k) => (
              <span key={k}>
                {toolNames.map((n, i) => (
                  <span key={i} className="sx1__tick mono">
                    {n}
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Chapter>
  );
}
