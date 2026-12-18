import { useRef } from 'react';
import { Chapter } from './Chapter';
import { journey } from '../../content/journey';
import { originSpans } from '../../config/timeline';
import { Copy } from '../ui/primitives';
import { useScrub, windowed } from '../../hooks/useScrub';
import { isPlaceholder } from '../../content/placeholder';

export function JourneySection() {
  const ref = useRef<HTMLElement>(null);
  const spans = originSpans(journey.length);

  useScrub(ref, (tl, el) => {
    windowed(tl, '.journey__rail', 0.04, 0.94, { y: 0, x: -20, fade: 0.04 });
    spans.forEach((s, i) => {
      windowed(tl, el.querySelector(`[data-m="${i}"]`), s.a, s.b, { x: 30, y: 0, fade: 0.04 });
      tl.to(el.querySelector(`[data-tick="${i}"]`), { '--fill': 1, color: '#E8ECF5', duration: 0.03 }, s.c - 0.03);
    });
    tl.fromTo('.journey__rail-fill', { scaleY: 0 }, { scaleY: 1, duration: spans[spans.length - 1].c - spans[0].c }, spans[0].c);
  });

  return (
    <Chapter id="origin" ref={ref}>
      {/* No on-screen title here: the descent flows straight into the city. (Kept for screen readers.) */}
      <h2 id="h-origin" className="sr-only">
        Experience and education
      </h2>

      <nav className="journey__rail mono" aria-label="Journey milestones">
        <span className="journey__rail-track" aria-hidden="true">
          <span className="journey__rail-fill" />
        </span>
        <ol>
          {journey.map((m, i) => (
            <li key={i} data-tick={i}>
              {isPlaceholder(m.year) ? <span className="ph">{`#${i + 1}`}</span> : m.year}
            </li>
          ))}
        </ol>
      </nav>

      <ol className="journey__cards">
        {journey.map((m, i) => (
          <li key={i} data-m={i} className="journey__item">
            <article className="caption journey__card">
              <span className="caption__rule" aria-hidden="true" />
              <p className="mono journey__year">
                <span className="journey__num">{String(i + 1).padStart(2, '0')}</span>
                <Copy text={m.year} />
              </p>
              <h3 className="h3 journey__title">
                <Copy text={m.title} />
              </h3>
              <p className="journey__org">
                <Copy text={m.org} /> · <Copy text={m.location} />
              </p>
              <Copy as="p" className="journey__summary" text={m.summary} />
              {m.points && (
                <ul className="journey__points mono">
                  {m.points.map((p, k) => (
                    <li key={k}>
                      <Copy text={p} />
                    </li>
                  ))}
                </ul>
              )}
              {m.tags.length > 0 && (
                <ul className="caption__tags mono" aria-label="Tags">
                  {m.tags.map((t) => (
                    <li key={t}>
                      <Copy text={t} />
                    </li>
                  ))}
                </ul>
              )}
            </article>
          </li>
        ))}
      </ol>
    </Chapter>
  );
}
