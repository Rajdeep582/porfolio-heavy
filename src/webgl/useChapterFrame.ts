import { useContext, useEffect } from 'react';
import { ChapterCtx, envRegistry } from './chapterContext';
import { useFrame, useThree, type RootState } from '@react-three/fiber';
import { Color, Fog } from 'three';
import type { ChapterId } from '../config/chapters';
import { clamp01, localProgress } from '../core/scroll';

/** Runs `cb` each frame only while the chapter is active, with clamped local progress. */
export function useChapterFrame(id: ChapterId, active: boolean, cb: (state: RootState, p: number, dt: number) => void) {
  useFrame((state, dt) => {
    if (!active) return;
    cb(state, clamp01(localProgress(id)), Math.min(dt, 0.05));
  });
}

/** Sets background + fog for the chapter while it is active. */
export function useChapterEnv(active: boolean, bg: string, fog?: [string, number, number]) {
  const scene = useThree((s) => s.scene);
  const { id } = useContext(ChapterCtx);
  if (id) envRegistry.set(id, { bg, fog });
  useEffect(() => {
    if (!active) return;
    scene.background = new Color(bg);
    scene.fog = fog ? new Fog(fog[0], fog[1], fog[2]) : null;
  }, [active, bg, fog?.[0], fog?.[1], fog?.[2], scene]); // eslint-disable-line react-hooks/exhaustive-deps
}

export type ChapterProps = { active: boolean };
