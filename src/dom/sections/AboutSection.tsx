import { useRef } from 'react';
import { Chapter } from './Chapter';
import { profile } from '../../content/profile';
import { Copy } from '../ui/primitives';
import { useScrub, windowed } from '../../hooks/useScrub';

export function AboutSection() {
  const ref = useRef<HTMLElement>(null);
  useScrub(ref, (tl) => {
    windowed(tl, '.about__card', 0.38, 0.66, { x: 40, y: 0, fade: 0.06 });
  });

  return (
    <Chapter id="descent" ref={ref}>
      <h2 id="h-descent" className="sr-only">
        About
      </h2>
      <ul className="about__lines webgl-visually-hidden">
        {profile.aboutLines.map((line, i) => (
          <li key={i} className="about__line display">
            <Copy text={line} />
          </li>
        ))}
      </ul>

      <aside className="caption caption--about about__card">
        <span className="caption__rule" aria-hidden="true" />
        <div className="about__portrait">
          {profile.portrait ? (
            <img src={profile.portrait} alt={`Portrait of ${profile.name}`} width={320} height={400} loading="lazy" decoding="async" />
          ) : (
            <div className="about__portrait-ph">
              <span className="about__orbit" />
            </div>
          )}
        </div>
        <div className="about__meta">
          <p className="about__name">{profile.name}</p>
          <p className="mono about__role">
            {profile.currentRole.title} · {profile.currentRole.org}
          </p>
          <Copy as="p" className="about__bio" text={profile.bio} />
        </div>
      </aside>
    </Chapter>
  );
}
