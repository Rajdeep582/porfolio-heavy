import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { Chapter } from './Chapter';
import { profile } from '../../content/profile';
import { Copy, SplitChars } from '../ui/primitives';
import { useScrub } from '../../hooks/useScrub';
import { selectMode, useExperience } from '../../store/useExperience';

export function HeroSection() {
  const ref = useRef<HTMLElement>(null);
  const introDone = useExperience((s) => s.introDone);
  const mode = useExperience(selectMode);

  // One orchestrated reveal after the loader: line masks slide up, HUD decodes in.
  useEffect(() => {
    const el = ref.current;
    if (!el || !introDone || mode === 'fallback') return;
    const ctx = gsap.context(() => {
      gsap
        .timeline({ defaults: { ease: 'power3.out' }, onComplete: () => el.classList.add('hero--ready') })
        .from('.hero__line-inner', { yPercent: 110, duration: 0.9, stagger: 0.12 })
        .from('.hero__sub', { autoAlpha: 0, y: 14, duration: 0.7 }, '-=0.45')
        .from('.scroll-cue', { autoAlpha: 0, duration: 0.6 }, '-=0.3');
    }, el);
    return () => ctx.revert();
  }, [introDone, mode]);

  // Variable-weight morph: letters thicken toward the cursor (desktop only).
  useEffect(() => {
    const el = ref.current;
    if (!el || !introDone || mode === 'fallback' || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const chars = Array.from(el.querySelectorAll<HTMLElement>('.hero__title .char'));
    const px = { x: -9999, y: -9999 };
    let raf = 0;
    const tick = () => {
      raf = 0;
      if (window.scrollY > window.innerHeight * 0.6) return;
      for (const c of chars) {
        const r = c.getBoundingClientRect();
        const dx = px.x - (r.left + r.width / 2);
        const dy = px.y - (r.top + r.height / 2);
        const k = Math.exp(-(dx * dx + dy * dy) / (2 * 170 * 170));
        c.style.fontVariationSettings = `"wght" ${Math.round(560 + k * 140 - (1 - k) * 120)}`;
        c.style.color = k > 0.55 ? `color-mix(in srgb, #3EF2FF ${Math.round((k - 0.55) * 120)}%, #E8ECF5)` : '';
      }
    };
    const onMove = (e: PointerEvent) => {
      px.x = e.clientX;
      px.y = e.clientY;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
      chars.forEach((c) => {
        c.style.fontVariationSettings = '';
        c.style.color = '';
      });
    };
  }, [introDone, mode]);

  // Scroll: letters drift apart and blur while the camera dives toward Kolkata.
  useScrub(ref, (tl, el) => {
    const chars = el.querySelectorAll<HTMLElement>('.hero__title .char');
    tl.fromTo('.scroll-cue > *', { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.05 }, 0.005);
    tl.to('.hero__sub', { autoAlpha: 0, y: -16, duration: 0.14, ease: 'power1.in' }, 0.04);
    // Smoke: each letter lifts, swells and blurs out on its own drift; opacity is gone
    // well before the blur peaks, so no ghost of the name is left over the Earth.
    const rnd = (i: number, k: number) => {
      const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    tl.to(
      chars,
      {
        x: (i: number, t: HTMLElement) => `${parseFloat(t.dataset.off || '0') * 16 + (rnd(i, 1) - 0.5) * 6}vw`,
        y: (i: number) => `${-6 - rnd(i, 2) * 12}vh`,
        rotate: (i: number) => (rnd(i, 3) - 0.5) * 24,
        scale: (i: number) => 1.35 + rnd(i, 4) * 0.6,
        duration: 0.34,
        ease: 'sine.in',
        stagger: (i: number) => rnd(i, 5) * 0.08,
      },
      0.06,
    );
    tl.to(chars, { opacity: 0, duration: 0.2, ease: 'power1.in', stagger: (i: number) => rnd(i, 5) * 0.08 }, 0.06);
  });

  return (
    <Chapter id="orbit" ref={ref}>
      <div className="hero">
        <h1 id="h-orbit" className="hero__title display">
          <span className="hero__line">
            <span className="hero__line-inner">
              <SplitChars text={profile.firstName.toUpperCase()} />
            </span>
          </span>
          <span className="hero__line">
            <span className="hero__line-inner">
              <SplitChars text={profile.lastName.toUpperCase()} />
            </span>
          </span>
        </h1>
        <p className="hero__sub mono">
          <Copy text={profile.positioning} />
        </p>
      </div>


      <div className="scroll-cue mono" aria-hidden="true">
        <span className="scroll-cue__line" />
        <span>Scroll to descend</span>
      </div>
    </Chapter>
  );
}
