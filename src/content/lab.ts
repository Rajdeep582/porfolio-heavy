import { P } from './placeholder';

export type WorkKind = 'Project' | 'Research' | 'Certification' | 'Learning';
/** Ring colour per kind (In Progress orrery + card swatch). */
export const KIND_COLOR: Record<WorkKind, string> = {
  Project: '#3EF2FF',
  Research: '#c792ea',
  Certification: '#FFB547',
  Learning: '#7CFF6B',
};

export type WorkStatus = 'Researching' | 'Prototyping' | 'Building' | 'Testing' | 'Studying';

/**
 * "In Progress" — work currently under way (side projects, research,
 * certifications, courses). Each entry is shown as a card and as a 3D object
 * that renders from wireframe to solid in proportion to its progress.
 */
export type WorkItem = {
  name: string;
  kind: WorkKind;
  status: WorkStatus;
  summary: string;
  /** 0–1. A placeholder string shows an empty meter. */
  progress: number | string;
  stack: string[];
  /** e.g. 'Oct 2026'. */
  started?: string;
};

export const inProgress: WorkItem[] = [
  {
    name: 'Salesforce Agentforce Revenue Management Cloud',
    kind: 'Learning',
    status: 'Studying',
    summary: 'Accenture training stream: Salesforce revenue lifecycle, from quote to cash, on Agentforce.',
    progress: P('0.0–1.0'),
    stack: ['Salesforce', 'Agentforce', 'Revenue Cloud'],
    started: P('month year'),
  },
  { name: P('project name'), kind: 'Project', status: 'Building', summary: P('one-line summary of what it does'), progress: P('0.0–1.0'), stack: [P('tech')], started: P('month year') },
  { name: P('certification name'), kind: 'Certification', status: 'Studying', summary: P('issuer and focus area'), progress: P('0.0–1.0'), stack: [P('domain')], started: P('month year') },
];
