import { useActiveFrame } from '../chapterContext';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';

import {
  BackSide,
  Mesh,
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  SRGBColorSpace,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  PlaneGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  MeshLambertMaterial,
  MeshBasicMaterial,
  Object3D,
  ShaderMaterial,
  Vector3,
} from 'three';
import { applyCamera, createSample, smoothstep } from '../camera/path';
import { useChapterEnv, useChapterFrame, type ChapterProps } from '../useChapterFrame';
import { CityField, makeBlocks, type Block } from '../parts/CityField';
import { Awnings, Facades, Ground, LAMP_OFF, LAMP_STEP, Roofs, StreetFurniture } from '../parts/CityDetail';
import { CityLights } from '../parts/CityLights';
import { People, Vehicles } from '../parts/CityLife';
import { BroadcastTower, DomedHall, Park, Spires, Trees, Verges, inPark, skylineBlocks, skylineTops } from '../parts/CityExtras';
import { CITY_SEED, DESCENT_END } from '../handoff';
import { useTierValue } from '../useTier';
import { fx } from '../../core/fx';

/* ---------- Layout ---------- */

export const ROAD = new CatmullRomCurve3(
  [
    [0, 0, 210],
    [14, 0, 150],
    [-6, 0, 96],
    [4, 0, 52],
    [-3, 0, 0],
    [2, 0, -52],
    [9, 0, -96],
    [-8, 0, -150],
    [0, 0, -196],
    [3, 0, -246],
    [-2, 0, -304],
  ].map((p) => new Vector3(...(p as [number, number, number]))),
  false,
  'centripetal',
);
const ROAD_X = Array.from({ length: 241 }, (_, i) => ROAD.getPointAt(i / 240));
const roadXAt = (z: number) => {
  let best = ROAD_X[0];
  for (const p of ROAD_X) if (Math.abs(p.z - z) < Math.abs(best.z - z)) best = p;
  return best.x;
};
/** Road parameter where the drive ends (just short of the home, which stands beside the road). */
const U_STOP = (() => {
  let best = 0;
  for (let i = 0; i <= 2000; i++) if (Math.abs(ROAD.getPointAt(i / 2000).z + 197) < Math.abs(ROAD.getPointAt(best).z + 197)) best = i / 2000;
  return best;
})();
/** Home: a 9-storey residential block set back on the right of the road behind a compound wall. */
const HOME_FRONT = roadXAt(-213) + 16.5;
export const HOME = { x: HOME_FRONT + 8, z: -213, w: 16, d: 22, h: 27.8, front: HOME_FRONT };
/** The lit window we fly into: floor 5, aligned to the facade's 2 m window grid, facing the road (−x). */
export const WINDOW_POS = new Vector3(HOME_FRONT - 0.04, 16.6, -213);
const inHome = (x: number, z: number, pad = 0) =>
  x > HOME_FRONT - 4 - pad && x < HOME_FRONT + HOME.w + pad && z > HOME.z - HOME.d / 2 - 3 - pad && z < HOME.z + HOME.d / 2 + 3 + pad;

/** Aerial handoff point: the descent ends 52 m above this spot, looking down at the light carpet. */
const C0 = new Vector3(0, 0, 228);
/** The city is entered from K× higher than the descent's carpet distance (above every rooftop). */
const K = 4;
const DOME = { x: 46, z: 26 };
const TOWER = { x: -72, z: -40 };
const SKYLINE = skylineBlocks();
const SKY_TOPS = skylineTops(SKYLINE);
const nearLandmark = (x: number, z: number) =>
  SKYLINE.some((b) => Math.abs(b.x - x) < 11 && Math.abs(b.z - z) < 11) ||
  (Math.abs(x - DOME.x) < 22 && Math.abs(z - DOME.z) < 16) ||
  (Math.abs(x - TOWER.x) < 10 && Math.abs(z - TOWER.z) < 10);
const treeSkip = (x: number, z: number) => nearLandmark(x, z) || (x > roadXAt(z) && inHome(x, z, 6));
/** 0 → 1 as the city emerges under the descending camera (fades fog-less glow sprites). */
export const REVEAL = { value: 0 };
const BG_DESCENT = new Color('#0B1020');
const BG_CITY = new Color('#070914');
const FOG_DESCENT = new Color('#0d1426');
const FOG_CITY = new Color('#0b0d1d');

/** Map chapter progress → road parameter. */
const roadU = (p: number) => 0.02 + smoothstep(0.12, 0.86, p) * (U_STOP - 0.02);

/* ---------- Pieces ---------- */

