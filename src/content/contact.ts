import { P } from './placeholder';

export const contact = {
  headline: "Let's build something.",
  subHeadline: 'A role, a project, or a good question about the universe: my inbox is open for all three.',
  email: 'brajdeep029@gmail.com',
  linkedin: P('LinkedIn URL'),
  /** e.g. https://formspree.io/f/xxxxxxx — the form shows a clear error until this is set. */
  formEndpoint: P('form endpoint e.g. Formspree'),
  /** Put the file in /public, e.g. '/resume.pdf'. The button hides while this is a placeholder. */
  resumeUrl: P('resume.pdf'),
  builtWith: 'Built with React Three Fiber, GSAP and Lenis',
};
