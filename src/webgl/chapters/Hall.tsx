import { useMemo } from 'react';
import { applyCamera, createSample } from '../camera/path';
import { useChapterEnv, useChapterFrame, type ChapterProps } from '../useChapterFrame';
import { fx } from '../../core/fx';

/**
 * CH 08 — Achievements. No 3D backdrop: the card carousel is the whole scene.
 * The chapter only holds a still camera and the dark environment colour.
 */
export default function Hall({ active }: ChapterProps) {
  const sample = useMemo(createSample, []);
  useChapterEnv(active, '#06070d', ['#06070d', 12, 60]);
  useChapterFrame('signals', active, (state) => {
    sample.pos.set(0, 3, 12);
    sample.tgt.set(0, 3, 0);
    sample.fov = 44;
    sample.roll = 0;
    applyCamera(state.camera, sample, state.clock.elapsedTime, { near: 0.05, far: 100, life: 0, parallax: 0 });
    fx.focus = 12;
    fx.focusRange = 6;
  });
  return <group visible={active} />;
}
