import { useMemo } from 'react';
import { projects } from '../content/projects';
import { useExperience } from '../store/useExperience';

export function useVisibleProjects() {
  const filter = useExperience((s) => s.projectFilter);
  return useMemo(() => (filter === 'all' ? projects : projects.filter((p) => p.status === filter)), [filter]);
}

export function visibleProjectsNow() {
  const filter = useExperience.getState().projectFilter;
  return filter === 'all' ? projects : projects.filter((p) => p.status === filter);
}
