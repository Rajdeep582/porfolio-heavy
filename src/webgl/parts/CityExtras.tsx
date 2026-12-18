import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  IcosahedronGeometry,
  InstancedMesh,
  MeshLambertMaterial,
  MeshToonMaterial,
  MeshStandardMaterial,
  Object3D,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type CatmullRomCurve3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useActiveFrame } from '../chapterContext';
import { toonRamp } from './CityLife';
import type { Block } from './CityField';

/* Deterministic random so the city looks the same on every visit. */
function rng(seed: number) {
  let s = seed * 7919 + 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Park reserved in the block grid (no buildings inside). */
export const PARK = { x0: 26, x1: 70, z0: 58, z1: 122 };
export const inPark = (x: number, z: number, pad = 0) => x > PARK.x0 - pad && x < PARK.x1 + pad && z > PARK.z0 - pad && z < PARK.z1 + pad;

/**
 * Landmark skyline: stepped skyscrapers (setbacks) and slender towers, built as
 * extra stacked blocks so they share the city's lit-window shader.
 */
export function skylineBlocks(): (Block & { y: number })[] {
  const r = rng(31);
  const spots: [number, number][] = [
    [-46, 140], [52, 168], [-62, 60], [74, -10], [-40, -60], [48, -120], [-70, -150], [86, 96], [-96, 10], [-52, -214],
  ];
  const out: (Block & { y: number })[] = [];
  spots.forEach(([x, z], i) => {
    const slender = i % 3 === 2;
    let w = slender ? 7 + r() * 2 : 13 + r() * 5;
    let d = slender ? 7 + r() * 2 : 12 + r() * 5;
    let y = 0;
    const tiers = slender ? 1 : 3 + Math.floor(r() * 2);
    for (let k = 0; k < tiers; k++) {
      const h = slender ? 60 + r() * 30 : 16 + r() * 14 - k * 3;
      out.push({ x, z, w, d, h, y, kind: 0, color: i % 2 ? [0.3, 0.38, 0.48] : [0.62, 0.6, 0.56], seed: r() });
      y += h;
      w *= 0.74;
      d *= 0.74;
    }
  });
  return out;
}

/** Tops of the skyline (for spires + aviation beacons). */
export function skylineTops(blocks: (Block & { y: number })[]) {
  const tops = new Map<string, Vector3>();
  blocks.forEach((b) => {
    const k = `${b.x},${b.z}`;
    const top = b.y + b.h;
    if (!tops.has(k) || tops.get(k)!.y < top) tops.set(k, new Vector3(b.x, top, b.z));
  });
  return Array.from(tops.values());
}

/** Spires with blinking red aviation lights on every landmark tower. */
export function Spires({ tops, reveal }: { tops: Vector3[]; reveal?: { value: number } }) {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new CylinderGeometry(0.12, 0.35, 1, 6).translate(0, 0.5, 0), []);
  const mat = useMemo(() => new MeshStandardMaterial({ color: '#2a2f40', metalness: 0.8, roughness: 0.4 }), []);
  const beacon = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(tops.flatMap((t, i) => [t.x, t.y + 6 + (i % 3) * 2, t.z])), 3));
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
      uniforms: { uTime: { value: 0 }, uPx: { value: Math.min(2, window.devicePixelRatio) }, uReveal: reveal ?? { value: 1 } },
      vertexShader: `uniform float uTime; uniform float uPx; varying float vOn;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          vOn = step(0.55, fract(uTime * 0.6 + position.x * 0.013));
          gl_PointSize = clamp(260.0 / -mv.z, 2.0, 22.0) * uPx; }`,
      fragmentShader: `uniform float uReveal; varying float vOn; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.12, 0.1) * exp(-d * d * 22.0) * (0.15 + vOn * 2.2) * uReveal, 1.0); }`,
    });
    return { g, m };
  }, [tops, reveal]);
  useLayoutEffect(() => {
    const o = new Object3D();
    tops.forEach((t, i) => {
      o.position.copy(t);
      o.scale.set(1, 6 + (i % 3) * 2, 1);
      o.updateMatrix();
      ref.current?.setMatrixAt(i, o.matrix);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [tops]);
  useEffect(() => () => (geo.dispose(), mat.dispose(), beacon.g.dispose(), beacon.m.dispose()), [geo, mat, beacon]);
  useActiveFrame((_, dt) => (beacon.m.uniforms.uTime.value += dt));
  return (
    <>
      <instancedMesh ref={ref} args={[geo, mat, tops.length]} frustumCulled={false} />
      <points geometry={beacon.g} material={beacon.m} frustumCulled={false} />
    </>
  );
}

/** A slender broadcast tower with an observation pod — the skyline's landmark. */
export function BroadcastTower({ position }: { position: [number, number, number] }) {
  const ring = useRef<InstancedMesh>(null);
  const shaft = useMemo(() => new MeshStandardMaterial({ color: '#1a1e2b', metalness: 0.6, roughness: 0.45, emissive: new Color('#0c1222') }), []);
  const glow = useMemo(() => new MeshStandardMaterial({ color: '#0d1020', emissive: new Color('#7fdcff').multiplyScalar(0.9), toneMapped: false }), []);
  const lampGeo = useMemo(() => new SphereGeometry(0.35, 6, 6), []);
  useLayoutEffect(() => {
    const o = new Object3D();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      o.position.set(Math.cos(a) * 6.2, 66, Math.sin(a) * 6.2);
      o.updateMatrix();
      ring.current?.setMatrixAt(i, o.matrix);
    }
    if (ring.current) ring.current.instanceMatrix.needsUpdate = true;
  }, []);
  useEffect(() => () => (shaft.dispose(), glow.dispose(), lampGeo.dispose()), [shaft, glow, lampGeo]);
  return (
    <group position={position}>
      <mesh position={[0, 4, 0]} material={shaft}>
        <cylinderGeometry args={[5, 6.5, 8, 16]} />
      </mesh>
      <mesh position={[0, 40, 0]} material={shaft}>
        <cylinderGeometry args={[1.1, 2.4, 72, 12]} />
      </mesh>
      <mesh position={[0, 64, 0]} material={shaft}>
        <cylinderGeometry args={[6, 3.5, 4, 20]} />
      </mesh>
      <mesh position={[0, 67.2, 0]} material={glow}>
        <cylinderGeometry args={[6.05, 6.05, 1.4, 24, 1, true]} />
      </mesh>
      <mesh position={[0, 69.5, 0]} material={shaft}>
        <cylinderGeometry args={[4.2, 6, 3, 20]} />
      </mesh>
      <mesh position={[0, 84, 0]} material={shaft}>
        <cylinderGeometry args={[0.18, 0.6, 26, 6]} />
      </mesh>
      <instancedMesh ref={ring} args={[lampGeo, glow, 24]} />
    </group>
  );
}

/** Floodlit domed heritage building (colonial-era landmark feel). */
export function DomedHall({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  const stone = useMemo(() => new MeshStandardMaterial({ color: '#cfc6b2', roughness: 0.85, emissive: new Color('#3a2c18').multiplyScalar(0.9) }), []);
  const dome = useMemo(() => new MeshStandardMaterial({ color: '#e6dfcf', roughness: 0.6, emissive: new Color('#5a4424') }), []);
  const glowMat = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        toneMapped: false,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `varying vec2 vUv; void main(){ float d = length(vUv - vec2(0.5, 0.0)); gl_FragColor = vec4(vec3(1.0, 0.75, 0.45) * exp(-d * d * 6.0) * 0.5, 1.0); }`,
      }),
    [],
  );
  useEffect(() => () => (stone.dispose(), dome.dispose(), glowMat.dispose()), [stone, dome, glowMat]);
  const cols = useMemo(() => Array.from({ length: 10 }, (_, i) => -11.25 + i * 2.5), []);
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh position={[0, 0.6, 0]} material={stone}>
        <boxGeometry args={[34, 1.2, 24]} />
      </mesh>
      <mesh position={[0, 5.2, 0]} material={stone}>
        <boxGeometry args={[30, 8, 20]} />
      </mesh>
      {cols.map((x) => (
        <mesh key={x} position={[x, 5, 10.6]} material={stone}>
          <cylinderGeometry args={[0.45, 0.5, 8, 8]} />
        </mesh>
      ))}
      <mesh position={[0, 11, 0]} material={stone}>
        <cylinderGeometry args={[6.5, 7, 4, 24]} />
      </mesh>
      <mesh position={[0, 13, 0]} material={dome}>
        <sphereGeometry args={[6.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
      </mesh>
      <mesh position={[0, 20.3, 0]} material={dome}>
        <cylinderGeometry args={[0.5, 0.9, 2, 10]} />
      </mesh>
      {[-13, 13].map((x) => (
        <group key={x} position={[x, 0, 8]}>
          <mesh position={[0, 6, 0]} material={stone}>
            <cylinderGeometry args={[1.4, 1.6, 12, 12]} />
          </mesh>
          <mesh position={[0, 13, 0]} material={dome}>
            <sphereGeometry args={[1.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
        </group>
      ))}
      {/* floodlight wash */}
      <mesh position={[0, 9, 13]} material={glowMat}>
        <planeGeometry args={[46, 24]} />
      </mesh>
    </group>
  );
}

/** Ribbons along the road: kerbs, paved footpaths with lamp pools, grass verges. */
export function Verges({ road }: { road: CatmullRomCurve3 }) {
  const geo = useMemo(() => {
    const n = 700;
    const len = road.getLength();
    // [inner, outer, kind] bands each side: 0 kerb · 1 pavement · 2 grass
    const bands: [number, number, number][] = [
      [4.5, 4.78, 0],
      [4.78, 8.2, 1],
      [8.2, 12.5, 2],
    ];
    const pos: number[] = [];
    const so: number[] = [];
    const kind: number[] = [];
    const idx: number[] = [];
    const up = new Vector3(0, 1, 0);
    const side = new Vector3();
    let base = 0;
    for (const sgn of [-1, 1])
      for (const [a, b, k] of bands) {
        for (let i = 0; i <= n; i++) {
          const u = i / n;
          const p = road.getPointAt(u);
          side.crossVectors(road.getTangentAt(u), up).normalize();
          const y = k === 0 ? 0.18 : k === 1 ? 0.15 : 0.06;
          pos.push(p.x + side.x * a * sgn, y, p.z + side.z * a * sgn, p.x + side.x * b * sgn, y, p.z + side.z * b * sgn);
          so.push(u * len, a * sgn, u * len, b * sgn);
          kind.push(k, k);
          if (i < n) idx.push(base + i * 2, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2 + 2);
        }
        base += (n + 1) * 2;
      }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aSO', new BufferAttribute(new Float32Array(so), 2));
    g.setAttribute('aKind', new BufferAttribute(new Float32Array(kind), 1));
    g.setIndex(idx);
    return g;
  }, [road]);
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        side: DoubleSide,
        fog: true,
        uniforms: { fogColor: { value: new Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 }, fogDensity: { value: 0 } },
        vertexShader: `attribute vec2 aSO; attribute float aKind; varying vec2 vSO; varying float vK;
          #include <fog_pars_vertex>
          void main(){ vSO = aSO; vK = aKind; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
          }`,
        fragmentShader: `varying vec2 vSO; varying float vK;
          #include <fog_pars_fragment>
          float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
          void main(){
            float s = vSO.x; float x = vSO.y; float ax = abs(x);
            vec3 col;
            if (vK < 0.5) {
              col = vec3(0.11, 0.105, 0.1) * (0.8 + 0.3 * vn(vec2(s * 2.0, x)));
            } else if (vK < 1.5) {
              // Square paving slabs with joints, some cracked / darker, wet sheen.
              vec2 t = vec2(s, ax) / 0.9;
              vec2 f = abs(fract(t) - 0.5);
              float joint = smoothstep(0.47, 0.5, max(f.x, f.y));
              float tone = 0.75 + 0.45 * h21(floor(t));
              col = vec3(0.06, 0.057, 0.054) * tone * (1.0 - joint * 0.55);
              col *= mix(1.0, 0.6, smoothstep(0.6, 0.72, vn(vec2(s, ax) * 0.4 + 7.0)));
            } else {
              col = vec3(0.012, 0.03, 0.016) * (0.6 + 0.6 * vn(vec2(s, ax) * 1.3));
            }
            // Lamp pools (lamps every 9 m, bulbs 5.65 m out).
            float ds = (fract(s / 9.0 + 0.5) - 0.5) * 9.0;
            float dx = ax - 5.65;
            float pool = exp(-(ds * ds + dx * dx) / 12.0);
            col += vec3(1.0, 0.6, 0.24) * pool * (vK > 1.5 ? 0.08 : 0.26);
            // Shop light spilling onto the outer pavement.
            col += vec3(1.0, 0.8, 0.55) * 0.025 * smoothstep(6.0, 8.2, ax) * step(vK, 1.5) * step(0.35, h21(vec2(floor(s / 4.6), sign(x))));
            gl_FragColor = vec4(col, 1.0);
            #include <fog_fragment>
          }`,
      }),
    [],
  );
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  return <mesh geometry={geo} material={mat} />;
}

