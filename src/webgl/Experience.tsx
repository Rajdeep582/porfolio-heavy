import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type LazyExoticComponent } from 'react';
import { advance, Canvas, events as createPointerEvents, useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { isScrolling, scroll } from '../core/scroll';
import { PerformanceMonitor, useProgress } from '@react-three/drei';
import { FONT_DISPLAY, FONT_MEDIUM, FONT_MONO } from './parts/Label3D';
import { Fog, HalfFloatType, Texture, Vector3, WebGLRenderTarget, type Camera, type Group, type Material, type Mesh, type Object3D, type Scene, type ShaderMaterial, type WebGLRenderer } from 'three';
import { ChapterCtx, envRegistry } from './chapterContext';
import { CHAPTERS, chapterIndex, type ChapterId } from '../config/chapters';
import { useExperience } from '../store/useExperience';
import { loadState } from '../core/loadState';
import { PostFX } from './effects/PostFX';
import { TransitionDriver } from './transitions/TransitionDriver';
import type { ChapterProps } from './useChapterFrame';

const LOADERS: Record<ChapterId, () => Promise<{ default: ComponentType<ChapterProps> }>> = {
  orbit: () => import('./chapters/Orbit'),
  descent: () => import('./chapters/Atmosphere'),
  origin: () => import('./chapters/City'),
  room: () => import('./chapters/Room'),
  core: () => import('./chapters/Machine'),
  built: () => import('./chapters/Realm'),
  lab: () => import('./chapters/Lab'),
  signals: () => import('./chapters/Hall'),
  transmit: () => import('./chapters/Return'),
};

const CHAPTER_COMPONENTS = Object.fromEntries(
  (Object.keys(LOADERS) as ChapterId[]).map((id) => [id, lazy(LOADERS[id])]),
) as Record<ChapterId, LazyExoticComponent<ComponentType<ChapterProps>>>;

/** After the hero is up, prefetch every chapter chunk + 3D fonts so menu/altimeter jumps never show an empty frame. */
function usePrefetch(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    const idle = (cb: () => void) => (typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(cb, { timeout: 3000 }) : setTimeout(cb, 1200));
    idle(() => {
      Object.values(LOADERS).forEach((load) => load().catch(() => undefined));
      [FONT_DISPLAY, FONT_MEDIUM, FONT_MONO].forEach((font) => fetch(font).catch(() => undefined));
    });
  }, [ready]);
}

/** Signals the loader once the active chapter has rendered a couple of frames. */
function ReadySignal() {
  const frames = useRef(0);
  useFrame(() => {
    if (frames.current > 2) return;
    frames.current++;
    if (frames.current === 2) {
      loadState.assets = 1;
      useExperience.setState({ sceneReady: true });
    }
  });
  return null;
}

