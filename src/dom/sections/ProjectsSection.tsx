import { useRef } from 'react';
import { Chapter } from './Chapter';
import { statusLabel, type Project } from '../../content/projects';
import { builtLayout } from '../../config/timeline';
import { Copy, HudButton, HudFrame, HudLink, Icon } from '../ui/primitives';
import { useScrub, windowed } from '../../hooks/useScrub';
import { useVisibleProjects } from '../../hooks/useVisibleProjects';
import { isRealUrl } from '../../content/placeholder';
import { openProject } from '../../core/router';
import { useExperience, type ProjectFilter } from '../../store/useExperience';
import { scrollToChapter } from '../../core/scroll';

const FILTERS: { id: ProjectFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'in-development', label: 'In dev' },
  { id: 'experiment', label: 'Experiments' },
];

const pad = (n: number) => String(n).padStart(2, '0');

export function ProjectsSection() {
  const ref = useRef<HTMLElement>(null);
  const list = useVisibleProjects();
  const filter = useExperience((s) => s.projectFilter);
  const layout = builtLayout(list.length);

  useScrub(
    ref,
    (tl, el) => {
      windowed(tl, '.built__intro', 0, layout.intro * 0.85, { fade: 0.03 });
      windowed(tl, '.built__filters', layout.intro * 0.2, 0.985, { fade: 0.02, y: -10 });
      list.forEach((_, i) => {
        const s = layout.seg(i);
        const span = s.b - s.a;
        windowed(tl, el.querySelector(`[data-pi="${i}"] .built__index`), s.a + span * 0.05, s.b - span * 0.05, { fade: span * 0.08, y: 10 });
        windowed(tl, el.querySelector(`[data-pi="${i}"] .built__panel`), s.a + span * 0.32, s.a + span * 0.82, { fade: span * 0.08, x: 36, y: 0 });
      });
    },
    [list.length, filter],
  );

  const setFilter = (f: ProjectFilter) => {
    if (f === filter) return;
    useExperience.setState({ projectFilter: f });
    requestAnimationFrame(() => {
      useExperience.setState((s) => ({ layoutVersion: s.layoutVersion + 1 }));
      scrollToChapter('built', layout.intro * 0.9);
    });
  };

  return (
    <Chapter id="built" ref={ref}>
      <header className="built__intro">
        <p className="mono label" data-decode="">Selected work</p>
        <h2 id="h-built" className="h2 display">
          <span className="mask">
            <span className="mask__in">Projects</span>
          </span>
        </h2>
        <p className="built__lede">Each portal is a project I've shipped or am building. Open one for the full case study.</p>
      </header>

      <div className="built__filters mono" role="group" aria-label="Filter projects by status">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className="filter-btn" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} data-magnetic>
            {f.label}
          </button>
        ))}
      </div>

      {list.length === 0 && <p className="built__empty mono">No projects with this status yet. Choose “All” to see every build.</p>}

      <ol className="built__list">
        {list.map((p, i) => (
          <li key={p.slug} data-pi={i} className="built__item">
            <p className="built__index mono" aria-hidden="true">
              {pad(i + 1)} / {pad(list.length)}
            </p>
            <ProjectPanel project={p} />
          </li>
        ))}
      </ol>
    </Chapter>
  );
}

function ProjectPanel({ project: p }: { project: Project }) {
  return (
    <HudFrame as="article" className="panel built__panel" label={statusLabel[p.status]}>
      <div className="built__head">
        <span className={`badge badge--${p.status} mono`}>{statusLabel[p.status]}</span>
        <span className="mono built__year">
          <Copy text={p.year} />
        </span>
      </div>
      <h3 className="h3 built__title">{p.title}</h3>
      <Copy as="p" className="built__tagline" text={p.tagline} />
      <p className="mono built__role">
        Role · <Copy text={p.role} />
      </p>
      <ul className="chips" aria-label="Tech stack">
        {p.stack.map((s, k) => (
          <li key={k} className="chip mono">
            <Copy text={s} />
          </li>
        ))}
      </ul>
      <div className="built__actions">
        {isRealUrl(p.liveUrl) && <HudLink label="View live" variant="solid" href={p.liveUrl} target="_blank" rel="noopener noreferrer" icon={<Icon name="external" />} />}
        <HudButton label="Case study" onClick={() => openProject(p.slug)} cursor="open" aria-haspopup="dialog" />
      </div>
    </HudFrame>
  );
}
