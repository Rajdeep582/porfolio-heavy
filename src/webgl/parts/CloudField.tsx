import { useActiveFrame } from '../chapterContext';
import { useEffect, useMemo } from 'react';

import { Color, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { NOISE } from '../shaders/noise';

/**
 * Billboarded volumetric-looking cloud sprites (cheap path for every tier;
 * count scales with tier). Lit from inside by lightning via uFlash.
 */
export type CloudFieldHandle = { material: ShaderMaterial };

type Props = {
  count: number;
  /** Bounds: [minX, maxX], [minY, maxY], [minZ, maxZ] */
  box: [[number, number], [number, number], [number, number]];
  size?: [number, number];
  flash?: { current: number };
  flashPos?: Vector3;
  tint?: string;
  opacity?: number;
  seed?: number;
  octaves?: 'fbm' | 'fbm3';
  /** Optional live multiplier (0–1) on opacity. */
  fade?: { current: number };
};

export function CloudField({ count, box, size = [14, 34], flash, flashPos, tint = '#9fb2d4', opacity = 0.85, seed = 1, octaves = 'fbm3', fade }: Props) {
  const { geo, mat } = useMemo(() => {
    let s = seed * 9973;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const base = new PlaneGeometry(1, 1);
    const geo = new InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.getAttribute('position'));
    geo.setAttribute('uv', base.getAttribute('uv'));
    const off = new Float32Array(count * 3);
    const sc = new Float32Array(count);
    const sd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      off[i * 3] = box[0][0] + rnd() * (box[0][1] - box[0][0]);
      off[i * 3 + 1] = box[1][0] + rnd() * (box[1][1] - box[1][0]);
      off[i * 3 + 2] = box[2][0] + rnd() * (box[2][1] - box[2][0]);
      sc[i] = size[0] + rnd() * (size[1] - size[0]);
      sd[i] = rnd() * 100;
    }
    geo.setAttribute('aOffset', new InstancedBufferAttribute(off, 3));
    geo.setAttribute('aScale', new InstancedBufferAttribute(sc, 1));
    geo.setAttribute('aSeed', new InstancedBufferAttribute(sd, 1));
    geo.instanceCount = count;
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: {
        uTime: { value: 0 },
        uFlash: { value: 0 },
        uFlashPos: { value: flashPos ?? new Vector3() },
        uTint: { value: new Color(tint) },
        uOpacity: { value: opacity },
        fogColor: { value: new Color() },
        fogNear: { value: 1 },
        fogFar: { value: 1000 },
        fogDensity: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aOffset; attribute float aScale; attribute float aSeed;
        varying vec2 vUv; varying float vSeed; varying vec3 vWorld; varying float vNear;
        #include <fog_pars_vertex>
        void main(){
          vUv = uv; vSeed = aSeed;
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 wp = aOffset + (right * position.x + up * position.y) * aScale;
          vWorld = wp;
          vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
          vNear = smoothstep(1.0, 9.0, -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uFlash; uniform vec3 uFlashPos; uniform vec3 uTint; uniform float uOpacity;
        varying vec2 vUv; varying float vSeed; varying vec3 vWorld; varying float vNear;
        #include <fog_pars_fragment>
        ${NOISE}
        void main(){
          vec2 c = vUv - 0.5;
          float r = length(c) * 2.0;
          float n = ${octaves}(vec3(c * 2.2, vSeed + uTime * 0.03)) * 0.5 + 0.5;
          float a = smoothstep(1.0, 0.2, r) * smoothstep(0.32, 0.75, n);
          if (a < 0.01) discard;
          float lit = 0.45 + 0.55 * n;
          float fl = uFlash * exp(-distance(vWorld, uFlashPos) * 0.035);
          vec3 col = uTint * lit + vec3(0.75, 0.85, 1.0) * fl * 2.2;
          gl_FragColor = vec4(col, a * uOpacity * vNear);
          #include <fog_fragment>
        }`,
    });
    return { geo, mat };
  }, [count, seed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  useEffect(() => {
    mat.uniforms.uOpacity.value = opacity;
  }, [opacity, mat]);

  useActiveFrame((_, dt) => {
    mat.uniforms.uTime.value += dt;
    if (flash) mat.uniforms.uFlash.value = flash.current;
    if (fade) mat.uniforms.uOpacity.value = opacity * fade.current;
  });

  return <mesh geometry={geo} material={mat} frustumCulled={false} />;
}
