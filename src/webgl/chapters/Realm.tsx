import { useActiveFrame } from '../chapterContext';
import { Suspense, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ChapterCtx } from '../chapterContext';
import { type ThreeEvent } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { applyCamera, createSample, smoothstep, easeInOutExpo } from '../camera/path';
import { useChapterEnv, useChapterFrame, type ChapterProps } from '../useChapterFrame';
import { Label3D, type TextMesh } from '../parts/Label3D';
import { useTierValue } from '../useTier';
import { NOISE } from '../shaders/noise';
import { builtLayout, PROJECT_PHASE } from '../../config/timeline';
import { useVisibleProjects } from '../../hooks/useVisibleProjects';
import { useExperience } from '../../store/useExperience';
import { openProject } from '../../core/router';
import { fx } from '../../core/fx';
import type { Project } from '../../content/projects';

const GAP = 56;
export const portalPos = (i: number) => new Vector3(i % 2 ? 8 : -8, 0, -60 - i * GAP);
const SCREEN_Y = 4.6;
const SCREEN_R = 10;

/* ---------- Environment ---------- */

function Sky() {
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        uniforms: {},
        vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `varying vec3 vD; void main(){
          float h = vD.y;
          vec3 top = vec3(0.012,0.018,0.04);
          vec3 mid = vec3(0.05,0.07,0.14);
          vec3 hor = vec3(0.85,0.45,0.2);
          vec3 c = mix(mid, top, smoothstep(0.0, 0.5, h));
          c += hor * exp(-abs(h) * 22.0) * 0.55 + vec3(0.24,0.9,1.0) * exp(-abs(h - 0.02) * 60.0) * 0.12;
          c = mix(c, vec3(0.01,0.012,0.02), smoothstep(0.0, -0.3, h));
          gl_FragColor = vec4(c, 1.0); }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[900, 32, 16]} />
    </mesh>
  );
}

function GridFloor() {
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: { uTime: { value: 0 } },
        vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
        fragmentShader: `uniform float uTime; varying vec3 vW;
          float line(vec2 p, float s, float w){ vec2 g = abs(fract(p / s - 0.5) - 0.5) / fwidth(p / s); return 1.0 - min(min(g.x, g.y) / w, 1.0); }
          void main(){
            float d = length(vW.xz - cameraPosition.xz);
            float fade = exp(-d * 0.012);
            float l = line(vW.xz, 4.0, 1.0) * 0.5 + line(vW.xz, 32.0, 1.4);
            float pulse = smoothstep(0.96, 1.0, fract(-vW.z * 0.01 + uTime * 0.15));
            vec3 c = vec3(0.24,0.95,1.0) * l * (0.35 + pulse * 1.5) * fade;
            gl_FragColor = vec4(c, l * fade); }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useActiveFrame((_, dt) => (mat.uniforms.uTime.value += dt));
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[1800, 1800]} />
        <meshBasicMaterial color="#04060d" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={mat}>
        <planeGeometry args={[1800, 1800]} />
      </mesh>
    </>
  );
}

function Dust({ count, extentZ }: { count: number; extentZ: number }) {
  const { geo, mat } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) pos.set([(Math.random() - 0.5) * 160, Math.random() * 40, 60 - Math.random() * extentZ], i * 3);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
      uniforms: { uTime: { value: 0 }, uPx: { value: Math.min(2, window.devicePixelRatio) } },
      vertexShader: `uniform float uTime; uniform float uPx; varying float vA; void main(){ vec3 p = position; p.y += sin(uTime * 0.3 + p.x) * 0.6; vec4 mv = modelViewMatrix * vec4(p,1.0); gl_Position = projectionMatrix * mv; vA = exp(-(-mv.z) * 0.012); gl_PointSize = 40.0 / -mv.z * uPx; }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.6,0.9,1.0) * smoothstep(0.5,0.0,d) * vA, 1.0); }`,
    });
    return { geo, mat };
  }, [count, extentZ]);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  useActiveFrame((_, dt) => (mat.uniforms.uTime.value += dt));
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

/* ---------- Portal ---------- */

