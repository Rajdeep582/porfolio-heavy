import { lazy, Suspense, useEffect, useLayoutEffect } from 'react';
import { selectMode, useExperience } from './store/useExperience';
import { useReducedMotion } from './hooks/useReducedMotion';
import { useQualityTier } from './hooks/useQualityTier';
import { destroyScroll, initScroll, measureLayout, scroll, scrollToChapter, scrollToY } from './core/scroll';
import { initRouter, openProject, slugFromHash } from './core/router';
import { builtLayout } from './config/timeline';
import { visibleProjectsNow } from './hooks/useVisibleProjects';
import { Loader } from './dom/Loader';
import { Nav } from './dom/Nav';
import { Altimeter } from './dom/Altimeter';
import { Menu } from './dom/Menu';
import { Cursor } from './dom/Cursor';
import { ProjectOverlay } from './dom/ProjectOverlay';
import { Ambient, Grain, Toast } from './dom/Ambient';
import { Viewfinder, usePanelSpotlight } from './dom/HudExtras';
import { HeroSection } from './dom/sections/HeroSection';
import { AboutSection } from './dom/sections/AboutSection';
import { JourneySection } from './dom/sections/JourneySection';
import { WorkstationSection } from './dom/sections/WorkstationSection';
import { SkillsSection } from './dom/sections/SkillsSection';
import { ProjectsSection } from './dom/sections/ProjectsSection';
import { LabSection } from './dom/sections/LabSection';
import { AchievementsSection } from './dom/sections/AchievementsSection';
import { ContactSection } from './dom/sections/ContactSection';

const Experience = lazy(() => import('./webgl/Experience'));

function useFonts() {
  useEffect(() => {
    const families = ['600 1em "Space Grotesk"', '500 1em "JetBrains Mono"', '400 1em "Inter"'];
    const timeout = new Promise((r) => window.setTimeout(r, 2500));
    Promise.race([Promise.all(families.map((f) => document.fonts.load(f))), timeout])
      .catch(() => undefined)
      .then(() => useExperience.setState({ fontsReady: true }));
  }, []);
}

export default function App() {
  useReducedMotion();
  useQualityTier();
  useFonts();
  usePanelSpotlight();
  const mode = useExperience(selectMode);
  const introDone = useExperience((s) => s.introDone);
  const fallback = mode === 'fallback';

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('is-fallback', fallback);
    root.classList.toggle('is-webgl', !fallback && mode !== null);
    root.classList.toggle('dev', import.meta.env.DEV);
    if (mode) root.dataset.tier = mode;
    // Hero texture: preload only when the WebGL film will actually use it.
    if (mode && !fallback && !document.querySelector('link[data-earth]')) {
      const l = document.createElement('link');
      Object.assign(l, { rel: 'preload', as: 'image', href: '/textures/earth-data.webp', crossOrigin: 'anonymous' });
      l.dataset.earth = '1';
      document.head.appendChild(l);
    }
  }, [fallback, mode]);

  useLayoutEffect(() => {
    if (mode === null) return;
    initScroll(!fallback);
    return destroyScroll;
  }, [fallback, mode === null]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => initRouter(), []);

  // Deep link: /#/project/<slug> → fly to that portal, then open the case study.
  useEffect(() => {
    if (!introDone) return;
    const slug = slugFromHash();
    if (!slug) return;
    measureLayout();
    const list = visibleProjectsNow();
    const i = list.findIndex((p) => p.slug === slug);
    if (i >= 0) {
      const L = builtLayout(list.length);
      const s = L.seg(i);
      scrollToChapter('built', s.a + (s.b - s.a) * 0.55, true);
    }
    const t = window.setTimeout(() => openProject(slug, false), 350);
    return () => window.clearTimeout(t);
  }, [introDone]);

  // Keyboard focus on copy that is not on screen yet → scroll the film to where it is shown.
  useEffect(() => {
    if (fallback || mode === null) return;
    const onFocus = (e: FocusEvent) => {
      const t = e.target as HTMLElement | null;
      const ch = t?.closest<HTMLElement>('.chapter');
      if (!t || !ch || t.closest('.cs, .menu') || !t.matches(':focus-visible')) return;
      const id = ch.dataset.chapter as Parameters<typeof scrollToChapter>[0];
      const host = t.closest<HTMLElement>('[data-at]');
      const shown = useExperience.getState().chapter === id && (!host || parseFloat(getComputedStyle(host).opacity) > 0.5);
      if (shown) return;
      const at = host?.dataset.at;
      const target = at ? parseFloat(at) : 0.02;
      measureLayout();
      const e2 = scroll.layout.find((l) => l.id === id);
      if (!e2) return;
      const y = e2.top + target * e2.height;
      scrollToY(y, true);
    };
    document.addEventListener('focusin', onFocus);
    return () => document.removeEventListener('focusin', onFocus);
  }, [fallback, mode]);

  // Fallback mode: simple in-view fades.
  useEffect(() => {
    if (!fallback) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add('in-view')),
      { threshold: 0.08 },
    );
    document.querySelectorAll('.chapter').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [fallback]);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Loader />
      {mode !== null && !fallback && (
        <Suspense fallback={null}>
          <Experience />
        </Suspense>
      )}
      <div id="veil" className="veil" aria-hidden="true" />
      <Viewfinder />
      <Nav />
      <Altimeter />
      <Menu />
      <main id="main" tabIndex={-1}>
        <HeroSection />
        <AboutSection />
        <JourneySection />
        <WorkstationSection />
        <SkillsSection />
        <ProjectsSection />
        <LabSection />
        <AchievementsSection />
        <ContactSection />
      </main>
      <ProjectOverlay />
      <Toast />
      <Cursor />
      <Ambient />
      <Grain />
    </>
  );
}
