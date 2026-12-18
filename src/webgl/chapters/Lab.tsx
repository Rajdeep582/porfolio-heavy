import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, InstancedMesh, MeshBasicMaterial, Object3D, ShaderMaterial } from 'three';
import { useActiveFrame } from '../chapterContext';
import { applyCamera, createSample, smoothstep } from '../camera/path';
import { useChapterEnv, useChapterFrame, type ChapterProps } from '../useChapterFrame';
import { fx } from '../../core/fx';
import { KIND_COLOR, inProgress } from '../../content/lab';

/**
 * CH 07 — In Progress backdrop. A quiet "workshop" corridor of glass slabs lit in
 * the colours of the work in progress; the camera drifts through it with the
 * scroll so the scene is always moving behind the build-log cards.
 */
const LEN = 120;
const COLORS = (inProgress.length ? inProgress.map((w) => KIND_COLOR[w.kind]) : ['#3EF2FF']).map((c) => new Color(c));

function Slabs() {
  const ref = useRef<InstancedMesh>(null);
  const n = 46;
  const data = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        return {
          x: side * (7 + Math.random() * 7),
          y: 1.5 + Math.random() * 6,
          z: 10 - (i / n) * (LEN + 30),
          h: 3 + Math.random() * 7,
          w: 0.04 + Math.random() * 0.08,
          d: 2 + Math.random() * 3,
          c: COLORS[i % COLORS.length].clone().multiplyScalar(0.5 + Math.random() * 0.5),
          ph: Math.random() * Math.PI * 2,
        };
      }),
    [],
  );
  const geo = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const mat = useMemo(() => new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false }), []);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  const o = useMemo(() => new Object3D(), []);
  useLayoutEffect(() => {
    data.forEach((d, i) => ref.current?.setColorAt(i, d.c));
    if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [data]);
  useActiveFrame((st) => {
    const m = ref.current;
    if (!m) return;
    const t = st.clock.elapsedTime;
    data.forEach((d, i) => {
      o.position.set(d.x, d.y + Math.sin(t * 0.4 + d.ph) * 0.25, d.z);
      o.scale.set(d.w, d.h, d.d);
      o.rotation.set(0, Math.sin(t * 0.15 + d.ph) * 0.15, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[geo, mat, n]} frustumCulled={false} />;
}

function Dust({ count = 900 }: { count?: number }) {
  const { geo, mat } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) pos.set([(Math.random() - 0.5) * 40, Math.random() * 14, 12 - Math.random() * (LEN + 40)], i * 3);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPx: { value: Math.min(2, window.devicePixelRatio) } },
      vertexShader: `uniform float uTime; uniform float uPx; void main(){ vec3 p = position; p.y += sin(uTime * 0.3 + p.x) * 0.3; vec4 mv = modelViewMatrix * vec4(p,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * 2.2 * 10.0 / -mv.z; }`,
      fragmentShader: `void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.8,0.85,1.0) * smoothstep(0.5,0.0,d) * 0.5, 1.0); }`,
    });
    return { geo, mat };
  }, [count]);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  useActiveFrame((_, dt) => {
    mat.uniforms.uTime.value += dt;
  });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

const WARM_BG = new Color('#1c140a');

export default function Lab({ active }: ChapterProps) {
  const sample = useMemo(createSample, []);
  useChapterEnv(active, '#06070c', ['#06070c', 10, 70]);

  useChapterFrame('lab', active, (state, p) => {
    const t = state.clock.elapsedTime;
    const z = 12 - p * LEN;
    sample.pos.set(Math.sin(p * Math.PI * 2) * 1.5, 4.2, z);
    sample.tgt.set(Math.sin(p * Math.PI * 2 + 0.6) * 2.5, 3.4, z - 20);
    sample.fov = 50;
    sample.roll = Math.sin(p * Math.PI * 2) * 0.02;
    applyCamera(state.camera, sample, t, { near: 0.05, far: 200, life: 0.6, parallax: 0.5 });
    const warm = smoothstep(0.85, 1, p);
    const bg = state.scene.background as Color | null;
    bg?.set('#06070c').lerp(WARM_BG, warm * 0.8);
    const fog = state.scene.fog as import('three').Fog | null;
    if (fog && bg) fog.color.copy(bg);
    fx.focus = 20;
    fx.focusRange = 8;
  });

  return (
    <group visible={active}>
      <ambientLight intensity={0.25} />
      <pointLight position={[0, 8, -30]} intensity={40} distance={60} color="#9fd8ff" />
      <gridHelper args={[60, 60, '#1b3550', '#0f1a2a']} position={[0, 0, -LEN / 2]} scale={[1, 1, 3]} />
      <Slabs />
      <Dust />
    </group>
  );
}