type TreeSpot = { x: number; z: number; s: number; kind: 0 | 1 };

/** Broadleaf canopy: several jittered blobs merged into one lumpy crown. */
function crownGeometry() {
  const r = rng(101);
  const parts = [
    [0, 0, 0, 1],
    [0.55, -0.15, 0.2, 0.72],
    [-0.5, -0.1, -0.25, 0.75],
    [0.1, 0.45, -0.1, 0.7],
    [-0.15, -0.2, 0.55, 0.65],
    [0.2, -0.25, -0.55, 0.62],
  ].map(([x, y, z, s]) => {
    // Smooth, puffy blobs (animated-film foliage), only a touch of irregularity.
    const g = new IcosahedronGeometry(s, 3).toNonIndexed();
    const pos = g.getAttribute('position');
    const k = 0.95 + r() * 0.1;
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) * k + x, pos.getY(i) * k * 0.92 + y, pos.getZ(i) * k + z);
    return g;
  });
  const g = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  g.computeVertexNormals();
  return g;
}
/** Conifer: three stacked cones. */
function coniferGeometry() {
  const parts = [
    new ConeGeometry(1, 0.55, 8).translate(0, 0.3, 0),
    new ConeGeometry(0.78, 0.5, 8).translate(0, 0.62, 0),
    new ConeGeometry(0.52, 0.45, 8).translate(0, 0.9, 0),
  ].map((g) => g.toNonIndexed());
  const g = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  g.computeVertexNormals();
  return g;
}
/** Gentle wind: canopy vertices sway with height, phase varies per tree position. */
function withWind<M extends MeshLambertMaterial | MeshToonMaterial>(m: M, time: { value: number }): M {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
          float ph = ip.x * 0.37 + ip.z * 0.21;
          float h = max(position.y + 0.6, 0.0);
          transformed.x += sin(uWind * 1.3 + ph) * 0.06 * h;
          transformed.z += cos(uWind * 1.1 + ph * 1.3) * 0.05 * h;
        #endif`,
      );
  };
  m.customProgramCacheKey = () => 'tree-wind';
  return m;
}

