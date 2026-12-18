import { useEffect } from 'react';
import { useExperience } from '../store/useExperience';

/** Tracks the OS-level prefers-reduced-motion setting. */
export function useReducedMotion() {
  const setSystem = useExperience((s) => s.setSystemReducedMotion);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setSystem(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [setSystem]);
  return useExperience((s) => s.systemReducedMotion || s.userReducedMotion);
}
