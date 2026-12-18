import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { selectMode, useExperience } from '../store/useExperience';
import { loadState } from '../core/loadState';
import { profile } from '../content/profile';

const STEPS = ['Loading type', 'Reading your GPU', 'Fetching the planet', 'Lighting the scene', 'Ready'];
const RING_R = 92;
const RING_C = 2 * Math.PI * RING_R;
const NAME = `${profile.firstName} ${profile.lastName}`.toUpperCase();

/**
 * CH 00 — BOOT. Real progress (fonts → GPU tier → WebGL chunk → textures → first frame),
 * displayed with a creep so the number never freezes between milestones.
 * A small planet forms in the centre, the name assembles letter by letter,
 * and on exit the planet swells into the real Earth behind it.
 */
export function Loader() {
  const mode = useExperience(selectMode);
  const introDone = useExperience((s) => s.introDone);
  const [showSkip, setShowSkip] = useState(false);
  const [gone, setGone] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  const arcRef = useRef<SVGCircleElement>(null);
  const satRef = useRef<SVGGElement>(null);
  const moonRef = useRef<SVGCircleElement>(null);
  const stepRef = useRef<HTMLSpanElement>(null);
  const charsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const leaving = useRef(false);

  useEffect(() => {
    const t = window.setTimeout(() => setShowSkip(true), 1200);
    return () => window.clearTimeout(t);
  }, []);

  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    loadState.revealing = true;
    const el = root.current;
    const finish = () => {
      useExperience.setState({ introDone: true });
      setGone(true);
    };
    if (!el || selectMode(useExperience.getState()) === 'fallback') {
      if (el) gsap.to(el, { autoAlpha: 0, duration: 0.4, onComplete: finish });
      else finish();
      return;
    }
    gsap
      .timeline({ onComplete: finish, defaults: { ease: 'power3.inOut' } })
      .to(el.querySelectorAll('.boot__meta, .boot__skip, .boot__ring'), { autoAlpha: 0, duration: 0.35, ease: 'power2.out' })
      .to(el.querySelectorAll('.boot__name span'), { autoAlpha: 0, y: -18, filter: 'blur(8px)', duration: 0.45, stagger: 0.015 }, 0)
      .to(el.querySelector('.boot__planet'), { scale: 7, filter: 'blur(14px)', duration: 1.0 }, 0.1)
      .to(el, { autoAlpha: 0, duration: 0.6, ease: 'power2.inOut' }, 0.45);
  };

  // Progress: catches up quickly to real milestones, then keeps creeping (never stalls).
  useEffect(() => {
    let raf = 0;
    let shown = 0;
    let last = performance.now();
    let lastStep = -1;
    let lastChars = -1;
    let doneAt = 0;
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      const s = useExperience.getState();
      const m = selectMode(s);
      let real = 0;
      let step = 0;
      if (s.fontsReady) (real += 15), (step = 1);
      if (m !== null) (real += 10), (step = 2);
      if (m === 'fallback') real = s.fontsReady ? 100 : real;
      else {
        if (loadState.chunk) (real += 15), (step = 2);
        real += loadState.assets * 50;
        if (loadState.assets >= 0.95) step = 3;
        if (s.sceneReady) (real += 10), (step = 4);
      }
      if (real >= 100) step = 4;
      if (shown < real) shown += (real - shown) * Math.min(1, dt * 5);
      else shown += (Math.min(99, real + 14) - shown) * Math.min(1, dt * 0.45);
      if (real >= 100 && shown > 99.4) shown = 100;
      const p = shown / 100;

      if (pctRef.current) pctRef.current.textContent = String(Math.floor(shown)).padStart(3, '0');
      if (arcRef.current) arcRef.current.style.strokeDashoffset = String(RING_C * (1 - p));
      if (satRef.current) satRef.current.style.transform = `rotate(${p * 360}deg)`;
      if (moonRef.current) {
        // Moon on the tilted dashed ellipse (always moving, independent of progress).
        const a = now / 900;
        const x = Math.cos(a) * 104;
        const y = Math.sin(a) * 34;
        const t = (-18 * Math.PI) / 180;
        moonRef.current.setAttribute('cx', (110 + x * Math.cos(t) - y * Math.sin(t)).toFixed(2));
        moonRef.current.setAttribute('cy', (110 + x * Math.sin(t) + y * Math.cos(t)).toFixed(2));
        moonRef.current.style.opacity = Math.sin(a) < 0 ? '0.35' : '1';
      }
      const lit = Math.floor(p * NAME.length + 0.0001);
      if (lit !== lastChars) {
        charsRef.current.forEach((c, i) => c?.classList.toggle('is-on', i < lit));
        lastChars = lit;
      }
      if (step !== lastStep && stepRef.current) {
        stepRef.current.textContent = STEPS[step];
        stepRef.current.classList.remove('is-in');
        void stepRef.current.offsetWidth;
        stepRef.current.classList.add('is-in');
        lastStep = step;
      }
      const ready = s.fontsReady && (m === 'fallback' || (m !== null && s.sceneReady));
      if (ready && shown >= 100) {
        doneAt ||= now;
        if (now - doneAt > 180) leave();
      }
      if (!leaving.current) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (gone || introDone) return null;

  return (
    <div ref={root} className="loader boot" role="status" aria-live="polite" aria-label="Loading">
      <div className="boot__stars" aria-hidden="true" />
      <div className="boot__stars boot__stars--far" aria-hidden="true" />

      <div className="boot__core" aria-hidden="true">
        <div className="boot__dial" />
        <div className="boot__planet" />
        <svg className="boot__ring" viewBox="0 0 220 220">
          <defs>
            <linearGradient id="boot-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#3EF2FF" />
              <stop offset="1" stopColor="#FFD27A" />
            </linearGradient>
          </defs>
          <circle cx="110" cy="110" r={RING_R} className="boot__track" />
          <circle ref={arcRef} cx="110" cy="110" r={RING_R} className="boot__arc" strokeDasharray={RING_C} strokeDashoffset={RING_C} />
          <g ref={satRef} className="boot__sat">
            <circle cx="110" cy={110 - RING_R} r="3.6" />
          </g>
          <ellipse cx="110" cy="110" rx="104" ry="34" className="boot__orbit" />
          <circle ref={moonRef} className="boot__moon" cx="214" cy="110" r="2.4" />
        </svg>
      </div>

      <p className="boot__name display" aria-label={NAME}>
        {Array.from(NAME).map((c, i) => (
          <span key={i} ref={(el) => (charsRef.current[i] = el)} aria-hidden="true">
            {c === ' ' ? ' ' : c}
          </span>
        ))}
      </p>

      <p className="boot__meta mono">
        <span ref={stepRef} className="boot__step">
          {STEPS[0]}
        </span>
        <span className="boot__pct">
          <span ref={pctRef}>000</span>%
        </span>
      </p>

      {showSkip && (
        <button type="button" className="boot__skip mono" onClick={leave}>
          Skip intro
        </button>
      )}
    </div>
  );
}