/** Street trees on both pavements + a park grove. Two canopy shapes, slight sway. */
export function Trees({ road, count = 1, skip }: { road: CatmullRomCurve3; count?: number; skip?: (x: number, z: number) => boolean }) {
  const spots = useMemo<TreeSpot[]>(() => {
    const r = rng(5);
    const out: TreeSpot[] = [];
    const len = road.getLength();
    const up = new Vector3(0, 1, 0);
    const side = new Vector3();
    const step = 8 / Math.max(0.4, count);
    for (let s = 4; s < len; s += step) {
      const u = s / len;
      const p = road.getPointAt(u);
      side.crossVectors(road.getTangentAt(u), up).normalize();
      for (const sgn of [-1, 1]) {
        if (r() < 0.12) continue;
        const off = 7.2 + r() * 0.8;
        const x = p.x + side.x * off * sgn;
        const z = p.z + side.z * off * sgn;
        if (skip?.(x, z)) continue;
        out.push({ x, z, s: 0.85 + r() * 0.5, kind: r() < 0.88 ? 0 : 1 });
      }
    }
    const grove = Math.round(70 * count);
    for (let i = 0; i < grove; i++) {
      const x = PARK.x0 + 3 + r() * (PARK.x1 - PARK.x0 - 6);
      const z = PARK.z0 + 3 + r() * (PARK.z1 - PARK.z0 - 6);
      if (Math.abs(x - (PARK.x0 + PARK.x1) / 2) < 2.5) continue; // central path
      out.push({ x, z, s: 0.9 + r() * 0.9, kind: r() < 0.55 ? 0 : 1 });
    }
    return out;
  }, [road, count, skip]);

  const trunks = useRef<InstancedMesh>(null);
  const round = useRef<InstancedMesh>(null);
  const cone = useRef<InstancedMesh>(null);
  const geos = useMemo(
    () => ({
      trunk: new CylinderGeometry(0.16, 0.26, 1, 6).translate(0, 0.5, 0),
      round: crownGeometry(),
      cone: coniferGeometry(),
    }),
    [],
  );
  const wind = useMemo(() => ({ value: 0 }), []);
  const ramp = useMemo(toonRamp, []);
  const mats = useMemo(
    () => ({
      bark: new MeshLambertMaterial({ color: '#2a1d14' }),
      leaf: withWind(new MeshLambertMaterial({ color: '#ffffff', emissive: new Color('#0a0904') }), wind),
    }),
    [wind, ramp],
  );
  useActiveFrame((_, dt) => (wind.value += dt));
  const counts = useMemo(() => ({ round: spots.filter((t) => t.kind === 0).length, cone: spots.filter((t) => t.kind === 1).length }), [spots]);
  useLayoutEffect(() => {
    const o = new Object3D();
    const c = new Color();
    const r = rng(9);
    let ri = 0;
    let ci = 0;
    spots.forEach((t, i) => {
      const trunkH = (t.kind === 0 ? 2.2 : 1.4) * t.s;
      o.position.set(t.x, 0, t.z);
      o.rotation.set(0, r() * 6.28, 0);
      o.scale.set(t.s, trunkH, t.s);
      o.updateMatrix();
      trunks.current?.setMatrixAt(i, o.matrix);
      c.setHSL(0.24 + r() * 0.1, 0.32 + r() * 0.2, 0.075 + r() * 0.05);
      if (t.kind === 0) {
        o.position.set(t.x, trunkH + 1.6 * t.s, t.z);
        o.scale.set(2.1 * t.s, 1.8 * t.s, 2.1 * t.s);
        o.updateMatrix();
        round.current?.setMatrixAt(ri, o.matrix);
        round.current?.setColorAt(ri, c);
        ri++;
      } else {
        o.position.set(t.x, trunkH * 0.8, t.z);
        o.scale.set(1.7 * t.s, 5.0 * t.s, 1.7 * t.s);
        o.updateMatrix();
        cone.current?.setMatrixAt(ci, o.matrix);
        cone.current?.setColorAt(ci, c.offsetHSL(0.02, 0, -0.03));
        ci++;
      }
    });
    for (const m of [trunks.current, round.current, cone.current]) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }, [spots]);
  useEffect(() => () => (Object.values(geos).forEach((g) => g.dispose()), Object.values(mats).forEach((m) => m.dispose())), [geos, mats]);
  return (
    <>
      <instancedMesh ref={trunks} args={[geos.trunk, mats.bark, spots.length]} frustumCulled={false} />
      <instancedMesh ref={round} args={[geos.round, mats.leaf, Math.max(1, counts.round)]} frustumCulled={false} />
      <instancedMesh ref={cone} args={[geos.cone, mats.leaf, Math.max(1, counts.cone)]} frustumCulled={false} />
    </>
  );
}