/** Calls `onMounted` once everything inside the surrounding Suspense boundary has resolved. */
function Mounted({ onMounted }: { onMounted: () => void }) {
  useEffect(() => {
    onMounted();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function ChapterSlot({ id, active, onMounted }: { id: ChapterId; active: boolean; onMounted: (id: ChapterId, g: Group) => void }) {
  const activeRef = useRef(active);
  activeRef.current = active;
  const ctx = useMemo(() => ({ id, active: activeRef }), [id]);
  const group = useRef<Group>(null);
  const C = CHAPTER_COMPONENTS[id];
  return (
    <ChapterCtx.Provider value={ctx}>
      <group ref={group} name={`chapter-${id}`}>
        <Suspense fallback={null}>
          <C active={active} />
          <Mounted onMounted={() => group.current && onMounted(id, group.current)} />
          {active && <ReadySignal />}
        </Suspense>
      </group>
    </ChapterCtx.Provider>
  );
}

const idle = (cb: () => void, timeout = 1500) =>
  typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(cb, { timeout }) : window.setTimeout(cb, 200);

/**
 * Run heavy main-thread work (mounting a chapter, building its geometry, uploading it) only
 * while the page is NOT moving, so scrolling never stutters. `urgent()` lets it through anyway
 * when the user is about to need it (close to a chapter edge); it never waits longer than `maxWait`.
 */
function whenCalm(cb: () => void, urgent: () => boolean = () => false, maxWait = 9000) {
  const t0 = performance.now();
  let cancelled = false;
  const attempt = () => {
    if (cancelled) return;
    if (!isScrolling(450) || urgent() || performance.now() - t0 > maxWait) idle(() => !cancelled && cb(), 400);
    else window.setTimeout(attempt, 180);
  };
  attempt();
  return () => void (cancelled = true);
}
/** Near either edge of the active chapter: neighbours must be ready now. */
const nearEdge = () => scroll.local > 0.72 || scroll.local < 0.12;

/**
 * Chapter lifecycle:
 * - active ±1 always mounted;
 * - high/medium: chapters stay mounted once visited, and after the hero is up every
 *   remaining chapter is mounted + shader-compiled + texture-uploaded in idle time,
 *   one by one, so later jumps never stall on compilation;
 * - low: active ±1 only (memory-friendly for phones).
 * Hidden chapters are invisible and their frame loops are gated (useActiveFrame).
 */
function ChapterSwitch() {
  const chapter = useExperience((s) => s.chapter);
  const sceneReady = useExperience((s) => s.sceneReady);
  const tier = useExperience((s) => s.tier) ?? 'medium';
  const active = chapterIndex(chapter);
  const { gl, camera, scene } = useThree();
  // Boot: only the visible chapter mounts (fewer shader compiles while the loader is up);
  // neighbours and the background warm-up start once the intro has handed off.
  const introDone = useExperience((s) => s.introDone);
  const [kept, setKept] = useState<number[]>(() => [active]);
  const warmed = useRef(new Set<ChapterId>());
  const keepAlive = tier !== 'low';

  useEffect(() => {
    const apply = (want: number[]) =>
      setKept((prev) => {
        const next = new Set(keepAlive ? prev : prev.filter((i) => Math.abs(i - active) <= 1));
        want.forEach((i) => i >= 0 && i < CHAPTERS.length && next.add(i));
        const arr = Array.from(next).sort((a, b) => a - b);
        return arr.length === prev.length && arr.every((v, k) => v === prev[k]) ? prev : arr;
      });
    // The visible chapter mounts immediately; neighbours wait for a calm moment (or the chapter edge).
    apply([active]);
    if (!introDone) return;
    return whenCalm(() => apply([active - 1, active, active + 1]), nearEdge, 4000);
  }, [active, keepAlive, introDone]);

  // Background warm-up: mount the next not-yet-mounted chapter whenever the previous one is ready.
  const queueNext = useCallback(() => {
    if (!keepAlive) return;
    whenCalm(() => {
      setKept((prev) => {
        const missing = CHAPTERS.findIndex((_, i) => !prev.includes(i));
        if (missing < 0) return prev;
        return [...prev, missing].sort((a, b) => a - b);
      });
    });
  }, [keepAlive]);

  const onMounted = useCallback(
    (id: ChapterId, g: Group) => {
      if (warmed.current.has(id)) return;
      warmed.current.add(id);
      // Boot: compile the first chapter in parallel before its first frame, so the loader never freezes on a sync compile.
      if (!useExperience.getState().introDone && id === CHAPTERS[chapterIndex(useExperience.getState().chapter)]?.id) {
        loadState.compiling = true;
        const release = () => (loadState.compiling = false);
        const t = window.setTimeout(release, 4000);
        gl.compileAsync(scene, camera)
          .catch(() => undefined)
          .finally(() => {
            window.clearTimeout(t);
            release();
          });
        return;
      }
      whenCalm(
        () =>
          void precompile(gl, camera, g, id).finally(() => {
            const st = useExperience.getState();
            if (st.sceneReady && st.introDone) queueNext();
          }),
        nearEdge,
      );
    },
    [gl, camera, scene, queueNext],
  );

  useEffect(() => {
    if (sceneReady && introDone) {
      const t = window.setTimeout(queueNext, 1500);
      return () => window.clearTimeout(t);
    }
  }, [sceneReady, introDone, queueNext]);

  return (
    <>
      {kept.map((i) => (
        <ChapterSlot key={CHAPTERS[i].id} id={CHAPTERS[i].id} active={i === active} onMounted={onMounted} />
      ))}
    </>
  );
}

let warmTarget: WebGLRenderTarget | null = null;
/** Run `fn` with every hidden object of the chapter visible and its fog applied, then restore. */
function withShown(g: Group, id: ChapterId, fn: () => void) {
  const hidden: Object3D[] = [];
  g.traverse((o) => {
    if (!o.visible) {
      hidden.push(o);
      o.visible = true;
    }
  });
  const env = envRegistry.get(id);
  const holder = g as Group & { fog?: Fog | null };
  holder.fog = env?.fog ? new Fog(env.fog[0], env.fog[1], env.fog[2]) : null;
  try {
    fn();
  } finally {
    holder.fog = null;
    hidden.forEach((o) => (o.visible = false));
  }
}
/**
 * Warm a hidden chapter without showing it: compile its shaders in parallel (KHR_parallel_shader_compile,
 * no main-thread stall), upload textures, then draw it once into a 4×4 target so every vertex/instance
 * buffer is already on the GPU. The first visible frame of the chapter then costs nothing extra.
 */
async function precompile(gl: WebGLRenderer, camera: Camera, g: Group, id: ChapterId) {
  try {
    let pending: Promise<unknown> = Promise.resolve();
    withShown(g, id, () => {
      pending = gl.compileAsync(g as unknown as Scene, camera);
      g.traverse((o) => {
        const m = (o as Mesh).material as Material | Material[] | undefined;
        (Array.isArray(m) ? m : m ? [m] : []).forEach((mat) => {
          Object.values(mat as unknown as Record<string, unknown>).forEach((v) => v instanceof Texture && gl.initTexture(v));
          const u = (mat as ShaderMaterial).uniforms;
          if (u) Object.values(u).forEach((x) => x?.value instanceof Texture && gl.initTexture(x.value));
        });
      });
    });
    await pending;
    await new Promise<void>((r) => whenCalm(r, () => false, 6000));
    // Draw through the real scene (same fog/lights → same shader variants), with only this chapter shown.
    const scene = g.parent as Scene | null;
    if (!scene || !(scene as Scene).isScene) return;
    warmTarget ??= new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: true });
    const prev = gl.getRenderTarget();
    const auto = gl.autoClear;
    const others = scene.children.filter((c) => c !== g && c.name.startsWith('chapter-') && c.visible);
    const fog = scene.fog;
    const bg = scene.background;
    others.forEach((c) => (c.visible = false));
    const env = envRegistry.get(id);
    scene.fog = env?.fog ? new Fog(env.fog[0], env.fog[1], env.fog[2]) : null;
    scene.background = null;
    try {
      withShown(g, id, () => {
        (g as Group & { fog?: Fog | null }).fog = null;
        gl.setRenderTarget(warmTarget);
        gl.autoClear = true;
        gl.render(scene, camera);
      });
    } finally {
      others.forEach((c) => (c.visible = true));
      scene.fog = fog;
      scene.background = bg;
      gl.setRenderTarget(prev);
      gl.autoClear = auto;
    }
  } catch {
    /* warm-up is best-effort */
  }
}

function ProgressReporter() {
  const { loaded, total } = useProgress();
  useEffect(() => {
    if (total > 0) loadState.assets = Math.max(loadState.assets, Math.min(0.95, loaded / total));
  }, [loaded, total]);
  return null;
}

function DevCameraLogger() {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.shiftKey && e.key.toLowerCase() === 'c')) return;
      const dir = new Vector3();
      camera.getWorldDirection(dir);
      const f = (v: Vector3) => v.toArray().map((n) => +n.toFixed(3));
      // eslint-disable-next-line no-console
      console.info('[camera]', { pos: f(camera.position), tgt: f(camera.position.clone().add(dir.multiplyScalar(5))) });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [camera]);
  return null;
}

