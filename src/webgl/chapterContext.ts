import { createContext, useContext } from 'react';
import { useFrame, type RootState } from '@react-three/fiber';
import type { ChapterId } from '../config/chapters';

/** Which chapter a subtree belongs to, and whether that chapter is on screen. */
export const ChapterCtx = createContext<{ id: ChapterId | null; active: { current: boolean } }>({ id: null, active: { current: true } });

/** Fog/background each chapter uses (needed to pre-compile its shaders off screen). */
export const envRegistry = new Map<ChapterId, { bg: string; fog?: [string, number, number] }>();

/**
 * useFrame that only runs while the owning chapter is on screen. Kept-alive
 * chapters cost nothing per frame when hidden.
 */
export function useActiveFrame(cb: (state: RootState, dt: number) => void, priority?: number) {
  const ctx = useContext(ChapterCtx);
  useFrame((state, dt) => {
    if (!ctx.active.current) return;
    cb(state, dt);
  }, priority);
}
