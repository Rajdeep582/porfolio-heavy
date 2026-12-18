import { P } from './placeholder';

export type ProjectStatus = 'live' | 'in-development' | 'experiment';

export type Project = {
  slug: string;
  title: string;
  tagline: string;
  status: ProjectStatus;
  year: string;
  role: string;
  stack: string[];
  /** Optional. The "View live" button is hidden when absent or a placeholder. */
  liveUrl?: string;
  caseStudy: { problem: string; approach: string; outcome: string; highlights: string[]; architecture?: string };
  /**
   * poster: 1600×1000 (AVIF/WebP/SVG) · gallery: 1920px wide · video: ≤ 4 MB, 8–12 s muted loop (H.264/WebM)
   * All paths are relative to /public.
   */
  media: { poster: string; video?: string; gallery: string[] };
  /** Per-project tint of the portal glow. */
  accent?: string;
};

/**
 * Add a project = add one object here + its images in /public/images/projects.
 * No component edits needed. NEVER add GitHub/source-code links.
 */
export const projects: Project[] = [
  {
    slug: 'jewellery-commerce',
    title: 'Jewellery Commerce',
    tagline: 'A complete online store and back office for a jewellery business, built end to end as a freelance project.',
    status: 'live',
    year: P('year'),
    role: 'Freelance full-stack developer',
    stack: ['MongoDB', 'Express.js', 'React', 'Node.js', 'Razorpay', 'Cloudinary', 'Google OAuth'],
    liveUrl: P('live URL'),
    caseStudy: {
      problem: 'A jewellery business needed to sell online with everything a real shop runs on: catalogue, orders, made-to-order pieces and prices that follow the metal market.',
      approach: 'Designed and built the full stack on MERN: storefront, backend APIs, database, and an admin dashboard for running the shop day to day, with payments and third-party services integrated.',
      outcome: 'An industry-level e-commerce site and its digital ecosystem, delivered for the client.',
      highlights: [
        'Admin dashboard with product, order and pricing management',
        'Custom-order flow for made-to-order jewellery',
        'Payment gateway and third-party service integrations',
      ],
      architecture: 'React frontend, Node.js + Express REST backend, MongoDB database.',
    },
    media: { poster: '/images/projects/jewellery-poster.svg', gallery: [] },
    accent: '#FFD27A',
  },
  {
    slug: 'portfolio',
    title: 'Portfolio',
    tagline: 'This site: a scroll-driven film from orbit down to my desk.',
    status: 'live',
    year: '2026',
    role: 'Design and development',
    stack: ['React', 'TypeScript', 'Three.js', 'React Three Fiber', 'GSAP', 'Lenis', 'Vite'],
    liveUrl: P('live URL'),
    caseStudy: {
      problem: 'A portfolio that reads like a story instead of a CV, while still being fast and easy to update.',
      approach: 'One persistent WebGL scene driven by native scroll, with each chapter its own 3D world and content kept in plain data files.',
      outcome: 'A cinematic, chaptered portfolio that adapts its quality to the device.',
      highlights: ['Single WebGL canvas with per-chapter scenes', 'Scroll-driven GSAP timelines with smooth Lenis scrolling', 'Quality tiers for low-end devices'],
      architecture: 'Vite + React 18 + TypeScript, React Three Fiber, GSAP ScrollTrigger, Lenis, Zustand.',
    },
    media: { poster: '/images/projects/portfolio-poster.svg', gallery: [] },
    accent: '#3EF2FF',
  },
  // Add more projects here (Spring Boot apps, AI/ML and recommendation-system work, …) — same shape as above.
];

export const statusLabel: Record<ProjectStatus, string> = {
  live: 'Live',
  'in-development': 'In development',
  experiment: 'Experiment',
};
