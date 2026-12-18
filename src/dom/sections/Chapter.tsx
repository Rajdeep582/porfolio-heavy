import { forwardRef, type CSSProperties, type ReactNode } from 'react';
import { CHAPTERS, chapterVh, type ChapterId } from '../../config/chapters';
import { useVisibleProjects } from '../../hooks/useVisibleProjects';
import { useExperience } from '../../store/useExperience';

type Props = { id: ChapterId; children: ReactNode; after?: ReactNode; className?: string };

/**
 * Tall native-scrolling wrapper (height = N × 100svh) with a sticky stage.
 * Its scroll range drives the chapter's WebGL timeline and DOM scrubs.
 */
export const Chapter = forwardRef<HTMLElement, Props>(function Chapter({ id, children, after, className = '' }, ref) {
  const def = CHAPTERS.find((c) => c.id === id)!;
  const projects = useVisibleProjects();
  const len = chapterVh(def, projects.length);
  const active = useExperience((s) => s.chapter === id);
  return (
    <section
      ref={ref}
      id={`ch-${id}`}
      className={`chapter chapter--${id}${active ? ' is-active' : ''} ${className}`}
      style={{ '--len': len } as CSSProperties}
      aria-labelledby={`h-${id}`}
      data-chapter={id}
    >
      <div className="stage">
        <div className="fb-art" aria-hidden="true" />
        {id !== 'orbit' && id !== 'transmit' && (
          <span className="ch-num" aria-hidden="true">
            {String(CHAPTERS.indexOf(def) + 1).padStart(2, '0')}
          </span>
        )}
        {children}
      </div>
      {after}
    </section>
  );
});
