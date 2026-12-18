import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CHAPTERS } from '../../config/chapters';
import { nearestBoundary } from '../../core/scroll';
import { fx } from '../../core/fx';
import { smoothstep } from '../camera/path';

/**
 * Hides every chapter handoff. Near a boundary the veil (light flash or dark
 * dissolve) ramps to full exactly at the cut frame, together with a bloom flash
 * and chromatic aberration, so world-scale resets are never visible.
 */
const WINDOW_VH = 0.16;

export function TransitionDriver() {
  const veil = useRef<HTMLElement | null>(null);
  const last = useRef({ o: -1, c: '' });

  useEffect(() => {
    veil.current = document.getElementById('veil');
    return () => {
      if (veil.current) veil.current.style.opacity = '0';
    };
  }, []);

  useFrame(() => {
    const { distVh, from } = nearestBoundary();
    let v = 0;
    let color = fx.flashColor;
    let aberr = 0;
    if (from >= 0) {
      const kind = CHAPTERS[from].out.kind;
      const d = kind === 'none' ? Infinity : Math.abs(distVh);
      const w = kind === 'dissolve' ? WINDOW_VH * 1.3 : WINDOW_VH;
      v = 1 - smoothstep(0, w, d);
      v = kind === 'flash' ? Math.pow(v, 2.2) : Math.pow(v, 1.4);
      color = CHAPTERS[from].out.color;
      aberr = 0;
    }
    if (fx.navFlash > v) {
      v = fx.navFlash;
      color = fx.navColor;
    }
    if (fx.flash > v) {
      v = fx.flash;
      color = fx.flashColor;
    }
    // Chapter-owned flash is per-frame: chapters re-assert it every frame they are active.
    fx.flash = 0;
    fx.veil = v;
    fx.aberration = aberr;
    // No bloom/aberration spikes on handoffs: they showed up as blocky, pixelated flashes.
    fx.bloom = 0;

    const el = veil.current;
    if (!el) return;
    const o = Math.round(v * 1000) / 1000;
    if (o !== last.current.o) {
      el.style.opacity = String(o);
      last.current.o = o;
    }
    if (color !== last.current.c) {
      el.style.backgroundColor = color;
      last.current.c = color;
    }
  });
  return null;
}
