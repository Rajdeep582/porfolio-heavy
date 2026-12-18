import { useActiveFrame } from '../chapterContext';
import { useEffect, useMemo, useRef } from 'react';

import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Group, ShaderMaterial, Vector3 } from 'three';
import { NOISE } from '../shaders/noise';
import { pointer } from '../../core/fx';

/** Starfield with twinkle and ±2° mouse parallax (desktop). */
export function Stars({ count = 4000, radius = 80 }: { count?: number; radius?: number }) {
  const group = useRef<Group>(null);
  const { geo, mat } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const u = Math.random() * 2 - 1;
      const t = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const r = radius * (0.7 + Math.random() * 0.3);
      pos.set([s * Math.cos(t) * r, u * r, s * Math.sin(t) * r], i * 3);
      size[i] = Math.pow(Math.random(), 6) * 3 + 0.6;
      seed[i] = Math.random() * 100;
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new BufferAttribute(size, 1));
    geo.setAttribute('aSeed', new BufferAttribute(seed, 1));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
      uniforms: { uTime: { value: 0 }, uPx: { value: Math.min(2, window.devicePixelRatio) } },
      vertexShader: `attribute float aSize; attribute float aSeed; uniform float uTime; uniform float uPx; varying float vA;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          vA = 0.55 + 0.45 * sin(uTime * (0.6 + fract(aSeed) * 1.6) + aSeed);
          gl_PointSize = aSize * uPx; }`,
      fragmentShader: `varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c);
        float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(0.85,0.92,1.0) * a * vA * 1.4, 1.0); }`,
    });
    return { geo, mat };
  }, [count, radius]);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  useActiveFrame((_, dt) => {
    mat.uniforms.uTime.value += dt;
    if (group.current && pointer.fine) {
      group.current.rotation.y += (pointer.x * 0.035 - group.current.rotation.y) * 0.05;
      group.current.rotation.x += (-pointer.y * 0.02 - group.current.rotation.x) * 0.05;
    }
  });
  return (
    <group ref={group}>
      <MilkyWay radius={radius * 1.1} />
      <points geometry={geo} material={mat} frustumCulled={false} />
    </group>
  );
}

/** Procedural Milky Way band with dust lanes, behind the starfield. */
function MilkyWay({ radius }: { radius: number }) {
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        transparent: true,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uN: { value: new Vector3(0.35, 0.82, 0.45).normalize() } },
        vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 uN; varying vec3 vD;
          ${NOISE}
          void main(){
            float b = dot(vD, uN);
            float band = exp(-pow(b * 5.5, 2.0));
            float core = exp(-pow(b * 11.0, 2.0));
            float n = fbm(vD * 5.0) * 0.5 + 0.5;
            float dust = smoothstep(0.42, 0.72, fbm(vD * 9.0 + 4.0) * 0.5 + 0.5) * exp(-pow(b * 9.0, 2.0));
            vec3 col = mix(vec3(0.16, 0.2, 0.42), vec3(0.55, 0.45, 0.6), n) * band * (0.35 + n * 0.6);
            col += vec3(0.9, 0.78, 0.62) * core * n * 0.35;
            col *= 1.0 - dust * 0.85;
            gl_FragColor = vec4(col * 0.11, 1.0);
          }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh material={mat} renderOrder={-2}>
      <sphereGeometry args={[radius, 48, 24]} />
    </mesh>
  );
}
