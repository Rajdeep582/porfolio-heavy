import { projects } from '../content/projects';
import { useExperience } from '../store/useExperience';

const PREFIX = '#/project/';

export function slugFromHash(hash = window.location.hash): string | null {
  if (!hash.startsWith(PREFIX)) return null;
  const slug = decodeURIComponent(hash.slice(PREFIX.length)).replace(/\/$/, '');
  return projects.some((p) => p.slug === slug) ? slug : null;
}

let pushedByUs = false;

export function openProject(slug: string, push = true) {
  const s = useExperience.getState();
  if (s.overlaySlug === slug && s.overlayPhase !== 'closing') return;
  if (push && slugFromHash() !== slug) {
    window.history.pushState({ project: slug }, '', `${window.location.pathname}${window.location.search}${PREFIX}${slug}`);
    pushedByUs = true;
  }
  useExperience.setState({ overlaySlug: slug, overlayPhase: 'opening', menuOpen: false });
}

/** Close: go back in history if we pushed the entry (keeps the back button honest). */
export function closeProject() {
  if (useExperience.getState().overlayPhase === 'closed') return;
  if (pushedByUs && slugFromHash()) {
    pushedByUs = false;
    window.history.back(); // popstate → requestClose
    return;
  }
  if (slugFromHash()) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  requestClose();
}

function requestClose() {
  const s = useExperience.getState();
  if (s.overlayPhase === 'closed' || s.overlayPhase === 'closing') return;
  useExperience.setState({ overlayPhase: 'closing' });
}

export function initRouter() {
  const onPop = () => {
    const slug = slugFromHash();
    const s = useExperience.getState();
    if (slug) openProject(slug, false);
    else if (s.overlayPhase !== 'closed') {
      pushedByUs = false;
      requestClose();
    }
  };
  window.addEventListener('popstate', onPop);
  return () => window.removeEventListener('popstate', onPop);
}