/** Hidden (kept-alive) chapters must never receive hover/click: three.js raycasting ignores `visible`. */
function visibleChain(o: Object3D | null): boolean {
  for (let n: Object3D | null = o; n; n = n.parent) if (!n.visible) return false;
  return true;
}
const visibleOnlyEvents: typeof createPointerEvents = (store) => {
  const base = createPointerEvents(store);
  return { ...base, filter: (items) => items.filter((h) => visibleChain(h.object)) };
};

/**
 * Runtime downgrade is never applied mid-shot: it waits for the next chapter cut
 * (hidden under the veil) and is ignored while chapters are still warming up.
 */
function DowngradeGate() {
  const pending = useRef(false);
  const lastChapter = useRef(useExperience.getState().chapter);
  const startedAt = useRef(performance.now());
  const onDecline = useCallback(() => {
    if (performance.now() - startedAt.current < 15000) return; // warm-up compile hitches are not real load
    pending.current = true;
  }, []);
  useFrame(() => {
    const ch = useExperience.getState().chapter;
    if (ch !== lastChapter.current) {
      lastChapter.current = ch;
      if (pending.current) {
        pending.current = false;
        useExperience.getState().downgradeTier();
      }
    }
  });
  return <PerformanceMonitor ms={600} iterations={8} threshold={0.8} bounds={(r) => (r > 90 ? [44, r] : [40, 58])} flipflops={2} onDecline={onDecline} />;
}