/** The park: lawn, a lit footpath, rocks and a small pond reflecting the sky. */
export function Park() {
  const rocks = useRef<InstancedMesh>(null);
  const rockGeo = useMemo(() => new DodecahedronGeometry(1, 0), []);
  const rockMat = useMemo(() => new MeshLambertMaterial({ color: '#3b3a3e', flatShading: true }), []);
  const lawn = useMemo(() => new MeshLambertMaterial({ color: '#0d2412', emissive: new Color('#06100a') }), []);
  const pathMat = useMemo(() => new MeshLambertMaterial({ color: '#4a4236', emissive: new Color('#2a1d0c') }), []);
  const pond = useMemo(() => new MeshStandardMaterial({ color: '#0a1830', metalness: 0.9, roughness: 0.15, emissive: new Color('#0a1a33') }), []);
  const N = 26;
  useLayoutEffect(() => {
    const r = rng(17);
    const o = new Object3D();
    for (let i = 0; i < N; i++) {
      const edge = r() < 0.6;
      const x = edge ? (r() < 0.5 ? PARK.x0 + 1.5 : PARK.x1 - 1.5) + (r() - 0.5) * 2 : PARK.x0 + 6 + r() * (PARK.x1 - PARK.x0 - 12);
      const z = PARK.z0 + 2 + r() * (PARK.z1 - PARK.z0 - 4);
      const s = 0.4 + r() * 1.1;
      o.position.set(x, s * 0.35, z);
      o.rotation.set(r() * 3, r() * 3, r() * 3);
      o.scale.set(s * (1 + r() * 0.6), s * 0.7, s);
      o.updateMatrix();
      rocks.current?.setMatrixAt(i, o.matrix);
    }
    if (rocks.current) rocks.current.instanceMatrix.needsUpdate = true;
  }, []);
  useEffect(() => () => (rockGeo.dispose(), rockMat.dispose(), lawn.dispose(), pathMat.dispose(), pond.dispose()), [rockGeo, rockMat, lawn, pathMat, pond]);
  const cx = (PARK.x0 + PARK.x1) / 2;
  const cz = (PARK.z0 + PARK.z1) / 2;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.04, cz]} material={lawn}>
        <planeGeometry args={[PARK.x1 - PARK.x0, PARK.z1 - PARK.z0]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.07, cz]} material={pathMat}>
        <planeGeometry args={[3, PARK.z1 - PARK.z0]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx + 10, 0.08, cz - 12]} material={pond}>
        <circleGeometry args={[6, 32]} />
      </mesh>
      <instancedMesh ref={rocks} args={[rockGeo, rockMat, N]} frustumCulled={false} />
    </group>
  );
}
