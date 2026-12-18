import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type CatmullRomCurve3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useActiveFrame } from '../chapterContext';
import type { Block } from './CityField';

/* Street-level detail for the night city: pitched roofs, balconies with laundry, AC units,
   shop awnings, real lamp posts, traffic signals and the street-grid ground. All instanced. */

function rng(seed: number) {
  let s = seed * 7919 + 5;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}
const nonIndexed = (g: BufferGeometry) => (g.index ? g.toNonIndexed() : g);
function merge(parts: BufferGeometry[]) {
  const g = mergeGeometries(parts.map(nonIndexed), false)!;
  parts.forEach((p) => p.dispose());
  g.computeVertexNormals();
  return g;
}
const FOG_UNIFORMS = () => ({ fogColor: { value: new Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 }, fogDensity: { value: 0 } });

/* ---------------------------------------------------------------- roofs */

/** Unit gable prism: base 1×1 at y=0, ridge along z at y=1. */
function gableGeometry() {
  const A = [-0.5, 0, -0.5], B = [0.5, 0, -0.5], C = [0.5, 0, 0.5], D = [-0.5, 0, 0.5], R1 = [0, 1, -0.5], R2 = [0, 1, 0.5];
  const tris = [A, D, R2, A, R2, R1, B, R1, R2, B, R2, C, D, C, R2, B, A, R1];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(tris.flat()), 3));
  g.computeVertexNormals();
  return g;
}
function hipGeometry() {
  return new ConeGeometry(Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.5, 0).toNonIndexed();
}

const roofVert = /* glsl */ `
attribute vec3 aRoof; attribute vec3 aWall;
varying vec3 vW; varying vec3 vN; varying vec3 vRoof; varying vec3 vWall;
#include <fog_pars_vertex>
void main(){
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = wp.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vRoof = aRoof; vWall = aWall;
  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const roofFrag = /* glsl */ `
