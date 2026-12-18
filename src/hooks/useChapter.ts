import { useEffect, useRef, useState } from 'react';
import type { ChapterId } from '../config/chapters';
import { localProgress, subscribeScroll } from '../core/scroll';

/**
 * Global progress → chapter-local progress, in one place.
 * Calls `onChange` (no re-render) for every scroll update.
 */
export function useLocalProgress(id: ChapterId, onChange: (local: number) => void) {
  const cb = useRef(onChange);
  cb.current = onChange;
  useEffect(() => subscribeScroll(() => cb.current(localProgress(id))), [id]);
}

/** Discrete index derived from local progress — re-renders only when it changes. */
export function useLocalIndex(id: ChapterId, map: (local: number) => number) {
  const [index, setIndex] = useState(-1);
  const mapRef = useRef(map);
  mapRef.current = map;
  useLocalProgress(id, (p) => {
    const i = mapRef.current(p);
    setIndex((prev) => (prev === i ? prev : i));
  });
  return index;
}
