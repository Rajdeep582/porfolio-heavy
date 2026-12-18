import { P } from './placeholder';

export type Tier = 'gold' | 'silver' | 'bronze';

export type Achievement = {
  /** 'profile' = coding profile, 'badge' = earned badge, 'cert' / 'award' for later additions. */
  kind: 'profile' | 'badge' | 'cert' | 'award';
  /** Platform or issuer, shown as the card's brand line. */
  issuer: string;
  title: string;
  /** Big figure on the card (e.g. '340+'). */
  stat?: string;
  statLabel?: string;
  /** Badge medals to draw (badge cards). */
  tiers?: Tier[];
  /** Skill areas covered. */
  tags?: string[];
  date?: string;
  /** Profile / verification link. While it is a placeholder the card shows "Link coming soon". */
  url?: string;
  cta?: string;
  /** Card accent [from, to]. */
  accent?: [string, string];
};

/** Add an achievement = add one object here (the gallery and counts update themselves). */
export const achievements: Achievement[] = [
  {
    kind: 'profile',
    issuer: 'LeetCode',
    title: 'Problem solving on LeetCode',
    stat: '340+',
    statLabel: 'problems solved',
    tags: ['Data structures', 'Algorithms'],
    url: P('LeetCode profile URL'),
    cta: 'View LeetCode profile',
    accent: ['#FFB547', '#ff7a1a'],
  },
  {
    kind: 'badge',
    issuer: 'HackerRank',
    title: 'Gold badge in Java',
    tiers: ['gold'],
    tags: ['Java'],
    url: P('HackerRank profile URL'),
    cta: 'View HackerRank profile',
    accent: ['#FFD27A', '#7CFF6B'],
  },
  {
    kind: 'badge',
    issuer: 'HackerRank',
    title: 'Silver & bronze badges',
    tiers: ['silver', 'bronze'],
    tags: ['Python', 'C', 'and more'],
    url: P('HackerRank profile URL'),
    cta: 'View HackerRank profile',
    accent: ['#cfd8e6', '#d08a52'],
  },
];

export type Counter = { value: number | string; suffix?: string; label: string };

/** Numbers count up on reveal. */
export const counters: Counter[] = [
  { value: 340, suffix: '+', label: 'LeetCode problems solved' },
  { value: 1, label: 'HackerRank gold badge · Java' },
  { value: 1, label: 'freelance e-commerce platform delivered' },
];