/** Bench switches (?nofx): measure scene cost without post-processing. */
const NO_FX = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('nofx');

export default function Experience() {
  const tier = useExperience((s) => s.tier) ?? 'medium';
  const overlayPhase = useExperience((s) => s.overlayPhase);
  const sceneReady = useExperience((s) => s.sceneReady);
  usePrefetch(sceneReady);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    loadState.chunk = true;
    const onVis = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const paused = hidden || overlayPhase === 'open';

  // One clock for everything: render WebGL from the GSAP ticker right after Lenis has
  // moved the page, so DOM and 3D are always on the same scroll position (no 1-frame lag).
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  useEffect(() => {
    // advance() takes SECONDS. Own clock, delta clamped so tab-switch / long frames never jump.
    let t = 0;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      if (pausedRef.current) return;
      if (loadState.compiling) return;
      // Behind the loader: once the first frames are done, stop rendering until the reveal starts
      // (frees the main thread so the loader animates smoothly to 100%).
      const st = useExperience.getState();
      if (st.sceneReady && !st.introDone && !loadState.revealing) return;
      // Achievements has no 3D: its opaque backdrop covers the canvas mid-chapter, so skip rendering there.
      const L = scroll.layout[scroll.index];
      if (L?.id === 'signals' && scroll.local > 0.08 && scroll.local < 0.9) return;
      t += dt;
      advance(t);
    };
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);
  const dpr: number | [number, number] = tier === 'high' ? [1, 1.5] : 1;

  return (
    <div className="webgl" aria-hidden="true">
      <Canvas
        flat
        dpr={dpr}
        frameloop="never"
        gl={{ antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }}
        camera={{ fov: 40, near: 0.01, far: 2000, position: [0, 0.25, 4.6] }}
        eventSource={document.getElementById('root') ?? undefined}
        eventPrefix="client"
        events={visibleOnlyEvents}
      >
        <ProgressReporter />
        <ChapterSwitch />
        <TransitionDriver />
        {!NO_FX && <PostFX tier={tier} />}
        {import.meta.env.DEV && <DevCameraLogger />}
      </Canvas>
    </div>
  );
}
