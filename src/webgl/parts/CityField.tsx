import { useActiveFrame } from '../chapterContext';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';

import { BoxGeometry, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, Object3D, ShaderMaterial, Vector3 } from 'three';

/**
 * Procedurally instanced night city inspired by Kolkata: dense plastered walk-ups,
 * pitched-roof houses and a few towers. One draw call; facades are computed in the shader.
 */
export type Block = {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  /** base height (stacked tiers / rooftop rooms) */
  y?: number;
  /** 0 flat-roof walk-up / tower · 1 gable-roof house · 2 hip-roof house · 3 residential (lobby, no shops) · 4 rooftop room */
  kind?: number;
  /** plaster colour (linear, night-darkened in the shader) */
  color?: [number, number, number];
  /** stable per-block seed 0..1 */
  seed?: number;
};

/** Faded Kolkata plaster: cream, ochre, salmon, sea-green, powder-blue, white, brick, raw concrete. */
export const PLASTER: [number, number, number][] = [
  [0.78, 0.7, 0.52],
  [0.8, 0.62, 0.3],
  [0.74, 0.45, 0.4],
  [0.42, 0.62, 0.55],
  [0.5, 0.6, 0.72],
  [0.82, 0.8, 0.76],
  [0.55, 0.3, 0.22],
  [0.5, 0.5, 0.5],
  [0.7, 0.66, 0.6],
];

export function makeBlocks(opts: {
  extent: [number, number, number, number];
  cell?: number;
  skip?: (x: number, z: number) => boolean;
  seed?: number;
  density?: number;
  /** 0..1 share of low lots built as pitched-roof houses */
  houses?: number;
}): Block[] {
  const { extent, cell = 11, skip, seed = 7, density = 0.86, houses = 0 } = opts;
  let s = seed * 7919;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out: Block[] = [];
  for (let x = extent[0]; x <= extent[1]; x += cell) {
    for (let z = extent[2]; z <= extent[3]; z += cell) {
      if (skip?.(x, z)) continue;
      if (rnd() > density) continue;
      // Low-rise house lots: 2-4 smaller houses with gaps (lanes, yards) instead of one slab.
      if (rnd() < houses) {
        const n = rnd() < 0.5 ? 2 : 3;
        const alongX = rnd() < 0.5;
        const slot = cell / n;
        for (let k = 0; k < n; k++) {
          const o = -cell / 2 + slot * (k + 0.5);
          const w = alongX ? slot * (0.66 + rnd() * 0.16) : cell * (0.5 + rnd() * 0.22);
          const d = alongX ? cell * (0.5 + rnd() * 0.22) : slot * (0.66 + rnd() * 0.16);
          const floors = 1 + Math.floor(rnd() * 2.4);
          out.push({
            x: x + (alongX ? o : (rnd() - 0.5) * 1.6),
            z: z + (alongX ? (rnd() - 0.5) * 1.6 : o),
            w,
            d,
            h: floors * 3 + 0.6,
            kind: rnd() < 0.55 ? 1 : 2,
            color: PLASTER[Math.floor(rnd() * PLASTER.length)],
            seed: rnd(),
          });
        }
        continue;
      }
      const split = rnd() < 0.45;
      const parts = split ? 2 : 1;
      for (let k = 0; k < parts; k++) {
        const w = split ? cell * 0.42 : cell * (0.6 + rnd() * 0.25);
        const d = cell * (0.55 + rnd() * 0.3);
        const tall = rnd() < 0.08;
        // Heights snap to whole floors so slabs, windows and roofs line up.
        const h = Math.round((tall ? 22 + rnd() * 26 : 6 + Math.pow(rnd(), 1.6) * 14) / 3) * 3 + 0.8;
        const b: Block = {
          x: x + (split ? (k ? cell * 0.24 : -cell * 0.24) : (rnd() - 0.5) * 1.5),
          z: z + (rnd() - 0.5) * 1.5,
          w,
          d,
          h,
          kind: 0,
          color: tall && rnd() < 0.5 ? [0.32, 0.4, 0.5] : PLASTER[Math.floor(rnd() * PLASTER.length)],
          seed: rnd(),
        };
        out.push(b);
        // Stair-head room ("mumty") on many flat roofs.
        if (!tall && h > 7 && rnd() < 0.45)
          out.push({ x: b.x + (rnd() - 0.5) * w * 0.4, z: b.z + (rnd() - 0.5) * d * 0.4, w: 2.6, d: 3.2, h: 2.7, y: h, kind: 4, color: b.color, seed: rnd() });
      }
    }
  }
  return out;
}

const vert = /* glsl */ `
attribute float aSeed;
attribute float aKind;
attribute vec3 aColor;
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vLocal;
varying float vSeed;
varying float vKind;
varying vec3 vColor;
varying float vH;
#include <fog_pars_vertex>
void main(){
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vN = normalize(mat3(instanceMatrix) * normal);
  vLocal = position;
  vSeed = aSeed;
  vKind = aKind;
  vColor = aColor;
  vH = position.y;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const frag = /* glsl */ `
