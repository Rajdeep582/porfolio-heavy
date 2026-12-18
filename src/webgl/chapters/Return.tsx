import { useEffect, useMemo, useRef, useState } from 'react';
import { CatmullRomCurve3, Fog, Group, Vector3 } from 'three';
import { applyCamera, createSample, samplePath, smoothstep } from '../camera/path';
import { useChapterEnv, useChapterFrame, type ChapterProps } from '../useChapterFrame';
import { DeskScene, SCREEN_CENTER } from '../parts/DeskScene';
import { CityField, makeBlocks } from '../parts/CityField';
import { CityLights } from '../parts/CityLights';
import { CloudField } from '../parts/CloudField';
import { Earth, KOLKATA_DIR, KolkataMarker, Satellite, SunFlare } from '../parts/Earth';
import { Stars } from '../parts/Stars';
import { useTierValue } from '../useTier';
import { ORBIT_KEYS, SAT_POS } from './Orbit';
import { RETURN_ORBIT_AT } from '../../config/timeline';
import { fx } from '../../core/fx';

/**
 * CH 09 — Return · "Transmit". One continuous reverse zoom compressed into a
 * fast pull-out: screen → room → window → city → clouds → Earth → orbit.
 * Each stage resets world scale; cuts are hidden by quick flashes + aberration.
 */
const CUTS = [0.15, 0.28, 0.4];
const STAGES = ['room', 'city', 'clouds', 'earth'] as const;
type Stage = (typeof STAGES)[number];
const stageAt = (p: number): Stage => (p < CUTS[0] ? 'room' : p < CUTS[1] ? 'city' : p < CUTS[2] ? 'clouds' : 'earth');

const S = SCREEN_CENTER;
const WIN = new Vector3(0, 16, -211.9);

export default function Return({ active }: ChapterProps) {
  const sample = useMemo(createSample, []);
  const [stage, setStage] = useState<Stage>('room');
  const earth = useRef<Group>(null);
  const beam = useRef(0);
  const spin = useRef(0);
  const blocks = useMemo(() => makeBlocks({ extent: [-170, 170, -300, 120], density: 0.7, skip: (x, z) => Math.abs(z) < 18 || (Math.abs(x) < 16 && z < -200) }), []);
  const clouds = useTierValue({ high: 140, medium: 70, low: 40 });
  const stars = useTierValue({ high: 6000, medium: 3500, low: 1500 });

  const fogs = useMemo(() => ({ city: new Fog('#0b0d1d', 40, 420), clouds: new Fog('#0d1426', 20, 160) }), []);
  useEffect(() => () => {
    fx.flash = 0;
  }, []);

  useChapterEnv(active, '#05070D');

  useChapterFrame('transmit', active, (state, p, dt) => {
    const t = state.clock.elapsedTime;
    const st = stageAt(p);
    if (st !== stage) setStage(st);

    // Cut flashes (+ motion blur via aberration in TransitionDriver).
    let flash = 0;
    for (const c of CUTS) flash = Math.max(flash, Math.pow(Math.max(0, 1 - Math.abs(p - c) / 0.02), 1.5));
    fx.flash = flash;
    fx.flashColor = '#E8ECF5';

    const scene = state.scene;
    scene.fog = st === 'city' ? fogs.city : st === 'clouds' ? fogs.clouds : null;
    if (st === 'room') {
      const e = smoothstep(0, CUTS[0], p);
      sample.pos.set(0.1 * e, S.y + e * 0.4, S.z + 0.02 + Math.pow(e, 1.6) * 3.6);
      sample.tgt.set(0, S.y - e * 0.05, S.z - 0.4);
      sample.fov = 30 + e * 14;
      applyCamera(state.camera, sample, t, { near: 0.004, far: 40, life: 0.3 });
    } else if (st === 'city') {
      const e = smoothstep(CUTS[0], CUTS[1], p);
      sample.pos.set(0, WIN.y + Math.pow(e, 1.4) * 150, WIN.z + 1 + e * 260);
      sample.tgt.set(0, WIN.y * (1 - e), WIN.z - 20 + e * 120);
      sample.fov = 40 + e * 20;
      applyCamera(state.camera, sample, t, { near: 0.1, far: 900, life: 0.3 });
    } else if (st === 'clouds') {
      const e = smoothstep(CUTS[1], CUTS[2], p);
      sample.pos.set(0, -230 + e * 240, 0);
      sample.tgt.set(0, -240 + e * 240, -4);
      sample.fov = 62;
      applyCamera(state.camera, sample, t, { near: 0.1, far: 500, life: 0.3 });
    } else {
      const e = smoothstep(CUTS[2], RETURN_ORBIT_AT, p);
      samplePath(ORBIT_KEYS, 1 - e, sample);
      // Final orbit hold: a slow drift so the footer never feels dead.
      const idle = smoothstep(RETURN_ORBIT_AT, 1, p);
      sample.pos.x += Math.sin(t * 0.1) * 0.08 * idle;
      sample.pos.y += idle * 0.15;
      sample.pos.z += idle * 0.5;
      applyCamera(state.camera, sample, t, { near: 0.0015, far: 400, life: 1 });
      beam.current = smoothstep(CUTS[2] + 0.04, RETURN_ORBIT_AT + 0.06, p);
      spin.current += dt * 0.02 * idle;
      if (earth.current) earth.current.rotation.y = spin.current;
    }
    fx.focus = sample.pos.distanceTo(sample.tgt);
    fx.focusRange = 4;
  });

  return (
    <group visible={active}>
      {stage === 'room' && (
        <group>
          <DeskScene mode="realm" />
        </group>
      )}
      {stage === 'city' && (
        <group>
          <ambientLight intensity={0.2} />
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[900, 900]} />
            <meshBasicMaterial color="#05060d" />
          </mesh>
          <CityField blocks={blocks} />
          <CityLights count={6000} extent={300} y={0.5} size={1.5} />
          <mesh position={WIN}>
            <planeGeometry args={[2.6, 3.2]} />
            <meshBasicMaterial color="#FFB547" toneMapped={false} />
          </mesh>
        </group>
      )}
      {stage === 'clouds' && (
        <group>
          <CloudField count={clouds} box={[[-50, 50], [-210, 5], [-50, 50]]} size={[14, 36]} tint="#7f93b8" opacity={0.8} seed={5} />
          <CityLights count={5000} y={-268} extent={240} size={3} />
        </group>
      )}
      {stage === 'earth' && (
        <group>
          <ambientLight intensity={0.15} />
          <Stars count={stars} />
          <group ref={earth}>
            <Earth />
            <SunFlare />
            <KolkataMarker />
            <group position={SAT_POS} rotation={[0.3, 0.8, 0]}>
              <Satellite />
            </group>
          </group>
        </group>
      )}
    </group>
  );
}
