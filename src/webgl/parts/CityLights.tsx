import { useActiveFrame } from '../chapterContext';
import { useEffect, useMemo } from 'react';

import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial } from 'three';

/** Distant night-city light carpet (seen from the clouds / from altitude). */
export function CityLights({
  count = 9000,
  extent = 260,
  y = 0,
  size = 2.2,
  opacity,
  seed = 11,
  center = [0, 0],
  scale = 1,
  renderOrder = 0,
}: {
  count?: number;
  extent?: number;
  y?: number;
  size?: number;
  opacity?: { current: number };
  /** Same seed → identical carpet (descent and city start share it for a seamless handoff). */
  seed?: number;
  center?: [number, number];
  /** Uniform spread of the same pattern (keeps it identical when seen from proportionally higher up). */
  scale?: number;
  renderOrder?: number;
}) {
  const { geo, mat } = useMemo(() => {
    let s = seed * 9301 + 49297;
    const random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const pos: number[] = [];
    const col: number[] = [];
    let n = 0;
    while (n < count) {
      // Grid-snapped streets with jitter; a river band carves through.
      const gx = Math.round((random() * 2 - 1) * extent / 6) * 6;
      const gz = (random() * 2 - 1) * extent;
      const alongX = random() < 0.5;
      const x = alongX ? gx + (random() - 0.5) * 1.2 : (random() * 2 - 1) * extent;
      const z = alongX ? gz : Math.round(gz / 6) * 6 + (random() - 0.5) * 1.2;
      const river = Math.abs(x * 0.35 + z * 0.15 + Math.sin(z * 0.02) * 22 - 40);
      if (river < 9) continue;
      const fall = Math.exp(-(x * x + z * z) / (extent * extent * 0.35));
      if (random() > 0.25 + fall) continue;
      pos.push(x * scale + center[0], y, z * scale + center[1]);
      const warm = random() < 0.82;
      col.push(warm ? 1 : 0.7, warm ? 0.66 : 0.85, warm ? 0.3 : 1);
      n++;
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      toneMapped: false,
      vertexColors: true,
      uniforms: { uTime: { value: 0 }, uSize: { value: size }, uOpacity: { value: 1 }, uPx: { value: Math.min(2, window.devicePixelRatio) } },
      vertexShader: `uniform float uTime; uniform float uSize; uniform float uPx; varying vec3 vC;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          float tw = 0.75 + 0.25 * sin(uTime * 2.0 + position.x * 3.1 + position.z * 1.7);
          gl_PointSize = clamp(uSize * 300.0 / -mv.z, 1.0, 10.0) * uPx * tw; }`,
      fragmentShader: `uniform float uOpacity; varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(vC * a * 2.2 * uOpacity, 1.0); }`,
    });
    return { geo, mat };
  }, [count, extent, y, size, seed, center[0], center[1], scale]);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  useActiveFrame((_, dt) => {
    mat.uniforms.uTime.value += dt;
    if (opacity) mat.uniforms.uOpacity.value = opacity.current;
  });
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={renderOrder} />;
}
