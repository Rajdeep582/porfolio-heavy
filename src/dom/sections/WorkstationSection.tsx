import { useRef } from 'react';
import { Chapter } from './Chapter';
import { profile } from '../../content/profile';
import { Copy } from '../ui/primitives';
import { useScrub } from '../../hooks/useScrub';

export function WorkstationSection() {
  const ref = useRef<HTMLElement>(null);
  useScrub(ref, (tl, el) => {
    const lines = el.querySelectorAll<HTMLElement>('.work__line');
    lines.forEach((line, i) => {
      const a = 0.12 + i * 0.34;
      tl.fromTo(
        line,
        { autoAlpha: 0, y: 26, scale: 1.06 },
        { autoAlpha: 1, y: 0, scale: 1, duration: 0.12, ease: 'power3.out' },
        a,
      );
      tl.to(line, { autoAlpha: 0, y: -24, duration: 0.08 }, a + 0.24);
    });
  });

  return (
    <Chapter id="room" ref={ref}>
      <h2 id="h-room" className="sr-only">
        Workstation
      </h2>
      <div className="work">
        {profile.workstationLines.map((l, i) => (
          <p key={i} className="work__line display">
            <Copy text={l} />
          </p>
        ))}
      </div>
    </Chapter>
  );
}
