import { CITY_SEED, DESCENT_CITY_Y, DESCENT_DEPTH } from '../handoff';
import { useActiveFrame } from '../chapterContext';
import { useEffect, useMemo, useRef } from 'react';

import { AdditiveBlending, BufferAttribute, BufferGeometry, CatmullRomCurve3, Group, ShaderMaterial, Vector3 } from 'three';
import { applyCamera, createSample, smoothstep } from '../camera/path';
import { useChapterEnv, useChapterFrame, type ChapterProps } from '../useChapterFrame';
import { CloudField } from '../parts/CloudField';
import { CityLights } from '../parts/CityLights';
import { Label3D, FONT_MEDIUM, type TextMesh } from '../parts/Label3D';
import { useTierValue } from '../useTier';
import { profile } from '../../content/profile';
import { ABOUT_LINE_AT } from '../../config/timeline';
import { fx } from '../../core/fx';
import { scroll } from '../../core/scroll';

const DEPTH = DESCENT_DEPTH;
const CITY_Y = DESCENT_CITY_Y;

/** Speed lines streaming past the falling camera. */
function SpeedLines({ count = 220, speed }: { count?: number; speed: { current: number } }) {
  const group = useRef<Group>(null);
  const { geo, mat } = useMemo(() => {
    const pos = new Float32Array(count * 6);
    const seed = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 2 + Math.random() * 12;
      const y = (Math.random() - 0.5) * 40;
      const len = 1.5 + Math.random() * 4;
      pos.set([Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a) * r, y + len, Math.sin(a) * r], i * 6);
      seed[i * 2] = seed[i * 2 + 1] = Math.random();
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new BufferAttribute(seed, 1));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
      uniforms: { uTime: { value: 0 }, uAmt: { value: 0 } },
      vertexShader: `attribute float aSeed; uniform float uTime; varying float vA;
        void main(){ vec3 p = position; p.y = mod(p.y + 20.0 + uTime * (30.0 + aSeed * 40.0), 40.0) - 20.0;
          vA = 1.0 - abs(p.y) / 20.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }`,
      fragmentShader: `uniform float uAmt; varying float vA; void main(){ gl_FragColor = vec4(vec3(0.7,0.85,1.0) * vA * uAmt, 1.0); }`,
    });
    return { geo, mat };
  }, [count]);
  useEffect(() => () => (geo.dispose(), mat.dispose()), [geo, mat]);
  useActiveFrame((state, dt) => {
    mat.uniforms.uTime.value += dt;
    mat.uniforms.uAmt.value += (speed.current - mat.uniforms.uAmt.value) * 0.1;
    group.current?.position.copy(state.camera.position);
  });
  return (
    <group ref={group}>
      <lineSegments geometry={geo} material={mat} frustumCulled={false} />
    </group>
  );
}

/** CH 02 — Atmosphere · "Descent". Fall through clouds; About lines embedded in the clouds. */
export default function Atmosphere({ active }: ChapterProps) {
  const sample = useMemo(createSample, []);
  const draw = useRef(0);
  const flash = useRef(0);
  const flashPos = useMemo(() => new Vector3(), []);
  const speed = useRef(0);
  const nextFlash = useRef(2);
  const clouds = useTierValue({ high: 200, medium: 100, low: 60 });
  const lights = useTierValue({ high: 14000, medium: 9000, low: 4000 });
  const lines = useTierValue({ high: 260, medium: 180, low: 80 });
  const cityOpacity = useRef(0);
  const cloudFade = useRef(1);
  const texts = useRef<(TextMesh | null)[]>([]);

  useChapterEnv(active, '#0B1020', ['#0d1426', 18, 120]);

  useChapterFrame('descent', active, (state, p, dt) => {
    const t = state.clock.elapsedTime;
    const y = 4 - p * DEPTH;
    sample.pos.set(Math.sin(p * 9) * 1.2, y, Math.cos(p * 7) * 0.8);
    sample.tgt.set(Math.sin(p * 9) * 0.6, y - 12, -3.6);
    sample.fov = 55 + Math.min(10, Math.abs(scroll.velocity) * 0.25);
    sample.roll = Math.sin(p * 6) * 0.04;
    applyCamera(state.camera, sample, t, { near: 0.1, far: 420, life: 0.8 });

    speed.current = 0.25 + Math.min(1, Math.abs(scroll.velocity) * 0.05);

    // Lightning flickers inside the clouds.
    nextFlash.current -= dt;
    if (nextFlash.current <= 0 && p < 0.82) {
      flash.current = 1;
      flashPos.set((Math.random() - 0.5) * 50, y - 10 - Math.random() * 30, (Math.random() - 0.5) * 50);
      nextFlash.current = 1.5 + Math.random() * 4;
    }
    flash.current *= Math.pow(0.02, dt) * (0.85 + Math.random() * 0.15);

    // About lines: readable only while the camera passes them.
    texts.current.forEach((tm, i) => {
      if (!tm) return;
      const ty = 4 - ABOUT_LINE_AT[i] * DEPTH - 7.5;
      const d = Math.abs(y - ty - 7.5);
      tm.fillOpacity = 1 - smoothstep(5, 16, d);
      tm.visible = tm.fillOpacity > 0.01;
    });
    // Rack focus: near clouds → city below.
    const city = smoothstep(0.78, 0.98, p);
    cityOpacity.current = smoothstep(0.8, 0.97, p);
    // Clear the last cloud wisps so the handoff to the city is one continuous look at the lights.
    cloudFade.current = 1 - smoothstep(0.86, 0.99, p);
    fx.focus = 8 + city * (y - CITY_Y - 8);
    fx.focusRange = 6 + city * 30;
    const fog = state.scene.fog as import('three').Fog | null;
    if (fog) fog.far = 120 + city * 160;
  });

  return (
    <group visible={active}>
      <CloudField count={clouds} box={[[-46, 46], [-DEPTH + 25, 12], [-46, 46]]} size={[12, 34]} flash={flash} flashPos={flashPos} tint="#7f93b8" opacity={0.78} fade={cloudFade} />
      <CloudField count={Math.round(clouds * 0.3)} box={[[-80, 80], [-DEPTH - 10, -DEPTH + 30], [-80, 80]]} size={[25, 50]} tint="#56688c" opacity={0.35} seed={3} fade={cloudFade} />
      <SpeedLines count={lines} speed={speed} />
      {profile.aboutLines.map((line, i) => {
        const y = 4 - ABOUT_LINE_AT[i] * DEPTH - 7.5;
        return (
          <Label3D
            key={i}
            ref={(m) => (texts.current[i] = m)}
            font={FONT_MEDIUM}
            position={[0, y, -3.2]}
            rotation={[-Math.PI / 2 + 0.28, 0, 0]}
            fontSize={i < 2 ? 1.35 : 1.05}
            maxWidth={13}
            textAlign="center"
            lineHeight={1.15}
            color={i < 2 ? '#E8ECF5' : '#3EF2FF'}
            fillOpacity={0.95}
          >
            {line}
          </Label3D>
        );
      })}
      <CityLights count={lights} y={CITY_Y} extent={240} size={3} opacity={cityOpacity} seed={CITY_SEED} />
    </group>
  );
}