const holoFrag = /* glsl */ `
uniform sampler2D uMap; uniform float uTime; uniform vec3 uAccent; uniform float uDissolve; uniform float uFocus;
varying vec2 vUv;
${NOISE}
void main(){
  vec2 uv = vec2(1.0 - vUv.x, vUv.y);
  float n = snoise(vec3(uv * 6.0, 1.3)) * 0.5 + 0.5;
  if (n < uDissolve) discard;
  float rim = smoothstep(uDissolve + 0.06, uDissolve, n) * step(0.001, uDissolve);
  float split = 0.0025 + 0.004 * (1.0 - uFocus);
  vec3 c;
  c.r = texture2D(uMap, uv + vec2(split, 0.0)).r;
  c.g = texture2D(uMap, uv).g;
  c.b = texture2D(uMap, uv - vec2(split, 0.0)).b;
  float scan = 0.85 + 0.15 * sin(uv.y * 600.0 - uTime * 6.0);
  float flick = 0.96 + 0.04 * sin(uTime * 23.0);
  float edge = 1.0 - smoothstep(0.0, 0.06, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
  vec3 col = c * scan * flick * (0.7 + 0.5 * uFocus) + uAccent * edge * 1.6 + uAccent * rim * 4.0;
  gl_FragColor = vec4(col, 0.94);
}`;

function PortalScreen({ project, dissolve, focus }: { project: Project; dissolve: { current: number }; focus: { current: number } }) {
  const { active } = useContext(ChapterCtx);
  const tex = useTexture(project.media.poster);
  useEffect(() => {
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
  }, [tex]);
  const geo = useMemo(() => new CylinderGeometry(SCREEN_R, SCREEN_R, 7.6, 40, 1, true, Math.PI - 0.62, 1.24), []);
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        side: DoubleSide,
        toneMapped: false,
        uniforms: { uMap: { value: tex }, uTime: { value: 0 }, uAccent: { value: new Color(project.accent ?? '#3EF2FF') }, uDissolve: { value: 0 }, uFocus: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: holoFrag,
      }),
    [tex, project.accent],
  );
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  useActiveFrame((_, dt) => {
    mat.uniforms.uTime.value += dt;
    mat.uniforms.uDissolve.value = dissolve.current;
    mat.uniforms.uFocus.value = focus.current;
  });
  const over = (e: ThreeEvent<PointerEvent>) => {
    if (!active.current) return;
    e.stopPropagation();
    useExperience.setState({ cursor: 'view' });
  };
  const out = () => useExperience.setState({ cursor: '' });
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (!active.current || fx.portal > 0) return;
    e.stopPropagation();
    useExperience.setState({ cursor: '' });
    openProject(project.slug);
  };
  return <mesh geometry={geo} material={mat} position={[0, SCREEN_Y, SCREEN_R]} onPointerOver={over} onPointerOut={out} onClick={click} />;
}

function PortalStream({ from, to, t, count }: { from: Vector3; to: Vector3; t: { current: number }; count: number }) {
  const { geo, mat } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos.set([(Math.random() - 0.5) * 9, SCREEN_Y + (Math.random() - 0.5) * 7.4, 0], i * 3);
      seed[i] = Math.random();
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new BufferAttribute(seed, 1));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
      uniforms: { uT: { value: 0 }, uTo: { value: new Vector3() }, uPx: { value: Math.min(2, window.devicePixelRatio) } },
      vertexShader: `attribute float aSeed; uniform float uT; uniform vec3 uTo; uniform float uPx; varying float vA;
        void main(){ float t = clamp(uT * 1.6 - aSeed * 0.6, 0.0, 1.0); float e = t * t * (3.0 - 2.0 * t);
          vec3 target = uTo + vec3(sin(aSeed * 40.0) * 2.0, 0.4 + aSeed * 1.5, cos(aSeed * 30.0) * 2.0);
          vec3 p = mix(position, target, e); p.y += sin(e * 3.1416) * (6.0 + aSeed * 8.0);
          p.x += sin(e * 9.0 + aSeed * 20.0) * (1.0 - e) * 1.5;
          vA = (1.0 - abs(t * 2.0 - 1.0)) * step(0.001, t) ;
          vec4 mv = modelViewMatrix * vec4(p,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = 30.0 / -mv.z * uPx; }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.3,0.95,1.0) * smoothstep(0.5,0.0,d) * vA * 2.2, 1.0); }`,
    });
    return { geo, mat };
  }, [count]);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  useActiveFrame(() => {
    mat.uniforms.uT.value = t.current;
    mat.uniforms.uTo.value.copy(to).sub(from);
  });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