function Road() {
  const { geo, mat } = useMemo(() => {
    const n = 500;
    const width = 9;
    const pos = new Float32Array((n + 1) * 2 * 3);
    const uv = new Float32Array((n + 1) * 2 * 2);
    const idx: number[] = [];
    const up = new Vector3(0, 1, 0);
    const side = new Vector3();
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const p = ROAD.getPointAt(u);
      const t = ROAD.getTangentAt(u);
      side.crossVectors(t, up).normalize().multiplyScalar(width / 2);
      pos.set([p.x - side.x, p.y + 0.02, p.z - side.z, p.x + side.x, p.y + 0.02, p.z + side.z], i * 6);
      uv.set([u, 0, u, 1], i * 4);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('uv', new BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const len = ROAD.getLength();
    const mat = new ShaderMaterial({
      side: DoubleSide,
      fog: true,
      uniforms: {
        uLen: { value: len },
        uTime: { value: 0 },
        fogColor: { value: new Color() },
        fogNear: { value: 1 },
        fogFar: { value: 1000 },
        fogDensity: { value: 0 },
      },
      vertexShader: `varying vec2 vUv;
        #include <fog_pars_vertex>
        void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `uniform float uLen; uniform float uTime; varying vec2 vUv;
        #include <fog_pars_fragment>
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
        void main(){
          float s = vUv.x * uLen;
          float x = (vUv.y - 0.5) * 9.0;          // metres from the centre line
          vec2 w = vec2(s, x);
          // Asphalt: aggregate grain, patch repairs, darker wheel tracks.
          float grain = vn(w * 3.0) * 0.5 + vn(w * 0.6) * 0.5;
          vec3 col = vec3(0.022, 0.023, 0.028) * (0.7 + 0.55 * grain);
          float repair = smoothstep(0.66, 0.7, vn(w * vec2(0.08, 0.3) + 11.0));
          col = mix(col, vec3(0.03, 0.03, 0.034), repair * 0.7);
          float track = exp(-pow(abs(abs(x) - 2.0) - 0.85, 2.0) * 6.0);
          // Wet surface: puddles and the glossy tyre tracks pick up reflections.
          float puddle = smoothstep(0.55, 0.68, vn(w * vec2(0.12, 0.45) + 4.0));
          float wet = clamp(0.35 + puddle * 0.65 + track * 0.25, 0.0, 1.0);
          col *= mix(1.0, 0.55, puddle);
          // Markings, worn: centre double line, lane dashes, solid edges, zebra crossings + stop lines.
          float wear = 0.55 + 0.45 * vn(w * vec2(1.5, 6.0));
          float mk = 0.0;
          mk += smoothstep(0.06, 0.0, abs(abs(x) - 0.14) - 0.05);
          mk += smoothstep(0.06, 0.0, abs(abs(x) - 2.1) - 0.06) * step(0.55, fract(s / 6.0));
          mk += smoothstep(0.06, 0.0, abs(abs(x) - 4.15) - 0.07);
          float cs = mod(s + 36.0, 72.0) - 36.0;
          float zebra = step(abs(cs), 2.2) * step(0.45, fract(x / 0.9)) * step(abs(x), 4.0);
          float stopL = step(abs(abs(cs) - 3.6), 0.18) * step(abs(x), 4.0);
          mk = clamp(mk, 0.0, 1.0) * (1.0 - step(abs(cs), 4.0)) + zebra + stopL;
          col = mix(col, vec3(0.32, 0.31, 0.28), clamp(mk, 0.0, 1.0) * wear * (1.0 - puddle * 0.5));
          // Manhole covers.
          vec2 mc = vec2(floor(s / 23.0) * 23.0 + 11.0, (h21(vec2(floor(s / 23.0), 1.0)) - 0.5) * 5.0);
          float mh = length(w - mc);
          col = mix(col, vec3(0.012, 0.012, 0.014) * (0.8 + 0.4 * step(0.5, fract(mh * 6.0))), step(mh, 0.55));
          col += vec3(0.08) * smoothstep(0.03, 0.0, abs(mh - 0.56)) * 0.3;
          // Sodium lamps: direct pools near the kerbs + long wet reflections streaking along the road.
          float ds = (fract(s / 9.0 + 0.5) - 0.5) * 9.0;
          float side = min(abs(x - 5.65), abs(x + 5.65));
          float pool = exp(-(ds * ds) / 18.0) * exp(-side * side / 14.0);
          float streak = exp(-(ds * ds) / (2.0 + 26.0 * wet)) * exp(-side * side / 7.0) * wet;
          float shimmer = 0.85 + 0.15 * sin(s * 0.9 + uTime * 1.7 + x * 2.0);
          col += vec3(1.0, 0.6, 0.22) * (pool * 0.34 + streak * 0.42 * shimmer);
          // Neon / shop colour bleeding in from the pavements.
          float shopL = exp(-pow(abs(x) - 4.6, 2.0) * 0.8);
          vec3 neon = mix(vec3(1.0, 0.35, 0.55), vec3(0.3, 0.8, 1.0), step(0.5, h21(vec2(floor(s / 11.0), sign(x)))));
          col += neon * shopL * wet * 0.035 * step(0.4, h21(vec2(floor(s / 11.0), sign(x) + 5.0)));
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
        }`,
    });
    return { geo, mat };
  }, []);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  useActiveFrame((_, dt) => (mat.uniforms.uTime.value += dt));
  return <mesh geometry={geo} material={mat} />;
}

function StreetLamps() {
  const { geo, mat } = useMemo(() => {
    const pos: number[] = [];
    const up = new Vector3(0, 1, 0);
    const side = new Vector3();
    const len = ROAD.getLength();
    for (let s = 0; s < len; s += LAMP_STEP) {
      const u = s / len;
      const p = ROAD.getPointAt(u);
      const t = ROAD.getTangentAt(u);
      side.crossVectors(t, up).normalize();
      const o = LAMP_OFF - 0.9;
      for (const k of [-1, 1]) pos.push(p.x + side.x * o * k, 5.8, p.z + side.z * o * k);
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
      uniforms: { uPx: { value: Math.min(2, window.devicePixelRatio) }, uReveal: REVEAL },
      vertexShader: `uniform float uPx; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(48.0 / -mv.z, 2.0, 34.0) * uPx; }`,
      fragmentShader: `uniform float uReveal; void main(){ float d = length(gl_PointCoord - 0.5); float a = exp(-d * d * 30.0) + exp(-d * 9.0) * 0.25; gl_FragColor = vec4(vec3(1.0, 0.65, 0.25) * a * 2.4 * uReveal, 1.0); }`,
    });
    return { geo, mat };
  }, []);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

function Rain({ count = 1500 }: { count?: number }) {
  const group = useRef<Group>(null);
  const { geo, mat } = useMemo(() => {
    const pos = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 60;
      const y = Math.random() * 40;
      const z = (Math.random() - 0.5) * 60;
      pos.set([x, y, z, x + 0.05, y + 0.9, z], i * 6);
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uReveal: REVEAL },
      vertexShader: `uniform float uTime; varying float vA; void main(){ vec3 p = position; p.y = mod(p.y - uTime * 28.0, 40.0) - 20.0; vA = 1.0 - abs(p.y) / 20.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }`,
      fragmentShader: `uniform float uReveal; varying float vA; void main(){ gl_FragColor = vec4(vec3(0.55,0.65,0.85) * vA * 0.35 * uReveal, 1.0); }`,
    });
    return { geo, mat };
  }, [count]);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  useActiveFrame((state, dt) => {
    mat.uniforms.uTime.value += dt;
    group.current?.position.set(state.camera.position.x, state.camera.position.y, state.camera.position.z);
  });
  return (
    <group ref={group}>
      <lineSegments geometry={geo} material={mat} frustumCulled={false} />
    </group>
  );
}

/** Rooftop clutter (Kolkata water tanks, antennas with beacons) + neon shop signs facing the road. */
function CityDetails({ blocks }: { blocks: ReturnType<typeof makeBlocks> }) {
  const tanks = useRef<InstancedMesh>(null);
  const masts = useRef<InstancedMesh>(null);
  const signs = useRef<InstancedMesh>(null);
  const data = useMemo(() => {
    let seed = 99;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const tank: [number, number, number, number][] = [];
    const mast: [number, number, number, number][] = [];
    const sign: { p: Vector3; ry: number; w: number; h: number; c: Color }[] = [];
    const neon = ['#ff3d8b', '#3EF2FF', '#FFB547', '#7CFF6B', '#b48cff', '#ff6b3d'].map((h) => new Color(h).multiplyScalar(1.5));
    for (const b of blocks) {
      if (b.kind !== 0 || (b.y ?? 0) > 0) continue;
      if (rnd() < 0.62) tank.push([b.x + (rnd() - 0.5) * b.w * 0.5, b.h, b.z + (rnd() - 0.5) * b.d * 0.5, 0.6 + rnd() * 0.5]);
      if (rnd() < 0.22) mast.push([b.x + (rnd() - 0.5) * b.w * 0.6, b.h, b.z + (rnd() - 0.5) * b.d * 0.6, 2 + rnd() * 5]);
      const rx = roadXAt(b.z);
      const dist = Math.abs(b.x - rx);
      if (dist < 24 && rnd() < 0.7) {
        const side = Math.sign(rx - b.x) || 1;
        const vertical = rnd() < 0.5;
        const w = vertical ? 0.7 : 1.8 + rnd() * 1.8;
        const h = vertical ? 2.4 + rnd() * 2.6 : 0.7 + rnd() * 0.4;
        const y = 3 + rnd() * Math.max(1, Math.min(b.h - 4, 10));
        sign.push({ p: new Vector3(b.x + side * (b.w / 2 + 0.08), y, b.z + (rnd() - 0.5) * b.d * 0.5), ry: side > 0 ? Math.PI / 2 : -Math.PI / 2, w, h, c: neon[(rnd() * neon.length) | 0] });
      }
    }
    return { tank, mast, sign };
  }, [blocks]);
  const geos = useMemo(() => ({ tank: new CylinderGeometry(1, 1, 1.2, 12), mast: new BoxGeometry(0.12, 1, 0.12), sign: new PlaneGeometry(1, 1) }), []);
  const mats = useMemo(
    () => ({
      tank: new MeshBasicMaterial({ color: '#0e1018' }),
      mast: new MeshBasicMaterial({ color: '#1a1d29' }),
      sign: new MeshBasicMaterial({ toneMapped: false, side: DoubleSide }),
    }),
    [],
  );
  const beacons = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(data.mast.flatMap(([x, y, z, h]) => [x, y + h + 0.1, z])), 3));
    return g;
  }, [data]);
  const beaconMat = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uTime: { value: 0 }, uPx: { value: Math.min(2, window.devicePixelRatio) }, uReveal: REVEAL },
        vertexShader: `uniform float uTime; uniform float uPx; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          vA = step(0.55, fract(uTime * 0.6 + position.x * 0.13)); gl_PointSize = clamp(40.0 / -mv.z, 2.0, 16.0) * uPx; }`,
        fragmentShader: `uniform float uReveal; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(3.0, 0.3, 0.2) * smoothstep(0.5, 0.0, d) * (0.25 + vA) * uReveal, 1.0); }`,
      }),
    [],
  );
  useLayoutEffect(() => {
    const o = new Object3D();
    data.tank.forEach(([x, y, z, r], i) => {
      o.position.set(x, y + 0.6 * r + 0.4, z);
      o.rotation.set(0, 0, 0);
      o.scale.set(r, r, r);
      o.updateMatrix();
      tanks.current?.setMatrixAt(i, o.matrix);
    });
    data.mast.forEach(([x, y, z, h], i) => {
      o.position.set(x, y + h / 2, z);
      o.scale.set(1, h, 1);
      o.updateMatrix();
      masts.current?.setMatrixAt(i, o.matrix);
    });
    data.sign.forEach((sg, i) => {
      o.position.copy(sg.p);
      o.rotation.set(0, sg.ry, 0);
      o.scale.set(sg.w, sg.h, 1);
      o.updateMatrix();
      signs.current?.setMatrixAt(i, o.matrix);
      signs.current?.setColorAt(i, sg.c);
    });
    [tanks, masts, signs].forEach((r) => {
      if (!r.current) return;
      r.current.instanceMatrix.needsUpdate = true;
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
    });
  }, [data]);
  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
      beacons.dispose();
      beaconMat.dispose();
    },
    [geos, mats, beacons, beaconMat],
  );
  useActiveFrame((_, dt) => (beaconMat.uniforms.uTime.value += dt));
  return (
    <group>
      <instancedMesh ref={tanks} args={[geos.tank, mats.tank, data.tank.length]} frustumCulled={false} />
      <instancedMesh ref={masts} args={[geos.mast, mats.mast, data.mast.length]} frustumCulled={false} />
      <instancedMesh ref={signs} args={[geos.sign, mats.sign, data.sign.length]} frustumCulled={false} />
      <points geometry={beacons} material={beaconMat} frustumCulled={false} />
    </group>
  );
}

/** Overhead tram wires sagging between poles along the road (a very Kolkata detail). */
function TramWires() {
  const geo = useMemo(() => {
    const seg: number[] = [];
    const up = new Vector3(0, 1, 0);
    const side = new Vector3();
    const len = ROAD.getLength();
    const step = 18;
    for (let s = 0; s + step < len; s += step) {
      for (const k of [-1.4, 1.4]) {
        const N = 6;
        for (let i = 0; i < N; i++) {
          const a = (s + (step * i) / N) / len;
          const b = (s + (step * (i + 1)) / N) / len;
          const pa = ROAD.getPointAt(a);
          const pb = ROAD.getPointAt(b);
          side.crossVectors(ROAD.getTangentAt(a), up).normalize();
          const sag = (t: number) => 7.4 - Math.sin(t * Math.PI) * 0.6;
          seg.push(pa.x + side.x * k, sag(i / N), pa.z + side.z * k, pb.x + side.x * k, sag((i + 1) / N), pb.z + side.z * k);
        }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(seg), 3));
    return g;
  }, []);
  const mat = useMemo(() => new LineBasicMaterial({ color: '#3a3f52', transparent: true, opacity: 0.7, fog: true }), []);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  return <lineSegments geometry={geo} material={mat} />;
}


/** The lit window we fly into: a real room behind rain-beaded glass (shelf, poster, desk, laptop, lamp, plant). */
function ApartmentWindow() {
  const mat = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 640;
    const g = c.getContext('2d')!;
    // Room: warm back wall lit by the desk lamp, darker corners.
    const wall = g.createRadialGradient(330, 380, 20, 256, 320, 420);
    wall.addColorStop(0, '#ffe2a8');
    wall.addColorStop(0.4, '#e9a356');
    wall.addColorStop(1, '#5a2e10');
    g.fillStyle = wall;
    g.fillRect(0, 0, 512, 640);
    // Ceiling shadow + skirting.
    g.fillStyle = 'rgba(40,18,6,0.35)';
    g.fillRect(0, 0, 512, 60);
    // Bookshelf (left) with coloured spines.
    g.fillStyle = 'rgba(52,26,10,0.92)';
    g.fillRect(70, 120, 120, 330);
    const spines = ['#7a2e22', '#2f4d6b', '#c9a24a', '#3d5a3a', '#8a6a4a', '#5b3b6b', '#b85a2a'];
    for (let row = 0; row < 4; row++) {
      let x = 78;
      while (x < 182) {
        const w = 6 + ((x * 7 + row * 13) % 9);
        const h = 52 + ((x * 3 + row * 11) % 18);
        g.fillStyle = spines[(x + row * 3) % spines.length];
        g.fillRect(x, 128 + row * 80 + (70 - h), Math.min(w, 182 - x), h);
        x += w + 1;
      }
      g.fillStyle = 'rgba(30,14,5,0.95)';
      g.fillRect(70, 198 + row * 80, 120, 8);
    }
    // Framed poster.
    g.fillStyle = 'rgba(30,14,6,0.9)';
    g.fillRect(250, 120, 140, 100);
    const post = g.createLinearGradient(256, 126, 384, 214);
    post.addColorStop(0, '#0d1b33');
    post.addColorStop(1, '#2a5a7a');
    g.fillStyle = post;
    g.fillRect(256, 126, 128, 88);
    g.fillStyle = 'rgba(255,190,90,0.8)';
    g.beginPath();
    g.arc(340, 160, 14, 0, Math.PI * 2);
    g.fill();
    // Desk, laptop (screen glow), lamp, mug.
    g.fillStyle = 'rgba(38,17,6,0.95)';
    g.fillRect(40, 470, 440, 18);
    g.fillRect(60, 488, 14, 152);
    g.fillRect(446, 488, 14, 152);
    g.fillStyle = 'rgba(20,10,4,0.95)';
    g.fillRect(232, 396, 120, 74);
    const scr = g.createLinearGradient(236, 400, 348, 466);
    scr.addColorStop(0, '#9ff8ff');
    scr.addColorStop(1, '#2a9fd0');
    g.fillStyle = scr;
    g.fillRect(238, 402, 108, 62);
    g.fillStyle = 'rgba(10,30,40,0.55)';
    for (let i = 0; i < 6; i++) g.fillRect(246, 410 + i * 9, 30 + ((i * 37) % 60), 3);
    g.fillStyle = 'rgba(20,10,4,0.95)';
    g.fillRect(220, 466, 144, 6);
    g.strokeStyle = 'rgba(30,14,5,0.95)';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(410, 470);
    g.lineTo(424, 380);
    g.lineTo(384, 344);
    g.stroke();
    g.fillStyle = 'rgba(30,14,5,0.95)';
    g.beginPath();
    g.moveTo(364, 330);
    g.lineTo(404, 330);
    g.lineTo(396, 356);
    g.lineTo(372, 356);
    g.fill();
    const bulb = g.createRadialGradient(384, 362, 2, 384, 362, 60);
    bulb.addColorStop(0, 'rgba(255,250,220,0.95)');
    bulb.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = bulb;
    g.fillRect(320, 330, 130, 110);
    g.fillStyle = 'rgba(30,14,5,0.9)';
    g.fillRect(170, 446, 22, 24);
    // Chair back.
    g.fillStyle = 'rgba(25,12,5,0.9)';
    g.fillRect(250, 500, 90, 14);
    g.fillRect(262, 514, 10, 126);
    g.fillRect(318, 514, 10, 126);
    // Potted plant on the sill.
    g.fillStyle = 'rgba(70,32,12,0.95)';
    g.fillRect(420, 590, 46, 40);
    g.fillStyle = 'rgba(30,60,26,0.95)';
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.ellipse(443 + Math.cos(i) * 18, 572 - i * 4, 9, 22, Math.cos(i * 1.7) * 0.8, 0, Math.PI * 2);
      g.fill();
    }
    // Curtains (soft folds).
    for (const [x0, dir] of [[0, 1], [512, -1]] as const) {
      for (let k = 0; k < 4; k++) {
        g.fillStyle = `rgba(${110 - k * 12},${38 - k * 4},${12},${0.5 - k * 0.06})`;
        g.beginPath();
        g.moveTo(x0, 0);
        g.lineTo(x0 + dir * (72 - k * 10), 0);
        g.quadraticCurveTo(x0 + dir * (44 - k * 6), 320, x0 + dir * (92 - k * 12), 640);
        g.lineTo(x0, 640);
        g.fill();
      }
    }
    // Rain beads on the glass.
    for (let i = 0; i < 140; i++) {
      const x = (i * 97.13) % 512;
      const y = (i * 61.7 + (i % 7) * 33) % 640;
      const r = 1.5 + ((i * 13) % 5) * 0.6;
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      if (i % 5 === 0) {
        g.fillStyle = 'rgba(255,255,255,0.1)';
        g.fillRect(x - 0.6, y, 1.2, 18 + (i % 30));
      }
    }
    // Mullions + frame.
    g.fillStyle = '#1a1009';
    g.fillRect(250, 0, 12, 640);
    g.fillRect(0, 230, 512, 10);
    g.lineWidth = 18;
    g.strokeStyle = '#120b06';
    g.strokeRect(0, 0, 512, 640);
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    return new MeshBasicMaterial({ map: tex, toneMapped: false, color: new Color(1.6, 1.6, 1.6) });
  }, []);
  const glow = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `varying vec2 vUv; void main(){ vec2 d = (vUv - 0.5) * vec2(1.0, 1.25); gl_FragColor = vec4(vec3(1.0, 0.68, 0.32) * exp(-dot(d, d) * 9.0) * 0.32, 1.0); }`,
      }),
    [],
  );
  useEffect(() => () => (mat.map?.dispose(), mat.dispose(), glow.dispose()), [mat, glow]);
  return (
    <group position={WINDOW_POS} rotation={[0, -Math.PI / 2, 0]}>
      <mesh material={mat}>
        <planeGeometry args={[2.0, 2.5]} />
      </mesh>
      {/* frame reveal + sill */}
      <mesh position={[0, -1.32, 0.1]}>
        <boxGeometry args={[2.5, 0.14, 0.36]} />
        <meshLambertMaterial color="#3a2e24" />
      </mesh>
      <mesh position={[0, 1.33, 0.08]}>
        <boxGeometry args={[2.4, 0.16, 0.24]} />
        <meshLambertMaterial color="#2c241e" />
      </mesh>
      {/* light spilling onto the wall around the window */}
      <mesh position={[0, -0.6, 0.06]} material={glow}>
        <planeGeometry args={[7, 7]} />
      </mesh>
      <pointLight position={[0, 0, 2]} color="#FFB547" intensity={10} distance={12} />
    </group>
  );
}

/** Home building furniture: lit entrance + canopy, compound wall with gate pillars and lamps, forecourt, garden tree, roof tank. */
function HomeBuilding() {
  const F = HOME.front;
  const z0 = HOME.z - HOME.d / 2;
  const z1 = HOME.z + HOME.d / 2;
  const wallX = F - 3.4;
  const DOOR_Z = HOME.z - 6;
  const gate0 = DOOR_Z - 2.3;
  const gate1 = DOOR_Z + 2.3;
  const mats = useMemo(
    () => ({
      wall: new MeshLambertMaterial({ color: new Color(0.82, 0.74, 0.58).multiplyScalar(0.14), emissive: new Color('#120a04') }),
      coping: new MeshLambertMaterial({ color: new Color(0.6, 0.58, 0.55).multiplyScalar(0.16) }),
      iron: new MeshLambertMaterial({ color: '#15171c' }),
      pave: new MeshLambertMaterial({ color: new Color('#6a645c').multiplyScalar(0.09), emissive: new Color('#0d0804') }),
      leaf: new MeshLambertMaterial({ color: new Color('#2f5a2c').multiplyScalar(0.35), emissive: new Color('#060c05') }),
      bark: new MeshLambertMaterial({ color: '#21160e' }),
      door: new MeshBasicMaterial({ color: new Color('#ffcf8a').multiplyScalar(1.3), toneMapped: false }),
      lamp: new MeshBasicMaterial({ color: new Color('#ffd9a0').multiplyScalar(2.2), toneMapped: false }),
      tank: new MeshLambertMaterial({ color: '#0d0f14' }),
    }),
    [],
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  const runs: [number, number][] = [
    [z0 - 1, gate0],
    [gate1, z1 + 1],
  ];
  return (
    <group>
      {/* forecourt paving */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(wallX + F) / 2, 0.08, HOME.z]} material={mats.pave}>
        <planeGeometry args={[F - wallX, HOME.d + 2]} />
      </mesh>
      {/* compound wall (with coping) along the road, returning to the building */}
      {runs.map(([a, b], i) => (
        <group key={i}>
          <mesh position={[wallX, 0.8, (a + b) / 2]} material={mats.wall}>
            <boxGeometry args={[0.26, 1.6, b - a]} />
          </mesh>
          <mesh position={[wallX, 1.66, (a + b) / 2]} material={mats.coping}>
            <boxGeometry args={[0.4, 0.12, b - a]} />
          </mesh>
        </group>
      ))}
      {[z0 - 1, z1 + 1].map((z) => (
        <mesh key={z} position={[(wallX + F) / 2, 0.8, z]} material={mats.wall}>
          <boxGeometry args={[F - wallX, 1.6, 0.26]} />
        </mesh>
      ))}
      {/* gate pillars with lamp globes, iron gate slid half open */}
      {[gate0, gate1].map((z) => (
        <group key={z} position={[wallX, 0, z]}>
          <mesh position={[0, 1.15, 0]} material={mats.wall}>
            <boxGeometry args={[0.6, 2.3, 0.6]} />
          </mesh>
          <mesh position={[0, 2.36, 0]} material={mats.coping}>
            <boxGeometry args={[0.74, 0.12, 0.74]} />
          </mesh>
          <mesh position={[0, 2.62, 0]} material={mats.lamp}>
            <sphereGeometry args={[0.2, 12, 10]} />
          </mesh>
        </group>
      ))}
      <mesh position={[wallX + 0.2, 0.85, gate0 + 1.2]} material={mats.iron}>
        <boxGeometry args={[0.05, 1.5, 2.3]} />
      </mesh>
      {/* entrance: lit glass doors, steps, canopy with a warm downlight */}
      <mesh position={[F - 0.03, 1.3, DOOR_Z]} rotation={[0, -Math.PI / 2, 0]} material={mats.door}>
        <planeGeometry args={[2.0, 2.5]} />
      </mesh>
      <mesh position={[F - 0.03, 1.3, DOOR_Z]} material={mats.iron}>
        <boxGeometry args={[0.04, 2.5, 0.08]} />
      </mesh>
      {[0, 1].map((k) => (
        <mesh key={k} position={[F - 0.5 - k * 0.45, 0.1 + 0.12 * (1 - k), DOOR_Z]} material={mats.coping}>
          <boxGeometry args={[0.5, 0.2 + 0.24 * (1 - k), 3.2]} />
        </mesh>
      ))}
      <mesh position={[F - 1.0, 3.0, DOOR_Z]} material={mats.coping}>
        <boxGeometry args={[2.0, 0.2, 3.8]} />
      </mesh>
      <mesh position={[F - 1.2, 2.89, DOOR_Z]} rotation={[Math.PI / 2, 0, 0]} material={mats.lamp}>
        <circleGeometry args={[0.16, 12]} />
      </mesh>
      <pointLight position={[F - 1.4, 2.5, DOOR_Z]} color="#ffc27a" intensity={4} distance={7} />
      {/* garden tree in the forecourt */}
      <group position={[wallX + 1.5, 0, z1 - 2]}>
        <mesh position={[0, 1.6, 0]} material={mats.bark}>
          <cylinderGeometry args={[0.14, 0.22, 3.2, 7]} />
        </mesh>
        {[
          [0, 4.2, 0, 1.6],
          [0.9, 3.7, 0.4, 1.1],
          [-0.8, 3.8, -0.3, 1.2],
          [0.2, 4.9, -0.5, 1.0],
        ].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} material={mats.leaf}>
            <icosahedronGeometry args={[r, 2]} />
          </mesh>
        ))}
      </group>
      {/* roof: water tank on a stand */}
      <mesh position={[HOME.x - 3, HOME.h + 1.5, HOME.z + 5]} material={mats.tank}>
        <cylinderGeometry args={[0.9, 0.9, 1.6, 14]} />
      </mesh>
      <mesh position={[HOME.x - 3, HOME.h + 0.35, HOME.z + 5]} material={mats.iron}>
        <boxGeometry args={[1.9, 0.7, 1.9]} />
      </mesh>
    </group>
  );
}

const HOME_BLOCKS: Block[] = [
  { x: HOME.x, z: HOME.z, w: HOME.w, d: HOME.d, h: HOME.h, kind: 3, color: [0.86, 0.76, 0.58], seed: 0.37 },
  { x: HOME.x + 3, z: HOME.z + 5, w: 3.2, d: 3.8, h: 2.8, y: HOME.h, kind: 4, color: [0.86, 0.76, 0.58], seed: 0.61 },
];
/** Keep the window's column and the entrance clear of balconies. */
const facadeSkip = (x: number, y: number, z: number) => Math.abs(x - HOME.front) < 0.6 && (Math.abs(z - WINDOW_POS.z) < 1.5 || (y < 4 && Math.abs(z - (HOME.z - 6)) < 2.5));

/* ---------- Chapter ---------- */

/** CH 03 — The City · "Origin". Descend into night Kolkata, drive the high street, then turn to the home and fly into its window. */
export default function City({ active }: ChapterProps) {
  const sample = useMemo(createSample, []);
  const blocksN = useTierValue({ high: 1, medium: 0.8, low: 0.5 });
  const rain = useTierValue({ high: 2200, medium: 1000, low: 0 });
  const traffic = useTierValue({ high: 64, medium: 44, low: 20 });
  const parkedCars = useTierValue({ high: 40, medium: 26, low: 12 });
  const buses = useTierValue({ high: 4, medium: 3, low: 1 });
  const walkers = useTierValue({ high: 90, medium: 60, low: 24 });
  const cyclists = useTierValue({ high: 18, medium: 12, low: 5 });
  const detail = useTierValue({ high: true, medium: true, low: false });

  const blocks = useMemo(
    () =>
      makeBlocks({
        extent: [-190, 190, -250, 250],
        density: 0.85 * blocksN + 0.1,
        houses: 0.4,
        skip: (x, z) => Math.abs(x - roadXAt(z)) < 13 || inPark(x, z, 3) || nearLandmark(x, z) || inHome(x, z, 5),
      }),
    [blocksN],
  );
  const allBlocks = useMemo(() => [...blocks, ...SKYLINE, ...HOME_BLOCKS], [blocks]);
  const streetBlocks = useMemo(() => [...blocks, ...HOME_BLOCKS], [blocks]);
  const lights = useTierValue({ high: 14000, medium: 9000, low: 4000 });
  const trees = useTierValue({ high: 1, medium: 0.8, low: 0.5 });
  const carpet = useRef(1);
  const carpetGroup = useRef<Group>(null);
  const veil = useRef<Mesh>(null);
  const veilMat = useMemo(() => new MeshBasicMaterial({ color: '#0B1020', transparent: true, depthTest: false, depthWrite: false, side: BackSide, fog: false }), []);
  useEffect(() => () => veilMat.dispose(), [veilMat]);

  useChapterEnv(active, '#070914', ['#0b0d1d', 30, 230]);

  const a = useMemo(() => new Vector3(), []);
  const b = useMemo(() => new Vector3(), []);
  const tmpA = useMemo(() => new Vector3(), []);
  const tmpB = useMemo(() => new Vector3(), []);
  const tmpM = useMemo(() => new Vector3(), []);
  const tmpN = useMemo(() => new Vector3(), []);
  const up = useMemo(() => new Vector3(0, 1, 0), []);
  // Where the camera stops in the road to face the home, and where it ends (just inside the glass).
  const VIEW = useMemo(() => new Vector3(roadXAt(HOME.z) - 1.2, 8.2, HOME.z + 2.5), []);
  const IN = useMemo(() => WINDOW_POS.clone().add(new Vector3(-0.32, 0, 0)), []);
  const LOOK = useMemo(() => WINDOW_POS.clone().add(new Vector3(4, -0.2, 0)), []);
  useChapterFrame('origin', active, (state, p) => {
    const t = state.clock.elapsedTime;
    const u = roadU(p);
    // Road pose: eye height of a tram top deck, gently easing in speed (no bobbing).
    const pos = ROAD.getPointAt(u);
    const ahead = ROAD.getPointAt(Math.min(1, u + 0.03));
    const tan = ROAD.getTangentAt(u);
    a.copy(pos).addScaledVector(up, 6.2 + Math.sin(p * 14) * 0.25).addScaledVector(tan, -2);
    b.copy(ahead).addScaledVector(up, 3.6);
    // Seamless handoff from the descent: start exactly where it ended (52 m above the light
    // carpet, looking down), keep sinking, tilt toward the horizon, then settle on the road.
    const e1 = smoothstep(0, 0.1, p);
    const e1s = e1 * e1 * (3 - 2 * e1);
    const e2 = smoothstep(0.07, 0.15, p);
    const H = DESCENT_END.height * K;
    const aerialPos = tmpA.set(C0.x + 0.494 * K, C0.y + H, C0.z + 0.603 * K).lerp(tmpM.set(C0.x, 22, C0.z + 18), e1s);
    const aerialTgt = tmpB.set(C0.x + 0.247 * K, H - 12 * K, C0.z - 3.6 * K).lerp(tmpN.set(C0.x, 2, C0.z - 40), e1s);
    sample.pos.copy(aerialPos).lerp(a, e2);
    sample.tgt.copy(aerialTgt).lerp(b, e2);
    const sw = 1 - e2;
    // Uniform reveal under a camera-locked veil while the light carpet crossfades out.
    const rv = smoothstep(0.0, 0.085, p);
    REVEAL.value = rv * rv * (3 - 2 * rv);
    carpet.current = 1 - smoothstep(0.03, 0.1, p);
    if (carpetGroup.current) carpetGroup.current.visible = carpet.current > 0.001;
    const bg = state.scene.background as Color | null;
    bg?.copy(BG_DESCENT).lerp(BG_CITY, e1);
    const fog = state.scene.fog as import('three').Fog | null;
    if (fog) {
      fog.color.copy(FOG_DESCENT).lerp(FOG_CITY, e1);
      fog.near = 320 * (1 - e1) + 38 * e1;
      fog.far = 900 * (1 - e1) + 290 * e1;
    }
    // Arrival: pull over opposite the home and turn to face it, then rise and glide into the lit window.
    const turn = smoothstep(0.83, 0.93, p);
    const push = smoothstep(0.905, 1, p);
    const pushE = push * push * (3 - 2 * push);
    if (turn > 0) {
      sample.pos.lerp(VIEW, turn);
      sample.tgt.lerp(WINDOW_POS, turn);
    }
    if (push > 0) {
      sample.pos.lerp(IN, pushE);
      sample.tgt.lerp(LOOK, smoothstep(0.9, 0.97, p));
    }
    sample.fov = 55 - 5 * e2 - turn * 5 - pushE * 10;
    sample.roll = (1 - turn) * (1 - sw) * -tan.x * 0.1 + sw * -0.0112;
    applyCamera(state.camera, sample, t, { near: 0.1, far: 700 + (1 - e1) * 600, life: 1 - push });
    if (veil.current) {
      veil.current.position.copy(state.camera.position);
      veil.current.visible = REVEAL.value < 0.999;
      veilMat.opacity = 1 - REVEAL.value;
      if (bg) veilMat.color.copy(bg);
    }
    fx.focus = sample.pos.distanceTo(sample.tgt) + 6;
    fx.focusRange = 18;
  });

  return (
    <group visible={active}>
      <ambientLight intensity={0.25} />
      <hemisphereLight args={['#3a4a70', '#3a2814', 0.9]} />
      <directionalLight position={[-80, 120, 60]} intensity={0.35} color="#9fb6ff" />
      <Ground />
      <CityField blocks={allBlocks} />
      <Roofs blocks={blocks} />
      {detail && <Facades blocks={streetBlocks} roadX={roadXAt} skip={facadeSkip} />}
      <Awnings blocks={blocks} roadX={roadXAt} />
      <Spires tops={SKY_TOPS} reveal={REVEAL} />
      <BroadcastTower position={[TOWER.x, 0, TOWER.z]} />
      <DomedHall position={[DOME.x, 0, DOME.z]} rotation={-Math.PI / 2} />
      <Verges road={ROAD} />
      <Trees road={ROAD} count={trees} skip={treeSkip} />
      <Park />
      <mesh ref={veil} material={veilMat} renderOrder={50} frustumCulled={false}>
        <sphereGeometry args={[2, 16, 12]} />
      </mesh>
      <group ref={carpetGroup}>
        <CityLights count={lights} y={0.5} extent={240} size={3 * K} opacity={carpet} seed={CITY_SEED} center={[C0.x, C0.z]} scale={K} renderOrder={100} />
      </group>
      <Road />
      <StreetFurniture road={ROAD} />
      <CityDetails blocks={blocks} />
      <TramWires />
      <Vehicles road={ROAD} moving={traffic} parked={parkedCars} buses={buses} />
      <People road={ROAD} walkers={walkers} cyclists={cyclists} />
      <StreetLamps />
      {rain > 0 && <Rain count={rain} />}
      <HomeBuilding />
      <ApartmentWindow />
    </group>
  );
}
