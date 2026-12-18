import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  BufferAttribute,
  CapsuleGeometry,
  DataTexture,
  MeshToonMaterial,
  NearestFilter,
  RGBAFormat,
  BufferGeometry,
  Color,
  CylinderGeometry,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  ShaderChunk,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type CatmullRomCurve3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useActiveFrame } from '../chapterContext';

/* ---------- helpers ---------- */

/**
 * Arc-length lookup table for a road curve. getPointAt/getTangentAt do an arc-length search
 * per call; with ~200 movers that was hundreds of searches every frame. The table makes it a lerp.
 */
const LUTS = new WeakMap<CatmullRomCurve3, { n: number; p: Float32Array; t: Float32Array }>();
function lut(road: CatmullRomCurve3) {
  let l = LUTS.get(road);
  if (!l) {
    const n = 4096;
    const p = new Float32Array((n + 1) * 3);
    const t = new Float32Array((n + 1) * 3);
    const v = new Vector3();
    for (let i = 0; i <= n; i++) {
      road.getPointAt(i / n, v).toArray(p, i * 3);
      road.getTangentAt(i / n, v).toArray(t, i * 3);
    }
    l = { n, p, t };
    LUTS.set(road, l);
  }
  return l;
}
function sampleRoad(road: CatmullRomCurve3, u: number, outP: Vector3, outT: Vector3) {
  const { n, p, t } = lut(road);
  const f = Math.min(n - 1e-6, Math.max(0, u * n));
  const i = Math.floor(f);
  const k = f - i;
  const a = i * 3;
  const b = a + 3;
  outP.set(p[a] + (p[b] - p[a]) * k, p[a + 1] + (p[b + 1] - p[a + 1]) * k, p[a + 2] + (p[b + 2] - p[a + 2]) * k);
  outT.set(t[a] + (t[b] - t[a]) * k, t[a + 1] + (t[b + 1] - t[a + 1]) * k, t[a + 2] + (t[b + 2] - t[a + 2]) * k).normalize();
}

function rng(seed: number) {
  let s = seed * 7919 + 3;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
/** Paint a geometry with one vertex colour (so merged parts keep their own shade). */
function paint<T extends BufferGeometry>(g: T, c: Color | string): T {
  const col = new Color(c);
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([col.r, col.g, col.b], i * 3);
  g.setAttribute('color', new BufferAttribute(arr, 3));
  return g;
}
const nonIndexed = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g);
function merge(parts: BufferGeometry[]) {
  const g = mergeGeometries(parts.map((p) => nonIndexed(p)), false)!;
  parts.forEach((p) => p.dispose());
  g.computeVertexNormals();
  return g;
}

/** 3-step toon ramp (animated-film look). */
export function toonRamp() {
  const t = new DataTexture(new Uint8Array([70, 70, 70, 255, 160, 160, 160, 255, 255, 255, 255, 255]), 3, 1, RGBAFormat);
  t.minFilter = NearestFilter;
  t.magFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** Walk cycle in the vertex shader: legs swing from the hip, arms counter-swing (per-person phase). */
function withWalk(m: MeshToonMaterial, time: { value: number }) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.uniforms.uWalk = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWalk;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3][0] * 1.7 + instanceMatrix[3][2] * 0.9;
          float sw = sin(uWalk * 7.0 + ph);
          float side = sign(position.x);
          if (position.y < 0.8 && abs(position.x) < 0.2) {
            float a = sw * 0.45 * side;
            transformed.z += (0.8 - position.y) * sin(a);
            transformed.y += (0.8 - position.y) * (1.0 - cos(a)) * 0.5;
          } else if (abs(position.x) > 0.23 && position.y > 0.84 && position.y < 1.45) {
            float a = -sw * 0.4 * side;
            transformed.z += (1.38 - position.y) * sin(a);
          }
        #endif`,
      );
  };
  m.customProgramCacheKey = () => 'tint-white-walk';
  return m;
}

