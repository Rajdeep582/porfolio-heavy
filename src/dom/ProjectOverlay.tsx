import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { projects, statusLabel } from '../content/projects';
import { selectMode, useExperience } from '../store/useExperience';
import { closeProject } from '../core/router';
import { lockScroll } from '../core/scroll';
import { fx } from '../core/fx';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { Copy, HudButton, HudLink, Icon } from './ui/primitives';
import { isRealUrl } from '../content/placeholder';

/**
 * Full-screen case study. Opening runs the portal-zoom (camera flies into the
 * portal surface via fx.portal), then the panel fades in. Close reverses it and
 * returns to the exact scroll position (scroll is only locked, never moved).
 */
export function ProjectOverlay() {
  const slug = useExperience((s) => s.overlaySlug);
  const phase = useExperience((s) => s.overlayPhase);
  const mode = useExperience(selectMode);
  const ref = useRef<HTMLDivElement>(null);
  const project = projects.find((p) => p.slug === slug);
  const visible = phase !== 'closed' && !!project;

  useFocusTrap(ref, phase === 'open', closeProject);

  useEffect(() => {
    if (phase === 'closed') return;
    lockScroll(true);
    return () => lockScroll(false);
  }, [phase === 'closed']); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = ref.current;
    const fast = mode === 'fallback';
    if (phase === 'opening') {
      const tl = gsap.timeline({ onComplete: () => useExperience.setState({ overlayPhase: 'open' }) });
      tl.to(fx, { portal: 1, duration: fast ? 0.01 : 0.95, ease: 'expo.inOut' });
      if (el) {
        el.scrollTop = 0;
        tl.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: fast ? 0.2 : 0.45, ease: 'power2.out' }, fast ? 0 : '-=0.3');
        tl.fromTo(el.querySelectorAll('.cs__reveal'), { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.05, ease: 'power3.out' }, '-=0.25');
      }
      return () => {
        tl.kill();
      };
    }
    if (phase === 'closing') {
      const tl = gsap.timeline({
        onComplete: () => useExperience.setState({ overlayPhase: 'closed', overlaySlug: null }),
      });
      if (el) tl.to(el, { autoAlpha: 0, duration: fast ? 0.15 : 0.3, ease: 'power2.in' });
      tl.to(fx, { portal: 0, duration: fast ? 0.01 : 0.85, ease: 'expo.inOut' });
      return () => {
        tl.kill();
      };
    }
  }, [phase, mode]);

  if (!visible || !project) return null;
  const p = project;
  const cs = p.caseStudy;

  return (
    <div ref={ref} className="cs" role="dialog" aria-modal="true" aria-labelledby="cs-title" data-lenis-prevent style={{ '--accent': p.accent ?? '#3EF2FF' } as React.CSSProperties}>
      <div className="cs__bar">
        <span className="mono cs__crumb">Built worlds / {p.title}</span>
        <HudButton label="Close" onClick={closeProject} icon={<Icon name="close" />} aria-label="Close case study (Esc)" />
      </div>
      <article className="cs__body">
        <header className="cs__head">
          <p className="cs__reveal mono cs__meta">
            <span className={`badge badge--${p.status}`}>{statusLabel[p.status]}</span>
            <Copy text={p.year} />
            <span>
              Role · <Copy text={p.role} />
            </span>
          </p>
          <h2 id="cs-title" className="cs__reveal cs__title display">
            {p.title}
          </h2>
          <Copy as="p" className="cs__reveal cs__tagline" text={p.tagline} />
          <div className="cs__reveal cs__actions">
            {isRealUrl(p.liveUrl) && <HudLink label="View live" variant="solid" href={p.liveUrl} target="_blank" rel="noopener noreferrer" icon={<Icon name="external" />} />}
          </div>
        </header>

        <figure className="cs__reveal cs__poster">
          {p.media.video ? (
            <video src={p.media.video} poster={p.media.poster} muted loop playsInline autoPlay preload="none" aria-label={`${p.title} preview`} />
          ) : (
            <img src={p.media.poster} alt={`${p.title} preview`} width={1600} height={1000} loading="lazy" decoding="async" />
          )}
        </figure>

        <div className="cs__grid">
          <section className="cs__reveal" aria-labelledby="cs-problem">
            <h3 id="cs-problem" className="mono label">Problem</h3>
            <Copy as="p" text={cs.problem} />
          </section>
          <section className="cs__reveal" aria-labelledby="cs-approach">
            <h3 id="cs-approach" className="mono label">Approach</h3>
            <Copy as="p" text={cs.approach} />
          </section>
          <section className="cs__reveal" aria-labelledby="cs-outcome">
            <h3 id="cs-outcome" className="mono label">Outcome</h3>
            <Copy as="p" text={cs.outcome} />
          </section>
          <section className="cs__reveal" aria-labelledby="cs-high">
            <h3 id="cs-high" className="mono label">Highlights</h3>
            <ul className="cs__list">
              {cs.highlights.map((h, i) => (
                <li key={i}>
                  <Copy text={h} />
                </li>
              ))}
            </ul>
          </section>
          {cs.architecture && (
            <section className="cs__reveal" aria-labelledby="cs-arch">
              <h3 id="cs-arch" className="mono label">Architecture</h3>
              <Copy as="p" text={cs.architecture} />
            </section>
          )}
          <section className="cs__reveal" aria-labelledby="cs-stack">
            <h3 id="cs-stack" className="mono label">Stack</h3>
            <ul className="chips">
              {p.stack.map((s, i) => (
                <li key={i} className="chip mono">
                  <Copy text={s} />
                </li>
              ))}
            </ul>
          </section>
        </div>

        {p.media.gallery.length > 0 && (
          <section className="cs__gallery" aria-label="Gallery">
            {p.media.gallery.map((src, i) => (
              <img key={src} className="cs__reveal" src={src} alt={`${p.title} screen ${i + 1}`} loading="lazy" decoding="async" width={1920} height={1200} />
            ))}
          </section>
        )}
      </article>
    </div>
  );
}