uniform vec3 uWarm;
varying vec3 vW; varying vec3 vN; varying vec3 vRoof; varying vec3 vWall;
#include <fog_pars_fragment>
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec3 n = normalize(vN);
  float moon = 0.35 + 0.75 * max(dot(n, normalize(vec3(-0.5, 0.7, 0.45))), 0.0);
  vec3 col;
  if (abs(n.y) < 0.12) {
    // Gable end wall: plaster, with a small attic vent.
    col = vWall * 0.07 * moon;
  } else {
    // Clay tile courses + staggered joints, a little moss and wear.
    float row = vW.y * 3.4;
    float u = (abs(n.x) > abs(n.z) ? vW.z : vW.x) * 2.6 + step(0.5, fract(row * 0.5)) * 0.5;
    float course = smoothstep(0.0, 0.18, fract(row)) * 0.35 + 0.65;
    float joint = smoothstep(0.0, 0.06, abs(fract(u) - 0.5) - 0.44);
    float wear = 0.8 + 0.4 * h21(floor(vec2(u, row)));
    col = vRoof * 0.11 * moon * course * mix(1.0, 0.75, joint) * wear;
    col += vec3(0.004, 0.007, 0.012) * max(n.y, 0.0); // sky sheen on the wet tiles
  }
  col += uWarm * 0.03 * exp(-max(vW.y, 0.0) * 0.25);
  gl_FragColor = vec4(col, 1.0);
  #include <fog_fragment>
}`;

const ROOF_COLORS: [number, number, number][] = [
  [0.62, 0.24, 0.14],
  [0.55, 0.2, 0.12],
  [0.68, 0.32, 0.18],
  [0.26, 0.28, 0.3],
  [0.3, 0.4, 0.33],
];

export function Roofs({ blocks }: { blocks: Block[] }) {
  const houses = useMemo(() => blocks.filter((b) => b.kind === 1 || b.kind === 2), [blocks]);
  const gables = useMemo(() => houses.filter((b) => b.kind === 1), [houses]);
  const hips = useMemo(() => houses.filter((b) => b.kind === 2), [houses]);
  const gRef = useRef<InstancedMesh>(null);
  const hRef = useRef<InstancedMesh>(null);
  const mat = useMemo(
    () => new ShaderMaterial({ vertexShader: roofVert, fragmentShader: roofFrag, fog: true, uniforms: { uWarm: { value: new Color('#FFB547') }, ...FOG_UNIFORMS() } }),
    [],
  );
  const geos = useMemo(() => {
    const attach = (g: BufferGeometry, list: Block[]) => {
      const roof = new Float32Array(list.length * 3);
      const wall = new Float32Array(list.length * 3);
      list.forEach((b, i) => {
        roof.set(ROOF_COLORS[Math.floor((b.seed ?? 0.5) * 997) % ROOF_COLORS.length], i * 3);
        wall.set(b.color ?? [0.7, 0.65, 0.6], i * 3);
      });
      g.setAttribute('aRoof', new InstancedBufferAttribute(roof, 3));
      g.setAttribute('aWall', new InstancedBufferAttribute(wall, 3));
      return g;
    };
    return { gable: attach(gableGeometry(), gables), hip: attach(hipGeometry(), hips) };
  }, [gables, hips]);
  useLayoutEffect(() => {
    const o = new Object3D();
    const set = (m: InstancedMesh | null, list: Block[], ridge: boolean) => {
      if (!m) return;
      list.forEach((b, i) => {
        const along = !ridge || b.d >= b.w; // ridge follows the long side
        const rh = Math.min(b.w, b.d) * (ridge ? 0.42 : 0.36);
        o.position.set(b.x, (b.y ?? 0) + b.h, b.z);
        o.rotation.set(0, along ? 0 : Math.PI / 2, 0);
        const ox = (along ? b.w : b.d) + 0.7;
        const oz = (along ? b.d : b.w) + 0.7;
        o.scale.set(ox, rh, oz);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    };
    set(gRef.current, gables, true);
    set(hRef.current, hips, false);
  }, [gables, hips]);
  useEffect(() => () => (geos.gable.dispose(), geos.hip.dispose(), mat.dispose()), [geos, mat]);
  return (
    <>
      {gables.length > 0 && <instancedMesh ref={gRef} args={[geos.gable, mat, gables.length]} frustumCulled={false} />}
      {hips.length > 0 && <instancedMesh ref={hRef} args={[geos.hip, mat, hips.length]} frustumCulled={false} />}
    </>
  );
}

/* ---------------------------------------------- balconies · laundry · AC units */

function balconyGeometry() {
  // Built facing +x (out of the wall): slab, front parapet, two side rails.
  return merge([
    new BoxGeometry(0.95, 0.14, 1.7).translate(0.475, 0, 0),
    new BoxGeometry(0.08, 0.95, 1.7).translate(0.92, 0.5, 0),
    new BoxGeometry(0.95, 0.06, 0.06).translate(0.475, 0.95, 0.82),
    new BoxGeometry(0.95, 0.06, 0.06).translate(0.475, 0.95, -0.82),
    new BoxGeometry(0.06, 0.95, 0.06).translate(0.92, 0.5, 0.82),
    new BoxGeometry(0.06, 0.95, 0.06).translate(0.92, 0.5, -0.82),
  ]);
}

export function Facades({
  blocks,
  roadX,
  skip,
}: {
  blocks: Block[];
  roadX: (z: number) => number;
  skip?: (x: number, y: number, z: number) => boolean;
}) {
  const data = useMemo(() => {
    const r = rng(77);
    const balc: { x: number; y: number; z: number; ry: number; c: Color }[] = [];
    const cloth: { x: number; y: number; z: number; ry: number; w: number; h: number; c: Color }[] = [];
    const ac: { x: number; y: number; z: number; ry: number }[] = [];
    const CL = ['#c9473d', '#2f5d9a', '#e6dccb', '#3d6b44', '#d9a23a', '#8a3f7a', '#e07a2e', '#f0f0ea'].map((h) => new Color(h).multiplyScalar(0.16));
    for (const b of blocks) {
      if (!(b.kind === 0 || b.kind === 3) || b.h < 6 || (b.y ?? 0) > 0) continue;
      const rx = roadX(b.z);
      if (Math.abs(b.x - rx) > 48) continue;
      const sx = Math.sign(rx - b.x) || 1;
      const fx = b.x + sx * (b.w / 2);
      const ry = sx > 0 ? 0 : Math.PI;
      const floors = Math.floor(b.h / 3);
      const z0 = b.z - b.d / 2 + 1;
      const z1 = b.z + b.d / 2 - 1;
      // Bays match the facade shader's 2 m window grid (cell centres at odd metres).
      for (let c = Math.ceil((z0 - 1) / 2); (c + 0.5) * 2 < z1; c++) {
        const z = (c + 0.5) * 2;
        const stack = r() < 0.34; // balconies stack vertically like real slabs
        for (let k = 1; k < floors; k++) {
          const y = k * 3;
          if (y + 3 > b.h || skip?.(fx, y, z)) continue;
          if (stack) {
            balc.push({ x: fx, y: y + 0.1, z, ry, c: new Color(...(b.color ?? [0.7, 0.7, 0.7])).multiplyScalar(0.34) });
            if (r() < 0.35) {
              const n = 1 + Math.floor(r() * 3);
              for (let q = 0; q < n; q++)
                cloth.push({ x: fx + sx * 0.88, y: y + 0.55, z: z - 0.6 + q * 0.5 + r() * 0.1, ry, w: 0.32 + r() * 0.15, h: 0.45 + r() * 0.35, c: CL[Math.floor(r() * CL.length)] });
            }
          } else if (r() < 0.12) {
            ac.push({ x: fx + sx * 0.22, y: y + 0.55, z: z + (r() < 0.5 ? -0.75 : 0.75), ry });
          }
        }
      }
    }
    return { balc, cloth, ac };
  }, [blocks, roadX, skip]);

  const bRef = useRef<InstancedMesh>(null);
  const cRef = useRef<InstancedMesh>(null);
  const aRef = useRef<InstancedMesh>(null);
  const geos = useMemo(() => ({ balc: balconyGeometry(), cloth: new PlaneGeometry(1, 1).translate(0, -0.5, 0), ac: new BoxGeometry(0.44, 0.55, 0.85) }), []);
  const mats = useMemo(
    () => ({
      balc: new MeshLambertMaterial({ color: '#ffffff', emissive: new Color('#1c1208') }),
      cloth: new MeshLambertMaterial({ color: '#ffffff', side: DoubleSide, emissive: new Color('#0c0804') }),
      ac: new MeshLambertMaterial({ color: new Color('#8d9096').multiplyScalar(0.3) }),
    }),
    [],
  );
  useLayoutEffect(() => {
    const o = new Object3D();
    data.balc.forEach((p, i) => {
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(0, p.ry, 0);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      bRef.current?.setMatrixAt(i, o.matrix);
      bRef.current?.setColorAt(i, p.c);
    });
    data.cloth.forEach((p, i) => {
      o.position.set(p.x, p.y + 0.4, p.z);
      o.rotation.set(0, p.ry + Math.PI / 2, 0);
      o.scale.set(p.w, p.h, 1);
      o.updateMatrix();
      cRef.current?.setMatrixAt(i, o.matrix);
      cRef.current?.setColorAt(i, p.c);
    });
    data.ac.forEach((p, i) => {
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(0, p.ry, 0);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      aRef.current?.setMatrixAt(i, o.matrix);
    });
    for (const m of [bRef.current, cRef.current, aRef.current]) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }, [data]);
  useEffect(() => () => (Object.values(geos).forEach((g) => g.dispose()), Object.values(mats).forEach((m) => m.dispose())), [geos, mats]);
  return (
    <>
      {data.balc.length > 0 && <instancedMesh ref={bRef} args={[geos.balc, mats.balc, data.balc.length]} frustumCulled={false} />}
      {data.cloth.length > 0 && <instancedMesh ref={cRef} args={[geos.cloth, mats.cloth, data.cloth.length]} frustumCulled={false} />}
      {data.ac.length > 0 && <instancedMesh ref={aRef} args={[geos.ac, mats.ac, data.ac.length]} frustumCulled={false} />}
    </>
  );
}

/* ------------------------------------------------------------- shop awnings */

const awnVert = /* glsl */ `
attribute vec3 aCol; varying vec2 vUv; varying vec3 vCol;
#include <fog_pars_vertex>
void main(){ vUv = uv; vCol = aCol; vec4 mvPosition = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const awnFrag = /* glsl */ `
varying vec2 vUv; varying vec3 vCol;
#include <fog_pars_fragment>
void main(){
  float stripe = step(0.5, fract(vUv.x * 7.0));
  vec3 c = mix(vCol, vec3(0.8, 0.78, 0.72), stripe * 0.75);
  // Lit from below by the shop window, scalloped hem.
  float glow = 0.12 + 0.55 * smoothstep(0.4, 0.0, vUv.y);
  float hem = step(vUv.y, 0.06 + 0.04 * abs(sin(vUv.x * 3.14159 * 14.0)));
  vec3 col = c * glow * 0.42 + vec3(1.0, 0.7, 0.4) * 0.05 * (1.0 - vUv.y);
  col *= 1.0 - hem * 0.35;
  gl_FragColor = vec4(col, 1.0);
  #include <fog_fragment>
}`;

export function Awnings({ blocks, roadX }: { blocks: Block[]; roadX: (z: number) => number }) {
  const ref = useRef<InstancedMesh>(null);
  const list = useMemo(() => {
    const r = rng(19);
    const out: { x: number; z: number; ry: number; w: number }[] = [];
    const cols: number[] = [];
    const PAL = [[0.7, 0.12, 0.1], [0.1, 0.32, 0.6], [0.12, 0.45, 0.22], [0.75, 0.5, 0.08], [0.45, 0.12, 0.35]];
    for (const b of blocks) {
      if (b.kind !== 0 || (b.y ?? 0) > 0) continue;
      const rx = roadX(b.z);
      if (Math.abs(b.x - rx) > 26) continue;
      const sx = Math.sign(rx - b.x) || 1;
      for (let z = b.z - b.d / 2 + 2.3; z < b.z + b.d / 2 - 2; z += 4.6) {
        if (r() > 0.5) continue;
        out.push({ x: b.x + sx * (b.w / 2), z, ry: sx > 0 ? 0 : Math.PI, w: 3.2 + r() * 0.8 });
        cols.push(...PAL[Math.floor(r() * PAL.length)]);
      }
    }
    return { out, cols: new Float32Array(cols) };
  }, [blocks, roadX]);
  const geo = useMemo(() => {
    // Plane hinged at the wall (x=0), sloping down and out to x=1.3.
    const g = new PlaneGeometry(1, 1.4).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(0.7, 0, 0);
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setY(i, -pos.getX(i) * 0.55);
    g.setAttribute('aCol', new InstancedBufferAttribute(list.cols, 3));
    return g;
  }, [list]);
  const mat = useMemo(() => new ShaderMaterial({ vertexShader: awnVert, fragmentShader: awnFrag, side: DoubleSide, fog: true, uniforms: FOG_UNIFORMS() }), []);
  useLayoutEffect(() => {
    const o = new Object3D();
    list.out.forEach((a, i) => {
      o.position.set(a.x, 3.15, a.z);
      o.rotation.set(0, a.ry, 0);
      o.scale.set(1, 1, a.w);
      o.updateMatrix();
      ref.current?.setMatrixAt(i, o.matrix);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [list]);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  return list.out.length ? <instancedMesh ref={ref} args={[geo, mat, list.out.length]} frustumCulled={false} /> : null;
}

/* ------------------------------------------------- lamp posts + traffic signals */

/** Lamp post in local space: base at origin, arm reaching +z toward the road. */
function lampGeometry() {
  return merge([
    new CylinderGeometry(0.16, 0.2, 0.5, 8).translate(0, 0.25, 0),
    new CylinderGeometry(0.06, 0.1, 6, 8).translate(0, 3, 0),
    new BoxGeometry(0.07, 0.07, 1.0).translate(0, 5.95, 0.45),
    new BoxGeometry(0.07, 0.4, 0.07).rotateX(0.7).translate(0, 5.7, 0.14),
    new BoxGeometry(0.3, 0.12, 0.6).translate(0, 5.95, 0.9),
  ]);
}
function signalGeometry() {
  return merge([new CylinderGeometry(0.08, 0.1, 4.2, 8).translate(0, 2.1, 0), new BoxGeometry(0.42, 1.2, 0.36).translate(0, 4.4, 0)]);
}

export const LAMP_STEP = 9;
export const LAMP_OFF = 6.55;
export const CROSSING_STEP = 72;

export function StreetFurniture({ road, crossings = true }: { road: CatmullRomCurve3; crossings?: boolean }) {
  const lamps = useRef<InstancedMesh>(null);
  const sigs = useRef<InstancedMesh>(null);
  const data = useMemo(() => {
    const len = road.getLength();
    const up = new Vector3(0, 1, 0);
    const side = new Vector3();
    const lampM: { p: Vector3; look: Vector3 }[] = [];
    const sigM: { p: Vector3; look: Vector3 }[] = [];
    const sigLights: number[] = [];
    const sigPhase: number[] = [];
    for (let s = 0; s < len; s += LAMP_STEP) {
      const u = s / len;
      const p = road.getPointAt(u);
      side.crossVectors(road.getTangentAt(u), up).normalize();
      for (const k of [-1, 1]) {
        const base = p.clone().addScaledVector(side, LAMP_OFF * k).setY(0.18);
        lampM.push({ p: base, look: base.clone().addScaledVector(side, -k) });
      }
    }
    if (crossings)
      for (let s = CROSSING_STEP; s < len - 20; s += CROSSING_STEP) {
        for (const k of [-1, 1]) {
          const u = (s + k * 3.5) / len;
          const p = road.getPointAt(u);
          const t = road.getTangentAt(u);
          side.crossVectors(t, up).normalize();
          const base = p.clone().addScaledVector(side, 5.2 * k).setY(0.18);
          const look = base.clone().addScaledVector(t, -k);
          sigM.push({ p: base, look });
          // red / amber / green lamps on the facing side of the head
          const f = new Vector3().subVectors(look, base).normalize();
          for (let q = 0; q < 3; q++) {
            sigLights.push(base.x + f.x * 0.2, 4.8 - q * 0.38, base.z + f.z * 0.2);
            sigPhase.push(q + (k > 0 ? 0 : 10));
          }
        }
      }
    return { lampM, sigM, sigLights: new Float32Array(sigLights), sigPhase: new Float32Array(sigPhase) };
  }, [road, crossings]);
  const geos = useMemo(() => ({ lamp: lampGeometry(), sig: signalGeometry() }), []);
  const metal = useMemo(() => new MeshLambertMaterial({ color: new Color('#3a4150').multiplyScalar(0.6), emissive: new Color('#0a0806') }), []);
  const glow = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(data.sigLights, 3));
    g.setAttribute('aPhase', new BufferAttribute(data.sigPhase, 1));
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
      uniforms: { uTime: { value: 0 }, uPx: { value: Math.min(2, window.devicePixelRatio) } },
      vertexShader: `attribute float aPhase; uniform float uTime; uniform float uPx; varying vec3 vC;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          float slot = mod(aPhase, 10.0); float cyc = mod(uTime / 6.0 + step(9.5, aPhase) * 0.5, 1.0);
          float on = slot < 0.5 ? step(0.55, cyc) : slot < 1.5 ? step(0.47, cyc) * step(cyc, 0.55) : step(cyc, 0.47);
          vC = (slot < 0.5 ? vec3(1.0, 0.1, 0.06) : slot < 1.5 ? vec3(1.0, 0.6, 0.05) : vec3(0.1, 1.0, 0.45)) * (0.08 + on * 2.2);
          gl_PointSize = clamp(34.0 / -mv.z, 1.5, 18.0) * uPx; }`,
      fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * exp(-d * d * 18.0), 1.0); }`,
    });
    return { g, m };
  }, [data]);
  useLayoutEffect(() => {
    const o = new Object3D();
    data.lampM.forEach((l, i) => {
      o.position.copy(l.p);
      o.lookAt(l.look.x, l.p.y, l.look.z);
      o.updateMatrix();
      lamps.current?.setMatrixAt(i, o.matrix);
    });
    data.sigM.forEach((l, i) => {
      o.position.copy(l.p);
      o.lookAt(l.look.x, l.p.y, l.look.z);
      o.updateMatrix();
      sigs.current?.setMatrixAt(i, o.matrix);
    });
    if (lamps.current) lamps.current.instanceMatrix.needsUpdate = true;
    if (sigs.current) sigs.current.instanceMatrix.needsUpdate = true;
  }, [data]);
  useActiveFrame((_, dt) => (glow.m.uniforms.uTime.value += dt));
  useEffect(() => () => (geos.lamp.dispose(), geos.sig.dispose(), metal.dispose(), glow.g.dispose(), glow.m.dispose()), [geos, metal, glow]);
  return (
    <>
      <instancedMesh ref={lamps} args={[geos.lamp, metal, data.lampM.length]} frustumCulled={false} />
      {data.sigM.length > 0 && (
        <>
          <instancedMesh ref={sigs} args={[geos.sig, metal, data.sigM.length]} frustumCulled={false} />
          <points geometry={glow.g} material={glow.m} frustumCulled={false} />
        </>
      )}
    </>
  );
}

/* ------------------------------------------------------------- ground */

/** Back-street grid between the blocks: wet asphalt lanes, kerbs, and warm pools under lane lamps. */
export function Ground({ origin = [-190, -250], cell = 11 }: { origin?: [number, number]; cell?: number }) {
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        fog: true,
        uniforms: { uO: { value: origin }, uCell: { value: cell }, ...FOG_UNIFORMS() },
        vertexShader: `varying vec3 vW;
          #include <fog_pars_vertex>
          void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
          }`,
        fragmentShader: `uniform vec2 uO; uniform float uCell; varying vec3 vW;
          #include <fog_pars_fragment>
          float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
          void main(){
            // distance to the nearest lane centre line (lanes run between block cells)
            vec2 q = (vW.xz - uO) / uCell + 0.5;
            vec2 dl = abs(fract(q) - 0.5) * uCell;
            float lane = min(dl.x, dl.y);
            vec3 asphalt = vec3(0.016, 0.017, 0.022) * (0.75 + 0.5 * vn(vW.xz * 0.7));
            vec3 pave = vec3(0.045, 0.043, 0.042) * (0.8 + 0.3 * vn(vW.xz * 2.0));
            vec3 col = mix(asphalt, pave, smoothstep(1.7, 1.9, lane));
            // puddles: darker, glossy patches
            float puddle = smoothstep(0.62, 0.7, vn(vW.xz * 0.18 + 3.0));
            col = mix(col, vec3(0.012, 0.014, 0.022), puddle * 0.6);
            // lane lamps at intersections
            vec2 id = floor(q);
            float pool = 0.0;
            for (int i = 0; i < 4; i++) {
              vec2 o = vec2(float(i - (i / 2) * 2), float(i / 2));
              vec2 cid = id + o;
              float on = step(0.35, h21(cid));
              vec2 d = vW.xz - (cid * uCell + uO - uCell * 0.5);
              pool += on * exp(-dot(d, d) / (7.0 + 5.0 * h21(cid + 2.0)));
            }
            col += vec3(1.0, 0.62, 0.26) * pool * (0.07 + 0.1 * puddle);
            gl_FragColor = vec4(col, 1.0);
            #include <fog_fragment>
          }`,
      }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} material={mat}>
      <planeGeometry args={[900, 900]} />
    </mesh>
  );
}
