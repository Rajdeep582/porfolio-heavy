import { P } from './placeholder';

export type Milestone = {
  /** Shown on the left progress rail and the billboard. */
  year: string;
  title: string;
  org: string;
  location: string;
  summary: string;
  /** 2–3 short bullets shown on the synced overlay card. */
  points?: string[];
  tags: string[];
};

/** Add a milestone = add one object here (oldest first). */
export const journey: Milestone[] = [
  {
    year: 'Jul 2025',
    title: 'B.Tech in Computer Science & Engineering (AI & ML)',
    org: 'Brainware University',
    location: 'Kolkata, West Bengal',
    summary: 'Computer Science and Engineering with a specialization in Artificial Intelligence and Machine Learning. Graduated July 2025.',
    points: ['Java full-stack, MEAN and MERN development', 'Machine learning, recommendation systems and data analysis'],
    tags: ['Computer Science', 'AI & ML'],
  },
  {
    year: 'Freelance',
    title: 'Freelance Full-Stack Developer',
    org: 'Jewellery business (client)',
    location: P('location'),
    summary: 'Designed and built an industry-level jewellery e-commerce website and its complete digital ecosystem, end to end.',
    points: [
      'Frontend, backend, database and admin dashboard',
      'Product, order, custom-order and pricing management',
      'Payments and third-party integrations on the MERN stack',
    ],
    tags: ['MERN', 'E-commerce', 'Payments'],
  },
  {
    year: P('start year'),
    title: 'Advanced Associate Software Engineer',
    org: 'Accenture',
    location: P('office location'),
    summary: 'Software engineering at Accenture, currently in the Salesforce Agentforce Revenue Management Cloud stream.',
    points: [P('responsibility 1'), P('responsibility 2')],
    tags: ['Salesforce', 'Agentforce Revenue Management Cloud'],
  },
];
