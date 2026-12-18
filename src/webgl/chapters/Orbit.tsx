import { useMemo, useRef } from 'react';
import { Group, Vector3 } from 'three';
import { useExperience } from '../../store/useExperience';
import { applyCamera, createSample, samplePath, smoothstep, type CamKey } from '../camera/path';
import { useChapterEnv, useChapterFrame, type ChapterProps } from '../useChapterFrame';
import { Earth, KOLKATA_DIR, KolkataMarker, Satellite, SUN_DIR, SunFlare } from '../parts/Earth';
import { Stars } from '../parts/Stars';
import { useTierValue } from '../useTier';
import { fx } from '../../core/fx';

const K = KOLKATA_DIR;
const k = (s: number): [number, number, number] => [K.x * s, K.y * s, K.z * s];

/** CH 01 — Orbit · "Signal Acquired". Earth in the lower third, dolly toward Kolkata, plunge into clouds. */
export const ORBIT_KEYS: CamKey[] = [
  { t: 0, pos: [0, 0.2, 4.7], tgt: [0, 1.18, 0], fov: 40 },
  { t: 0.14, pos: [0.06, 0.3, 4.35], tgt: [0, 1.1, 0], fov: 40 },
  { t: 0.36, pos: [0.38, 0.95, 3.15], tgt: k(0.7), fov: 38 },
  { t: 0.58, pos: [K.x * 1.9 + 0.12, K.y * 1.9 + 0.1, K.z * 1.9], tgt: k(1), fov: 35 },
  { t: 0.78, pos: [K.x * 1.24 + 0.03, K.y * 1.24 + 0.04, K.z * 1.24], tgt: k(0.995), fov: 38 },
  { t: 0.92, pos: k(1.075), tgt: k(0.97), fov: 44 },
  { t: 1, pos: k(1.035), tgt: k(0.94), fov: 50 },
];

export const SAT_POS = new Vector3(-0.9, 1.75, 0.55);

export default function Orbit({ active }: ChapterProps) {
  const root = useRef<Group>(null);
  const earth = useRef<Group>(null);
  const sat = useRef<Group>(null);
  const draw = useRef(0);
  const markerFade = useRef(1);
  const intro = useRef(0);
  const sample = useMemo(createSample, []);
  const stars = useTierValue({ high: 6000, medium: 3500, low: 1500 });
  const segs = useTierValue({ high: 128, medium: 96, low: 64 });
  const introDone = useExperience((s) => s.introDone);

  useChapterEnv(active, '#05070D');

  useChapterFrame('orbit', active, (state, p, dt) => {
    const t = state.clock.elapsedTime;
    // Ping arc: drawn on reveal, then held; re-energised by scroll.
    if (introDone) intro.current = Math.min(1, intro.current + dt * 0.55);
    markerFade.current = 1 - smoothstep(0.62, 0.8, p);
    // Final metres: plunge into the cloud deck (hands off seamlessly to the descent).
    fx.flash = Math.pow(smoothstep(0.86, 1, p), 1.6) * 0.92;
    fx.flashColor = '#d6e6f7';
    if (earth.current) earth.current.rotation.y = Math.sin(t * 0.05) * 0.03 * (1 - smoothstep(0, 0.3, p));
    if (sat.current) {
      sat.current.rotation.z = Math.sin(t * 0.4) * 0.2;
      sat.current.position.y = SAT_POS.y + Math.sin(t * 0.6) * 0.01;
    }
    samplePath(ORBIT_KEYS, smoothstep(0, 1, p) * 0.35 + p * 0.65, sample);
    applyCamera(state.camera, sample, t, { near: 0.0015, far: 400, life: 1 - p * 0.7, parallax: 1 - p });
    fx.focus = sample.pos.distanceTo(sample.tgt);
    fx.focusRange = 3;
  });

  return (
    <group ref={root} visible={active}>
      <ambientLight intensity={0.15} />
      <directionalLight position={[SUN_DIR.x * 10, SUN_DIR.y * 10, SUN_DIR.z * 10]} intensity={2.2} color="#fff1dc" />
      <Stars count={stars} />
      <group ref={earth}>
        <Earth segments={segs} />
        <KolkataMarker fade={markerFade} />
        <group ref={sat} position={SAT_POS} rotation={[0.3, 0.8, 0]}>
          <Satellite />
        </group>
        <SunFlare />
      </group>
    </group>
  );
}