/** Instance colour tints only the white-painted parts (paint, clothes) — glass, tyres, skin keep their own colour. */
function tintWhiteOnly<M extends MeshStandardMaterial | MeshToonMaterial>(m: M): M {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <color_vertex>',
      ShaderChunk.color_vertex.replace('vColor.xyz *= instanceColor.xyz;', 'if (min(color.r, min(color.g, color.b)) > 0.99) vColor.xyz *= instanceColor.xyz;'),
    );
  };
  m.customProgramCacheKey = () => 'tint-white-only';
  return m;
}

/* ---------- geometries ---------- */

function carGeometry() {
  const white = '#ffffff';
  const glass = '#0a0f18';
  const tyre = '#0b0b0d';
  return merge([
    paint(new BoxGeometry(1.8, 0.62, 4.2).translate(0, 0.6, 0), white),
    paint(new BoxGeometry(1.56, 0.56, 2.2).translate(0, 1.18, -0.2), glass),
    paint(new BoxGeometry(1.6, 0.08, 2.0).translate(0, 1.48, -0.2), white),
    ...[
      [-0.86, 1.35],
      [0.86, 1.35],
      [-0.86, -1.35],
      [0.86, -1.35],
    ].map(([x, z]) => paint(new CylinderGeometry(0.34, 0.34, 0.24, 10).rotateZ(Math.PI / 2).translate(x, 0.34, z), tyre)),
  ]);
}
function busGeometry() {
  return merge([
    paint(new BoxGeometry(2.4, 2.2, 10).translate(0, 1.55, 0), '#ffffff'),
    paint(new BoxGeometry(2.42, 0.8, 9.2).translate(0, 2.0, 0.2), '#0a0f18'),
    ...[-3.4, 3.4].flatMap((z) => [-1.1, 1.1].map((x) => paint(new CylinderGeometry(0.48, 0.48, 0.3, 10).rotateZ(Math.PI / 2).translate(x, 0.48, z), '#0b0b0d'))),
  ]);
}
/** Head/tail light pairs in car-local space (front = +z). */
function lightsGeometry(len: number, w: number, y: number, front: boolean) {
  const z = (front ? 1 : -1) * (len / 2 + 0.02);
  return merge([new BoxGeometry(0.34, 0.16, 0.06).translate(-w, y, z), new BoxGeometry(0.34, 0.16, 0.06).translate(w, y, z)]);
}
/** Soft, rounded animated-film figure: capsule body, big round head, simple hair. Legs/arms swing in the shader. */
function personGeometry() {
  return merge([
    paint(new CapsuleGeometry(0.21, 0.34, 6, 12).translate(0, 1.21, 0), '#ffffff'), // torso (clothes tint)
    paint(new CapsuleGeometry(0.075, 0.5, 4, 8).translate(-0.1, 0.48, 0), '#2b2f3a'), // legs
    paint(new CapsuleGeometry(0.075, 0.5, 4, 8).translate(0.1, 0.48, 0), '#2b2f3a'),
    paint(new SphereGeometry(0.09, 8, 6).scale(1, 0.7, 1.5).translate(-0.1, 0.07, 0.04), '#18181c'), // shoes
    paint(new SphereGeometry(0.09, 8, 6).scale(1, 0.7, 1.5).translate(0.1, 0.07, 0.04), '#18181c'),
    paint(new CapsuleGeometry(0.06, 0.4, 4, 8).translate(-0.29, 1.12, 0), '#ffffff'), // arms (sleeves)
    paint(new CapsuleGeometry(0.06, 0.4, 4, 8).translate(0.29, 1.12, 0), '#ffffff'),
    paint(new SphereGeometry(0.21, 16, 12).translate(0, 1.76, 0), '#c98e6a'), // head (skin)
    paint(new SphereGeometry(0.222, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateX(-0.25).translate(0, 1.78, -0.02), '#20160f'), // hair
  ]);
}
function bikeGeometry() {
  const metal = '#3a3f4a';
  return merge([
    paint(new TorusGeometry(0.33, 0.035, 6, 18).rotateY(Math.PI / 2).translate(0, 0.36, 0.55), '#101012'),
    paint(new TorusGeometry(0.33, 0.035, 6, 18).rotateY(Math.PI / 2).translate(0, 0.36, -0.55), '#101012'),
    paint(new BoxGeometry(0.05, 0.05, 1.05).translate(0, 0.62, 0), metal),
    paint(new BoxGeometry(0.05, 0.5, 0.05).translate(0, 0.62, -0.25).rotateX(0.3), metal),
    paint(new BoxGeometry(0.05, 0.55, 0.05).translate(0, 0.62, 0.5).rotateX(-0.25), metal),
    paint(new BoxGeometry(0.5, 0.04, 0.04).translate(0, 0.98, 0.42), metal),
    paint(new BoxGeometry(0.16, 0.05, 0.26).translate(0, 0.9, -0.3), '#151515'),
    // rider (seated), same rounded style
    paint(new CapsuleGeometry(0.19, 0.32, 6, 12).rotateX(0.3).translate(0, 1.3, -0.1), '#ffffff'),
    paint(new CapsuleGeometry(0.07, 0.5, 4, 8).rotateX(-0.6).translate(-0.12, 0.8, 0.0), '#2b2f3a'),
    paint(new CapsuleGeometry(0.07, 0.5, 4, 8).rotateX(0.5).translate(0.12, 0.8, -0.05), '#2b2f3a'),
    paint(new CapsuleGeometry(0.055, 0.42, 4, 8).rotateX(1.0).translate(-0.24, 1.25, 0.2), '#ffffff'),
    paint(new CapsuleGeometry(0.055, 0.42, 4, 8).rotateX(1.0).translate(0.24, 1.25, 0.2), '#ffffff'),
    paint(new SphereGeometry(0.19, 14, 10).translate(0, 1.78, 0.05), '#c98e6a'),
    paint(new SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateX(-0.25).translate(0, 1.8, 0.03), '#20160f'),
  ]);
}

const CAR_COLORS = ['#f2c230', '#f2c230', '#f2c230', '#e9e9ec', '#1a1c22', '#8a1c22', '#2b4a7a', '#9aa0a8', '#f2c230', '#e9e9ec'];
const CLOTHES = ['#c9473d', '#2f5d9a', '#e6dccb', '#3d6b44', '#d9a23a', '#6b3f7a', '#1e1f24', '#b8b8c0', '#e07a2e', '#4aa3a0'];

type Mover = { u: number; v: number; dir: 1 | -1; off: number; kind: number; phase: number };

/** Moving traffic (yellow taxis, cars, buses) with head/tail lights, plus cars parked at the kerb. */
export function Vehicles({ road, moving = 60, parked = 34, buses = 3 }: { road: CatmullRomCurve3; moving?: number; parked?: number; buses?: number }) {
  const body = useRef<InstancedMesh>(null);
  const heads = useRef<InstancedMesh>(null);
  const tails = useRef<InstancedMesh>(null);
  const bus = useRef<InstancedMesh>(null);
  const busHeads = useRef<InstancedMesh>(null);
  const busTails = useRef<InstancedMesh>(null);
  const geo = useMemo(
    () => ({ car: carGeometry(), bus: busGeometry(), head: lightsGeometry(4.2, 0.62, 0.66, true), tail: lightsGeometry(4.2, 0.62, 0.7, false), busHead: lightsGeometry(10, 0.9, 0.9, true), busTail: lightsGeometry(10, 0.9, 0.9, false) }),
    [],
  );
  const mat = useMemo(
    () => ({
      paint: tintWhiteOnly(new MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.35, emissive: new Color('#120d06') })),
      head: new MeshBasicMaterial({ color: new Color('#fff3d6').multiplyScalar(3), toneMapped: false }),
      tail: new MeshBasicMaterial({ color: new Color('#ff2a1f').multiplyScalar(2.4), toneMapped: false }),
    }),
    [],
  );
  const total = moving + parked;
  const movers = useMemo<Mover[]>(() => {
    const r = rng(23);
    const out: Mover[] = [];
    for (let i = 0; i < moving; i++) {
      const dir = (i % 2 ? 1 : -1) as 1 | -1;
      out.push({ u: r(), v: 0.006 + r() * 0.006, dir, off: dir * (1.15 + (r() < 0.5 ? 0 : 1.9)), kind: 0, phase: r() });
    }
    return out;
  }, [moving]);
  const busMovers = useMemo<Mover[]>(() => {
    const r = rng(41);
    return Array.from({ length: buses }, (_, i) => {
      const dir = (i % 2 ? 1 : -1) as 1 | -1;
      return { u: r(), v: 0.004 + r() * 0.002, dir, off: dir * 2.1, kind: 1, phase: 0 };
    });
  }, [buses]);
  const o = useMemo(() => new Object3D(), []);
  const side = useMemo(() => new Vector3(), []);
  const up = useMemo(() => new Vector3(0, 1, 0), []);

  const p = useMemo(() => new Vector3(), []);
  const t = useMemo(() => new Vector3(), []);
  const place = (u: number, off: number, dir: number, y = 0) => {
    sampleRoad(road, u, p, t);
    side.crossVectors(t, up).normalize();
    o.position.copy(p).addScaledVector(side, off);
    o.position.y = y;
    o.lookAt(o.position.x + t.x * dir, y, o.position.z + t.z * dir);
    o.updateMatrix();
  };

  // Colours + parked cars (static).
  useLayoutEffect(() => {
    const r = rng(7);
    const c = new Color();
    for (let i = 0; i < total; i++) body.current?.setColorAt(i, c.set(CAR_COLORS[Math.floor(r() * CAR_COLORS.length)]));
    if (body.current?.instanceColor) body.current.instanceColor.needsUpdate = true;
    for (let i = 0; i < buses; i++) bus.current?.setColorAt(i, c.set(i % 2 ? '#d9b02c' : '#2d5fa0'));
    if (bus.current?.instanceColor) bus.current.instanceColor.needsUpdate = true;
    for (let i = 0; i < parked; i++) {
      const u = 0.03 + r() * 0.94;
      const sgn = r() < 0.5 ? -1 : 1;
      place(u, sgn * 3.6, r() < 0.5 ? 1 : -1);
      for (const m of [body.current, heads.current, tails.current]) m?.setMatrixAt(moving + i, o.matrix);
    }
    // Parked cars: lights off (scale the light boxes away).
    o.scale.setScalar(0.0001);
    o.updateMatrix();
    for (let i = 0; i < parked; i++) {
      heads.current?.setMatrixAt(moving + i, o.matrix);
      tails.current?.setMatrixAt(moving + i, o.matrix);
    }
    o.scale.setScalar(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total]);

  useActiveFrame((_, dt) => {
    const d = Math.min(dt, 0.05);
    movers.forEach((m, i) => {
      m.u = (((m.u + m.v * d * m.dir) % 1) + 1) % 1;
      place(m.u, m.off, m.dir);
      body.current?.setMatrixAt(i, o.matrix);
      heads.current?.setMatrixAt(i, o.matrix);
      tails.current?.setMatrixAt(i, o.matrix);
    });
    busMovers.forEach((m, i) => {
      m.u = (((m.u + m.v * d * m.dir) % 1) + 1) % 1;
      place(m.u, m.off, m.dir);
      bus.current?.setMatrixAt(i, o.matrix);
      busHeads.current?.setMatrixAt(i, o.matrix);
      busTails.current?.setMatrixAt(i, o.matrix);
    });
    for (const m of [body.current, heads.current, tails.current, bus.current, busHeads.current, busTails.current]) if (m) m.instanceMatrix.needsUpdate = true;
  });
  useEffect(() => () => (Object.values(geo).forEach((g) => g.dispose()), Object.values(mat).forEach((m) => m.dispose())), [geo, mat]);
  return (
    <>
      <instancedMesh ref={body} args={[geo.car, mat.paint, total]} frustumCulled={false} />
      <instancedMesh ref={heads} args={[geo.head, mat.head, total]} frustumCulled={false} />
      <instancedMesh ref={tails} args={[geo.tail, mat.tail, total]} frustumCulled={false} />
      {buses > 0 && (
        <>
          <instancedMesh ref={bus} args={[geo.bus, mat.paint, buses]} frustumCulled={false} />
          <instancedMesh ref={busHeads} args={[geo.busHead, mat.head, buses]} frustumCulled={false} />
          <instancedMesh ref={busTails} args={[geo.busTail, mat.tail, buses]} frustumCulled={false} />
        </>
      )}
    </>
  );
}