function Portal({ project, index, next, state, streamCount }: { project: Project; index: number; next: Vector3; state: { dissolve: { current: number }; focus: { current: number }; stream: { current: number } }; streamCount: number }) {
  const pos = useMemo(() => portalPos(index), [index]);
  const accent = useMemo(() => new Color(project.accent ?? '#3EF2FF'), [project.accent]);
  const frameMat = useMemo(() => new ShaderMaterial({
    toneMapped: false,
    uniforms: { uColor: { value: accent.clone().multiplyScalar(2) } },
    vertexShader: `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }`,
  }), [accent]);
  useEffect(() => () => frameMat.dispose(), [frameMat]);
  const group = useRef<Group>(null);
  const title = useRef<TextMesh>(null);
  useActiveFrame((st) => {
    if (group.current) group.current.position.y = Math.sin(st.clock.elapsedTime * 0.6 + index) * 0.12;
    if (title.current) title.current.fillOpacity = 0.08 + state.focus.current * 0.82;
    frameMat.uniforms.uColor.value.copy(accent).multiplyScalar(1.4 + state.focus.current * 2);
  });
  return (
    <group position={pos}>
      <group ref={group}>
        {/* monolith frame */}
        {[
          [0, SCREEN_Y + 4.05, 13.2, 0.12],
          [0, SCREEN_Y - 4.05, 13.2, 0.12],
          [-6.6, SCREEN_Y, 0.12, 8.2],
          [6.6, SCREEN_Y, 0.12, 8.2],
        ].map(([x, y, w, h], k) => (
          <mesh key={k} position={[x, y, 1.6]} material={frameMat}>
            <boxGeometry args={[w, h, 0.12]} />
          </mesh>
        ))}
        <Suspense fallback={null}>
          <PortalScreen project={project} dissolve={state.dissolve} focus={state.focus} />
        </Suspense>
        <mesh position={[0, 0.3, 1]}>
          <boxGeometry args={[14, 0.6, 4]} />
          <meshStandardMaterial color="#0b1020" metalness={0.6} roughness={0.35} emissive={accent} emissiveIntensity={0.08} />
        </mesh>
      </group>
      <Label3D ref={title} fontSize={6.5} position={[0, 10.5, -9]} color={project.accent ?? '#3EF2FF'} fillOpacity={0.1} letterSpacing={-0.03}>
        {project.title.toUpperCase()}
      </Label3D>
      <PortalStream from={pos} to={next} t={state.stream} count={streamCount} />
    </group>
  );
}

/* ---------- Chapter ---------- */

