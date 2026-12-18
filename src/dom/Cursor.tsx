import { useEffect, useRef } from 'react';
import { selectMode, useExperience } from '../store/useExperience';

/** Desktop-only ring cursor: magnetises to buttons, labels portals with VIEW. */
export function Cursor() {
  const mode = useExperience(selectMode);
  const label = useExperience((s) => s.cursor);
  const ref = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const domLabel = useRef('');
  const fine = typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const enabled = fine && mode !== 'fallback' && mode !== null;

  useEffect(() => {
    if (!enabled) return;
    document.documentElement.classList.add('has-cursor');
    const el = ref.current!;
    const pos = { x: innerWidth / 2, y: innerHeight / 2 };
    const target = { x: pos.x, y: pos.y, w: 28, h: 28 };
    let magnet: HTMLElement | null = null;
    let raf = 0;

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      el.classList.add('is-visible');
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-magnetic], a, button, [data-cursor]');
      magnet = t && t.hasAttribute('data-magnetic') ? t : null;
      domLabel.current = t?.dataset.cursor ?? '';
      if (magnet) {
        const r = magnet.getBoundingClientRect();
        target.x = r.left + r.width / 2 + (e.clientX - (r.left + r.width / 2)) * 0.18;
        target.y = r.top + r.height / 2 + (e.clientY - (r.top + r.height / 2)) * 0.18;
        target.w = Math.min(r.width + 14, 260);
        target.h = Math.min(r.height + 12, 90);
      } else {
        target.x = e.clientX;
        target.y = e.clientY;
        target.w = target.h = 28;
      }
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const onLeave = () => el.classList.remove('is-visible');
    const loop = () => {
      pos.x += (target.x - pos.x) * 0.22;
      pos.y += (target.y - pos.y) * 0.22;
      const lab = useExperience.getState().cursor || domLabel.current;
      const big = lab === 'view' || lab === 'open';
      const w = big ? 84 : target.w;
      const h = big ? 84 : target.h;
      el.style.transform = `translate3d(${pos.x - w / 2}px, ${pos.y - h / 2}px, 0)`;
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      el.dataset.mode = magnet && !big ? 'magnet' : big ? 'label' : 'dot';
      if (textRef.current) textRef.current.textContent = big ? lab.toUpperCase() : lab === 'drag' ? 'DRAG' : '';
      // Idle when settled: no per-frame work while the pointer is still.
      const moving = Math.abs(target.x - pos.x) > 0.1 || Math.abs(target.y - pos.y) > 0.1;
      raf = moving || lab ? requestAnimationFrame(loop) : 0;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    raf = requestAnimationFrame(loop);
    return () => {
      document.documentElement.classList.remove('has-cursor');
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      cancelAnimationFrame(raf);
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <div ref={ref} className="cursor" aria-hidden="true" data-label={label}>
      <span ref={textRef} className="cursor__text mono" />
    </div>
  );
}
