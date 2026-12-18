import { P } from './placeholder';

/**
 * Proficiency 0–100 per tool. Not set yet: each bar shows an animated
 * "not rated" track until you replace the placeholder with a number.
 */
export type Skill = { name: string; level: number | string };

export type SkillCluster = {
  id: string;
  name: string;
  /** Short code shown on the card. */
  code: string;
  items: Skill[];
  /** Card accent gradient [from, to]. */
  accent: [string, string];
};

const unrated = P('0–100');
const s = (name: string, level: number | string = unrated): Skill => ({ name, level });

export const skills: SkillCluster[] = [
  {
    id: 'languages',
    name: 'Programming Languages',
    code: 'LNG',
    items: [s('Java'), s('Python'), s('C'), s('JavaScript')],
    accent: ['#3EF2FF', '#3d7bff'],
  },
  {
    id: 'frontend',
    name: 'Frontend',
    code: 'FRT',
    items: [s('HTML'), s('CSS'), s('React.js')],
    accent: ['#ff7ad9', '#8b5cff'],
  },
  {
    id: 'backend',
    name: 'Backend & Frameworks',
    code: 'BKD',
    items: [s('Java Spring Boot'), s('Java Full Stack'), s('MEAN Stack'), s('MERN Stack'), s('Node.js'), s('Express.js')],
    accent: ['#7CFF6B', '#16c8a4'],
  },
  {
    id: 'databases',
    name: 'Databases',
    code: 'DAT',
    items: [s('MySQL'), s('MongoDB'), s('PostgreSQL')],
    accent: ['#FFB547', '#ff6b3d'],
  },
  {
    id: 'ai',
    name: 'AI / ML',
    code: 'AIM',
    items: [s('Machine Learning'), s('Recommendation Systems'), s('Model Development'), s('Data Analysis')],
    accent: ['#c792ea', '#3EF2FF'],
  },
  {
    id: 'tools',
    name: 'Tools & Testing',
    code: 'TLS',
    items: [s('Git'), s('GitHub'), s('Docker'), s('Postman'), s('Playwright')],
    accent: ['#5ee7ff', '#7CFF6B'],
  },
  {
    id: 'security',
    name: 'Security',
    code: 'SEC',
    items: [s('Cybersecurity'), s('Ethical Hacking')],
    accent: ['#ff4d6d', '#ffb547'],
  },
];