/** CH 06 — The Realm · "Built Worlds". Projects as holographic portals along the camera spline. */
export default function Realm({ active }: ChapterProps) {
  const list = useVisibleProjects();
  const n = Math.max(1, list.length);
  const layout = useMemo(() => builtLayout(n), [n]);
  const sample = useMemo(createSample, []);
  const streamCount = useTierValue({ high: 2400, medium: 1200, low: 500 });
  const dust = useTierValue({ high: 1600, medium: 900, low: 300 });
  const [current, setCurrent] = useState(0);
  const states = useMemo(
    () => Array.from({ length: list.length }, () => ({ dissolve: { current: 0 }, focus: { current: 0 }, stream: { current: 0 } })),
    [list.length],
  );
  const overlaySlug = useExperience((s) => s.overlaySlug);

  const path = useMemo(() => {
    const pts = [new Vector3(0, 0.25, 50)];
    for (let i = 0; i < n; i++) {
      const p = portalPos(i);
      pts.push(new Vector3(p.x * 0.4, 0.25, p.z + 30), new Vector3(p.x, 0.25, p.z + 9));
    }
    pts.push(new Vector3(0, 0.25, portalPos(n - 1).z - 60));
    return new CatmullRomCurve3(pts, false, 'centripetal');
  }, [n]);

  useChapterEnv(active, '#05070D', ['#0a1020', 40, 260]);

  const tmpA = useMemo(() => new Vector3(), []);
  const tmpB = useMemo(() => new Vector3(), []);
  const orbitPose = (i: number, theta: number, outPos: Vector3, outTgt: Vector3) => {
    const P = portalPos(i);
    outPos.set(P.x + Math.sin(theta) * 17, 4.4, P.z + Math.cos(theta) * 17 + 1.6);
    outTgt.set(P.x, SCREEN_Y, P.z + 1);
  };
  const approachPose = (i: number, outPos: Vector3, outTgt: Vector3) => {
    const P = portalPos(i);
    outPos.set(P.x * 0.3, 7, P.z + 46);
    outTgt.set(P.x * 0.8, SCREEN_Y + 1, P.z);
  };

  useChapterFrame('built', active, (state, p) => {
    const t = state.clock.elapsedTime;
    const { index, t: tt } = layout.at(p);
    if (index !== current && index >= 0) setCurrent(index);

    const A0 = tmpA;
    const T0 = tmpB;
    if (index < 0) {
      // Intro: rise over the horizon and glide to the first portal.
      const e = smoothstep(0, 1, tt);
      sample.pos.set(0, 26 - e * 19, 90 - e * 44 + portalPos(0).z * e * 0.0);
      approachPose(0, A0, T0);
      sample.pos.lerp(A0, e);
      sample.tgt.set(0, 12, -200).lerp(T0, e);
    } else {
      const [a0, a1] = PROJECT_PHASE.approach;
      const [h0, h1] = PROJECT_PHASE.hold;
      const th0 = index % 2 ? 0.32 : -0.32;
      const th1 = -th0 * 0.9;
      if (tt < a1) {
        const e = smoothstep(a0, a1, tt);
        approachPose(index, sample.pos, sample.tgt);
        orbitPose(index, th0, A0, T0);
        sample.pos.lerp(A0, e);
        sample.tgt.lerp(T0, e);
      } else if (tt < h1) {
        const e = smoothstep(h0, h1, tt);
        orbitPose(index, th0 + (th1 - th0) * e, sample.pos, sample.tgt);
      } else {
        const e = smoothstep(h1, 1, tt);
        orbitPose(index, th1, sample.pos, sample.tgt);
        if (index < list.length - 1) approachPose(index + 1, A0, T0);
        else {
          const P = portalPos(index);
          A0.set(0, 30, P.z - 20);
          T0.set(0, 22, P.z - 160);
        }
        sample.pos.lerp(A0, e);
        sample.tgt.lerp(T0, e);
      }
    }
    // Portal zoom (case study open/close).
    const z = easeInOutExpo(fx.portal);
    if (z > 0) {
      const slugIndex = list.findIndex((pr) => pr.slug === useExperience.getState().overlaySlug);
      const P = portalPos(slugIndex >= 0 ? slugIndex : Math.max(0, index));
      tmpA.set(P.x, SCREEN_Y, P.z + 0.9);
      tmpB.set(P.x, SCREEN_Y, P.z - 10);
      sample.pos.lerp(tmpA, z);
      sample.tgt.lerp(tmpB, z);
      fx.flash = smoothstep(0.6, 1, fx.portal);
      fx.flashColor = list[Math.max(0, slugIndex)]?.accent ?? '#3EF2FF';
    } else if (fx.flash > 0 && fx.portal === 0) fx.flash = 0;
    sample.fov = 46 - z * 10;
    sample.roll = 0;
    applyCamera(state.camera, sample, t, { near: 0.1, far: 1200, life: 1 - z });

    // Per-portal states: focus while held, dissolve + particle stream on exit.
    states.forEach((s, i) => {
      if (i !== index) {
        s.focus.current *= 0.9;
        s.dissolve.current = i < index ? 1 : 0;
        s.stream.current = i < index ? 1 : 0;
        return;
      }
      s.focus.current = smoothstep(0.15, 0.4, tt) * (1 - smoothstep(0.8, 0.95, tt));
      s.dissolve.current = i < list.length - 1 ? smoothstep(0.8, 1, tt) : smoothstep(0.85, 1, tt) * 0.9;
      s.stream.current = smoothstep(0.8, 1, tt);
    });
    fx.focus = sample.pos.distanceTo(sample.tgt);
    fx.focusRange = 10;
  });

  // Keep the flash channel clean when this chapter unmounts.
  useEffect(() => () => {
    fx.flash = 0;
  }, []);

  return (
    <group visible={active}>
      <ambientLight intensity={0.35} color="#9cc8ff" />
      <directionalLight position={[-20, 30, 40]} intensity={0.6} color="#ffd3a0" />
      <Sky />
      <GridFloor />
      <Dust count={dust} extentZ={GAP * n + 200} />
      {list.map((pr, i) =>
        Math.abs(i - current) <= 2 || overlaySlug === pr.slug ? (
          <Portal key={pr.slug} project={pr} index={i} next={i < list.length - 1 ? portalPos(i + 1) : portalPos(i).clone().add(new Vector3(0, 20, -80))} state={states[i]} streamCount={streamCount} />
        ) : null,
      )}
    </group>
  );
}
