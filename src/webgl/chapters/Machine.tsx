import { useActiveFrame } from '../chapterContext';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, InstancedMesh, MeshStandardMaterial, Object3D, ShaderMaterial } from 'three';
import { applyCamera, createSample, smoothstep } from '../camera/path';
import { useChapterEnv, useChapterFrame, type ChapterProps } from '../useChapterFrame';
import { CORE_RANGE } from '../../config/timeline';
import { fx } from '../../core/fx';

const LEN = 290;
const zAt = (p: number) => 14 - p * LEN;

/* ---------- Board ---------- */

function Board({ alert }: { alert: { current: number } }) {
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        fog: true,
        uniforms: {
          uTime: { value: 0 },
          uAlert: { value: 0 },
          fogColor: { value: new Color() },
          fogNear: { value: 1 },
          fogFar: { value: 1000 },
          fogDensity: { value: 0 },
        },
        vertexShader: `varying vec3 vW;
          #include <fog_pars_vertex>
          void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
          }`,
        fragmentShader: `uniform float uTime; uniform float uAlert; varying vec3 vW;
          #include <fog_pars_fragment>
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          void main(){
            vec2 p = vW.xz;
            vec2 g = p / 1.6; vec2 id = floor(g); vec2 f = fract(g);
            float r = h(id);
            float lh = smoothstep(0.07, 0.0, abs(f.y - 0.5)) * step(r, 0.36);
            float lv = smoothstep(0.07, 0.0, abs(f.x - 0.5)) * step(0.62, r);
            float via = smoothstep(0.2, 0.14, length(f - 0.5)) * step(0.9, h(id + 3.7));
            float pad = step(0.96, h(id + 9.1)) * step(abs(f.x - 0.5), 0.32) * step(abs(f.y - 0.5), 0.2);
            vec2 G = abs(fract(p / 12.8) - 0.5);
            float big = smoothstep(0.012, 0.0, min(G.x, G.y));
            float flow = smoothstep(0.85, 1.0, fract((p.x * 0.07 + p.y * 0.05) - uTime * 0.25 + r));
            vec3 cyan = vec3(0.24, 0.95, 1.0);
            vec3 crim = vec3(1.0, 0.24, 0.35);
            vec3 tint = mix(cyan, crim, uAlert);
            vec3 col = vec3(0.01, 0.016, 0.03);
            col += tint * (lh + lv) * (0.12 + flow * 1.2);
            col += tint * via * 0.6 + vec3(0.6, 0.55, 0.4) * pad * 0.12;
            col += tint * big * 0.18;
            gl_FragColor = vec4(col, 1.0);
            #include <fog_fragment>
          }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useActiveFrame((_, dt) => {
    mat.uniforms.uTime.value += dt;
    mat.uniforms.uAlert.value = alert.current;
  });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -LEN / 2]} material={mat}>
      <planeGeometry args={[420, LEN + 260]} />
    </mesh>
  );
}

/* ---------- Voxels: the screen pixels become the board ---------- */

function Voxels({ progress }: { progress: { current: number } }) {
  const ref = useRef<InstancedMesh>(null);
  const cols = 40;
  const rows = 24;
  const n = cols * rows;
  const data = useMemo(() => {
    const palette = ['#3EF2FF', '#FFB547', '#c792ea', '#8A93A8', '#0a0f1e', '#0a0f1e', '#0a0f1e', '#7fdbca'];
    return Array.from({ length: n }, (_, i) => {
      const x = (i % cols) - cols / 2 + 0.5;
      const y = Math.floor(i / cols);
      return { x: x * 0.42, y: 0.6 + (rows - y) * 0.26, d: Math.random(), c: new Color(palette[(Math.random() * palette.length) | 0]).multiplyScalar(1.6) };
    });
  }, [n]);
  const geo = useMemo(() => new BoxGeometry(0.4, 0.24, 0.4), []);
  const mat = useMemo(() => new MeshStandardMaterial({ roughness: 0.4, metalness: 0.2, emissive: new Color('#ffffff'), emissiveIntensity: 0.6, toneMapped: false }), []);
  useLayoutEffect(() => {
    data.forEach((v, i) => ref.current?.setColorAt(i, v.c));
    if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [data]);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  const o = useMemo(() => new Object3D(), []);
  useActiveFrame(() => {
    const m = ref.current;
    if (!m) return;
    const p = progress.current;
    m.visible = p < 0.16;
    if (!m.visible) return;
    data.forEach((v, i) => {
      const k = smoothstep(v.d * 0.05, 0.08 + v.d * 0.07, p);
      o.position.set(v.x * (1 + k * 1.5), v.y * (1 - k) + 0.12 * k, 6 - k * (v.d * 18));
      o.scale.setScalar(1 - k * 0.7);
      o.rotation.set(k * v.d * 3, k * 2, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, n]} frustumCulled={false} />;
}

/* ---------- Data towers on the horizon (handoff to the Realm) ---------- */

function Towers({ rise }: { rise: { current: number } }) {
  const ref = useRef<InstancedMesh>(null);
  const data = useMemo(() => Array.from({ length: 70 }, () => ({ x: (Math.random() - 0.5) * 360, z: -LEN - 60 - Math.random() * 120, h: 10 + Math.random() * 50, w: 2 + Math.random() * 4 })), []);
  const geo = useMemo(() => {
    const g = new BoxGeometry(1, 1, 1);
    g.translate(0, 0.5, 0);
    return g;
  }, []);
  const mat = useMemo(() => new MeshStandardMaterial({ color: '#0b1020', emissive: new Color('#3EF2FF'), emissiveIntensity: 0.25, roughness: 0.4 }), []);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  const o = useMemo(() => new Object3D(), []);
  useActiveFrame(() => {
    const m = ref.current;
    if (!m) return;
    m.visible = rise.current > 0.001;
    data.forEach((d, i) => {
      o.position.set(d.x, 0, d.z);
      o.scale.set(d.w, Math.max(0.01, d.h * rise.current), d.w);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, data.length]} frustumCulled={false} />;
}

/* ---------- Chapter ---------- */

const INTRO_END = 0.07;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

/**
 * CH 05 — Skills. A calm, always-moving backdrop for the DOM skills dashboard:
 * the laptop screen dissolves into a circuit board, the camera glides over it
 * with the scroll (no zoom-ins), then rises toward the data towers.
 */
export default function Machine({ active }: ChapterProps) {
  const sample = useMemo(createSample, []);
  const alert = useRef(0);
  const voxelP = useRef(0);
  const towers = useRef(0);

  useChapterEnv(active, '#03050a', ['#03050a', 18, 120]);

  useChapterFrame('core', active, (state, p) => {
    const t = state.clock.elapsedTime;
    voxelP.current = p * 3.2;
    const intro = easeInOut(smoothstep(0, INTRO_END, p));
    const exit = easeInOut(smoothstep(CORE_RANGE[1], 1, p));
    const z = zAt(p);
    const sway = Math.sin(p * Math.PI * 3) * 3;
    // Glide: high over the board, looking ahead; continuous with scroll.
    sample.pos.set(sway * intro, 3 + intro * 7 + exit * 18, 14 * (1 - intro) + z * intro);
    sample.tgt.set(sway * 1.4 * intro, 3 - intro * 3 + exit * 18, (14 - 18) * (1 - intro) + (z - 26 - exit * 40) * intro);
    sample.fov = 52;
    sample.roll = Math.cos(p * Math.PI * 3) * 0.02 * intro;
    applyCamera(state.camera, sample, t, { near: 0.05, far: 600, life: 0.5, parallax: 0.5 });
    alert.current = 0;
    fx.alert = 0;
    towers.current = smoothstep(CORE_RANGE[1] - 0.02, 1, p);
    fx.focus = 20;
    fx.focusRange = 22;
    const fog = state.scene.fog as import('three').Fog | null;
    if (fog) fog.far = 120 + exit * 400;
  });

  return (
    <group visible={active}>
      <ambientLight intensity={0.25} color="#9cc8ff" />
      <directionalLight position={[10, 20, 10]} intensity={0.8} color="#bfe6ff" />
      <Board alert={alert} />
      <Voxels progress={voxelP} />
      <Towers rise={towers} />
    </group>
  );
}