/** People walking both pavements (with a slight step bob) and cyclists by the kerb. */
export function People({ road, walkers = 70, cyclists = 14 }: { road: CatmullRomCurve3; walkers?: number; cyclists?: number }) {
  const people = useRef<InstancedMesh>(null);
  const bikes = useRef<InstancedMesh>(null);
  const geo = useMemo(() => ({ person: personGeometry(), bike: bikeGeometry() }), []);
  const walkT = useMemo(() => ({ value: 0 }), []);
  const ramp = useMemo(toonRamp, []);
  const mat = useMemo(() => withWalk(tintWhiteOnly(new MeshToonMaterial({ vertexColors: true, gradientMap: ramp, emissive: new Color('#1a1008') })), walkT), [ramp, walkT]);
  const bikeMat = useMemo(() => tintWhiteOnly(new MeshToonMaterial({ vertexColors: true, gradientMap: ramp, emissive: new Color('#1a1008') })), [ramp]);
  const len = useMemo(() => road.getLength(), [road]);
  const walk = useMemo<Mover[]>(() => {
    const r = rng(61);
    return Array.from({ length: walkers }, () => {
      const dir = (r() < 0.5 ? 1 : -1) as 1 | -1;
      const sgn = r() < 0.5 ? -1 : 1;
      return { u: r(), v: (1.1 + r() * 0.5) / len, dir, off: sgn * (5.4 + r() * 2.4), kind: Math.floor(r() * CLOTHES.length), phase: r() * 10 };
    });
  }, [walkers, len]);
  const ride = useMemo<Mover[]>(() => {
    const r = rng(83);
    return Array.from({ length: cyclists }, (_, i) => {
      const dir = (i % 2 ? 1 : -1) as 1 | -1;
      return { u: r(), v: (3.2 + r() * 1.5) / len, dir, off: dir * 3.9, kind: Math.floor(r() * CLOTHES.length), phase: r() * 10 };
    });
  }, [cyclists, len]);
  useLayoutEffect(() => {
    const c = new Color();
    walk.forEach((w, i) => people.current?.setColorAt(i, c.set(CLOTHES[w.kind])));
    ride.forEach((w, i) => bikes.current?.setColorAt(i, c.set(CLOTHES[w.kind])));
    if (people.current?.instanceColor) people.current.instanceColor.needsUpdate = true;
    if (bikes.current?.instanceColor) bikes.current.instanceColor.needsUpdate = true;
  }, [walk, ride]);
  const o = useMemo(() => new Object3D(), []);
  const side = useMemo(() => new Vector3(), []);
  const up = useMemo(() => new Vector3(0, 1, 0), []);
  const p = useMemo(() => new Vector3(), []);
  const tan = useMemo(() => new Vector3(), []);
  useActiveFrame((st, dt) => {
    const d = Math.min(dt, 0.05);
    const t = st.clock.elapsedTime;
    walkT.value = t;
    const step = (list: Mover[], mesh: InstancedMesh | null, bob: number, sway: number) => {
      if (!mesh) return;
      list.forEach((m, i) => {
        m.u = (((m.u + m.v * d * m.dir) % 1) + 1) % 1;
        sampleRoad(road, m.u, p, tan);
        side.crossVectors(tan, up).normalize();
        o.position.copy(p).addScaledVector(side, m.off);
        o.position.y = 0.06 + Math.abs(Math.sin(t * 6 + m.phase)) * bob;
        o.lookAt(o.position.x + tan.x * m.dir, o.position.y, o.position.z + tan.z * m.dir);
        o.rotateZ(Math.sin(t * 6 + m.phase) * sway);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    step(walk, people.current, 0.035, 0.0);
    step(ride, bikes.current, 0.01, 0.02);
  });
  useEffect(() => () => (geo.person.dispose(), geo.bike.dispose(), mat.dispose(), bikeMat.dispose(), ramp.dispose()), [geo, mat, bikeMat, ramp]);
  return (
    <>
      {walkers > 0 && <instancedMesh ref={people} args={[geo.person, mat, walkers]} frustumCulled={false} />}
      {cyclists > 0 && <instancedMesh ref={bikes} args={[geo.bike, bikeMat, cyclists]} frustumCulled={false} />}
    </>
  );
}