uniform float uLit;
uniform float uTime;
uniform vec3 uWarm;
uniform vec3 uCool;
varying vec3 vWorld;
varying vec3 vN;
varying vec3 vLocal;
varying float vSeed;
varying float vKind;
varying vec3 vColor;
varying float vH;
#include <fog_pars_fragment>
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec3 n = normalize(vN);
  bool house = vKind > 0.5 && vKind < 2.5;
  bool resi = vKind > 2.5 && vKind < 3.5;
  bool room = vKind > 3.5;
  // Night plaster: the block's colour, lit by moonlight from above-left and warm street bounce from below.
  vec3 plaster = vColor * 0.075;
  float moon = 0.45 + 0.55 * max(dot(n, normalize(vec3(-0.5, 0.45, 0.65))), 0.0);
  float bounce = exp(-max(vWorld.y, 0.0) * 0.22);
  float grime = 0.75 + 0.35 * vnoise(vWorld.xz * 0.35 + vWorld.y * vec2(0.08, 0.5));
  // Monsoon stains: vertical streaks running down from each floor line.
  float u0 = abs(n.x) > 0.5 ? vWorld.z : vWorld.x;
  float streak = vnoise(vec2(u0 * 2.3, vWorld.y * 0.12 + vSeed * 9.0));
  grime *= mix(1.0, 0.72, smoothstep(0.55, 0.9, streak) * (1.0 - smoothstep(0.0, 0.9, fract(vWorld.y / 3.0))));
  vec3 col = plaster * moon * grime + uWarm * 0.05 * bounce * (0.6 + 0.4 * moon);
  if (abs(n.y) < 0.5) {
    float u = u0;
    // Floor bands + cornice under the parapet.
    float slab = smoothstep(0.08, 0.0, abs(fract(vWorld.y / 3.0) - 0.03));
    col += vColor * 0.03 * slab;
    float top = 1.0 - smoothstep(0.0, 0.55, (1.0 - vH) * 30.0);
    col += vColor * 0.04 * top;
    bool ground = vWorld.y < 3.2 && !room;
    float bay = house ? 2.6 : 2.0;
    if (ground && !house) {
      if (resi) {
        // Lobby: one lit glass entrance, otherwise plain plinth.
        float door = step(abs(u - floor(u / 9.0) * 9.0 - 4.5), 1.1) * step(vWorld.y, 2.5);
        col += door * vec3(1.0, 0.82, 0.55) * 0.55;
      } else {
        // Shopfronts: lit glass, rolling shutters, signage band.
        float shop = floor(u / 4.6);
        float rs = h21(vec2(shop, vSeed * 31.0));
        float fu = fract(u / 4.6);
        float glass = step(0.07, fu) * step(fu, 0.93) * step(0.3, vWorld.y) * step(vWorld.y, 2.55);
        glass = mix(glass, 0.7, smoothstep(0.08, 0.3, fwidth(u / 4.6)));
        vec3 shopCol = mix(vec3(1.0, 0.78, 0.5), vec3(0.85, 0.95, 1.0), step(0.62, rs));
        shopCol = mix(shopCol, vec3(1.0, 0.42, 0.55), step(0.93, rs));
        float open = step(0.28, rs);
        // goods/shelf silhouettes inside the lit glass
        float shelf = 0.75 + 0.25 * step(0.5, fract(vWorld.y * 2.2)) * step(0.3, h21(vec2(floor(u * 3.0), shop)));
        col += glass * open * shopCol * (0.45 + 0.35 * rs) * shelf * (1.2 - vWorld.y * 0.2);
        float shutter = 0.5 + 0.5 * sin(vWorld.y * 40.0);
        col += glass * (1.0 - open) * vec3(0.03, 0.032, 0.036) * (0.7 + 0.3 * shutter);
        // signage band over the shops
        float band = smoothstep(0.08, 0.0, abs(vWorld.y - 2.85) - 0.18);
        vec3 signC = mix(vec3(0.95, 0.3, 0.25), vec3(0.25, 0.7, 1.0), step(0.5, h21(vec2(shop, 7.0))));
        col += band * open * step(0.45, rs) * signC * 0.22;
      }
    } else {
      // Windows: frames, sills, green louvred shutters, lit rooms with curtains.
      vec2 g = vec2(u / bay, vWorld.y / 3.0);
      vec2 cell = floor(g);
      vec2 f = fract(g);
      float wx = house ? 0.28 : 0.22;
      float win = step(wx, f.x) * step(f.x, 1.0 - wx) * step(0.28, f.y) * step(f.y, 0.8);
      float frame = (step(wx - 0.05, f.x) * step(f.x, 1.05 - wx) * step(0.24, f.y) * step(f.y, 0.84)) - win;
      float sill = step(wx - 0.08, f.x) * step(f.x, 1.08 - wx) * step(0.2, f.y) * step(f.y, 0.26);
      // Houses: arched heads on the windows.
      if (house && f.y > 0.66) { vec2 c = vec2((f.x - 0.5) / (0.5 - wx), (f.y - 0.66) / 0.14); win *= step(dot(c, c), 1.0); }
      float r = h21(cell + vSeed * 13.1);
      float lit = step(1.0 - uLit, r);
      float flick = 0.9 + 0.1 * sin(uTime * (0.4 + r * 2.0) + r * 40.0);
      vec3 wc = mix(uWarm, uCool, step(0.8, h21(cell.yx + vSeed)));
      // TV-blue flicker in a few rooms.
      float tv = step(0.965, h21(cell * 3.1 + vSeed));
      wc = mix(wc, vec3(0.45, 0.6, 1.0) * (0.7 + 0.3 * sin(uTime * 9.0 + r * 50.0) * sin(uTime * 3.7)), tv);
      // Interior: brighter near the ceiling light, curtain on one side, sometimes half drawn.
      float ceil = 0.75 + 0.45 * smoothstep(0.3, 0.8, f.y);
      float curtain = mix(1.0, 0.4, step(0.5, h21(cell * 1.7 + 3.0)) * step(f.x, 0.5 + 0.2 * h21(cell + 9.0)));
      vec3 wcol = win * lit * wc * (0.55 + r * 0.9) * flick * curtain * ceil;
      // Unlit: dark glass or shutters (wooden louvres in green / brown).
      float shut = step(0.55, h21(cell * 2.3 + vSeed * 4.0)) * (1.0 - lit);
      vec3 shutC = mix(vec3(0.05, 0.11, 0.07), vec3(0.09, 0.06, 0.04), step(0.6, h21(cell + vSeed)));
      float louvre = 0.7 + 0.3 * step(0.5, fract(f.y * 14.0));
      wcol += win * (1.0 - lit) * mix(vec3(0.010, 0.012, 0.02) + vec3(0.02, 0.03, 0.05) * f.y, shutC * louvre, shut);
      wcol += (frame * 0.6 + sill) * vColor * 0.06;
      // Lit windows spill light onto the sill and wall just below.
      wcol += lit * wc * 0.08 * smoothstep(0.28, 0.0, f.y) * step(wx, f.x) * step(f.x, 1.0 - wx);
      // Anti-alias: tiny window cells → their average glow (no shimmer).
      float px = max(fwidth(g.x), fwidth(g.y));
      vec3 avg = uWarm * uLit * 0.3 * 0.8 + plaster * 0.6;
      col = mix(col + wcol, avg + col * 0.4, smoothstep(0.12, 0.35, px));
    }
  } else {
    // Flat roofs: concrete with parapet edge, catching the sky.
    vec2 e = abs(vLocal.xz) * 2.0;
    float parapet = smoothstep(0.86, 0.9, max(e.x, e.y));
    col = vColor * 0.035 * (0.75 + 0.35 * vnoise(vWorld.xz * 0.8)) + vec3(0.006, 0.008, 0.014) + parapet * vColor * 0.03;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <fog_fragment>
}`;

export function CityField({ blocks, lit = 0.36 }: { blocks: Block[]; lit?: number }) {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => {
    const g = new BoxGeometry(1, 1, 1);
    g.translate(0, 0.5, 0);
    const seeds = new Float32Array(blocks.length);
    const kinds = new Float32Array(blocks.length);
    const cols = new Float32Array(blocks.length * 3);
    blocks.forEach((b, i) => {
      seeds[i] = b.seed ?? Math.random();
      kinds[i] = b.kind ?? 0;
      cols.set(b.color ?? [0.55, 0.52, 0.5], i * 3);
    });
    g.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 1));
    g.setAttribute('aKind', new InstancedBufferAttribute(kinds, 1));
    g.setAttribute('aColor', new InstancedBufferAttribute(cols, 3));
    return g;
  }, [blocks]);
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        fog: true,
        uniforms: {
          uLit: { value: lit },
          uTime: { value: 0 },
          uWarm: { value: new Color('#FFB547').multiplyScalar(1.15) },
          uCool: { value: new Color('#bfe6ff') },
          fogColor: { value: new Color() },
          fogNear: { value: 1 },
          fogFar: { value: 1000 },
          fogDensity: { value: 0 },
        },
      }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    blocks.forEach((b, i) => {
      o.position.set(b.x, b.y ?? 0, b.z);
      o.scale.set(b.w, b.h, b.d);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [blocks]);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  useActiveFrame((_, dt) => (mat.uniforms.uTime.value += dt));
  return <instancedMesh ref={ref} args={[geo, mat, blocks.length]} frustumCulled={false} />;
}

export { Matrix4, Vector3 };
