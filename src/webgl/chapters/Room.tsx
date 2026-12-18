import { useMemo, useRef } from 'react';
import { Color } from 'three';
import { applyCamera, createSample, samplePath, smoothstep, type CamKey } from '../camera/path';
import { useChapterEnv, useChapterFrame, type ChapterProps } from '../useChapterFrame';
import { DeskScene, SCREEN_CENTER } from '../parts/DeskScene';
import { fx } from '../../core/fx';

const S = SCREEN_CENTER;

/** CH 04 — The Room · "The Workstation". Slow dolly across the desk, then push into the laptop screen. */
const ROOM_KEYS: CamKey[] = [
  { t: 0, pos: [0.2, 1.2, 2.5], tgt: [0, 0.86, 0], fov: 38 },
  { t: 0.16, pos: [0.42, 1.06, 1.25], tgt: [0, 0.84, -0.08], fov: 36 },
  { t: 0.45, pos: [-0.5, 0.99, 0.72], tgt: [0.04, 0.84, -0.12], fov: 33 },
  { t: 0.72, pos: [0.06, 0.92, 0.46], tgt: [S.x, S.y, S.z], fov: 32 },
  { t: 0.92, pos: [0, S.y, S.z + 0.08], tgt: [S.x, S.y, S.z - 0.3], fov: 30 },
  { t: 1, pos: [0, S.y, S.z + 0.012], tgt: [S.x, S.y, S.z - 0.3], fov: 26 },
];

export default function Room({ active }: ChapterProps) {
  const sample = useMemo(createSample, []);
  const pixel = useRef(1);
  const draw = useRef(0);

  useChapterEnv(active, '#04050a', ['#04050a', 2.5, 9]);

  useChapterFrame('room', active, (state, p) => {
    samplePath(ROOM_KEYS, p, sample);
    applyCamera(state.camera, sample, state.clock.elapsedTime, { near: 0.004, far: 30, life: 1 - smoothstep(0.7, 0.95, p), parallax: 0.5 });
    // Screen pixels grow into voxels as we push in.
    pixel.current = 1 + Math.pow(smoothstep(0.74, 1, p), 2) * 96;
    draw.current = smoothstep(0.02, 0.4, p);
    fx.focus = sample.pos.distanceTo(S);
    fx.focusRange = 0.25;
  });

  return (
    <group visible={active}>
      <DeskScene pixel={pixel} signalDraw={draw} />
      {/* The glass we flew through */}
      <group position={[0, 1.1, 1.95]}>
        <mesh>
          <planeGeometry args={[1.6, 1.3]} />
          <meshBasicMaterial color={new Color('#9fc4ff')} transparent opacity={0.04} depthWrite={false} />
        </mesh>
        {[
          [0, 0.65, 1.6, 0.03],
          [0, -0.65, 1.6, 0.03],
          [-0.8, 0, 0.03, 1.3],
          [0.8, 0, 0.03, 1.3],
          [0, 0, 0.02, 1.3],
        ].map(([x, y, w, h], i) => (
          <mesh key={i} position={[x, y, 0]}>
            <boxGeometry args={[w, h, 0.04]} />
            <meshStandardMaterial color="#14161f" roughness={0.6} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
