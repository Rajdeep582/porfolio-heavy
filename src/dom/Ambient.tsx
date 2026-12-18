import { useEffect, useRef } from 'react';
import { useExperience } from '../store/useExperience';
import type { Howl } from 'howler';

/** Ambient bed. Off by default; choice remembered in localStorage. Howler loads lazily. */
export function Ambient() {
  const on = useExperience((s) => s.audioOn);
  const howl = useRef<Howl | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (on) {
      import('howler').then(({ Howl }) => {
        if (cancelled) return;
        if (!howl.current) howl.current = new Howl({ src: ['/audio/ambient.webm', '/audio/ambient.mp3'], loop: true, volume: 0, html5: false });
        const h = howl.current;
        if (!h.playing()) h.play();
        h.fade(h.volume(), 0.32, 1200);
      });
    } else if (howl.current) {
      const h = howl.current;
      h.fade(h.volume(), 0, 600);
      const t = window.setTimeout(() => h.pause(), 650);
      return () => window.clearTimeout(t);
    }
    return () => {
      cancelled = true;
    };
  }, [on]);

  useEffect(
    () => () => {
      howl.current?.unload();
    },
    [],
  );
  return null;
}

/** Live toast region ("Email copied"). */
export function Toast() {
  const toast = useExperience((s) => s.toast);
  return (
    <div className={`toast mono${toast ? ' is-on' : ''}`} role="status" aria-live="polite">
      {toast && (
        <>
          <span className="toast__dot" aria-hidden="true" />
          {toast}
        </>
      )}
    </div>
  );
}

/** Animated film grain (2–4% opacity) across the whole site. */
export function Grain() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const ctx = c.getContext('2d');
    if (!ctx || !ref.current) return;
    const img = ctx.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    ref.current.style.backgroundImage = `url(${c.toDataURL('image/png')})`;
  }, []);
  return <div ref={ref} className="grain" aria-hidden="true" />;
}
