import { skills } from '../content/skills';
import { inProgress } from '../content/lab';
import { achievements } from '../content/achievements';
export type ChapterId =
  | 'orbit'
  | 'descent'
  | 'origin'
  | 'room'
  | 'core'
  | 'built'
  | 'lab'
  | 'signals'
  | 'transmit';

export type TransitionKind = 'scale' | 'dissolve' | 'flash' | 'none';

export type ChapterDef = {
  id: ChapterId;
  /** Altimeter / menu label. */
  label: string;
  /** Film-script title. */
  title: string;
  /** Section heading used for aria-labelledby. */
  heading: string;
  /** Scroll length in viewport heights. `built` is computed from the project count. */
  vh: number;
  /** Whether the chapter gets a labelled tick on the altimeter. */
  tick: boolean;
  /** How this chapter hands off to the next one. */
  out: { kind: TransitionKind; color: string };
  /** Altimeter readout at local progress 0 and 1. */
  alt: [number, number];
  /** Accent used for menu previews and fallback art direction. */
  tone: string;
};

/** Altitudes in metres. Negative values read as "inside the machine". */
export const DIGITAL = -1e9;

export const CHAPTERS: ChapterDef[] = [
  { id: 'orbit', label: 'Home', title: 'Introduction', heading: 'Rajdeep Biswas', vh: 240, tick: true, out: { kind: 'scale', color: '#d8ecff' }, alt: [35_786_000, 12_000], tone: '#3EF2FF' },
  { id: 'descent', label: 'About', title: 'About Me', heading: 'About', vh: 260, tick: true, out: { kind: 'none', color: '#0B1020' }, alt: [12_000, 320], tone: '#9fb6d8' },
  { id: 'origin', label: 'Origin', title: 'Experience & Education', heading: 'Experience & Education', vh: 380, tick: true, out: { kind: 'scale', color: '#FFB547' }, alt: [320, 18], tone: '#FFB547' },
  { id: 'room', label: 'Workspace', title: 'Workspace', heading: 'Workspace', vh: 200, tick: false, out: { kind: 'scale', color: '#3EF2FF' }, alt: [18, 0.4], tone: '#FFB547' },
  { id: 'core', label: 'Skills', title: 'Technical Skills', heading: 'Skills', vh: 0, tick: true, out: { kind: 'flash', color: '#3EF2FF' }, alt: [0, -0.001], tone: '#3EF2FF' },
  { id: 'built', label: 'Projects', title: 'Selected Projects', heading: 'Projects', vh: 0, tick: true, out: { kind: 'dissolve', color: '#05070D' }, alt: [DIGITAL, DIGITAL], tone: '#3EF2FF' },
  { id: 'lab', label: 'In Progress', title: 'Currently Building', heading: 'In Progress', vh: 0, tick: true, out: { kind: 'flash', color: '#FFD27A' }, alt: [DIGITAL, DIGITAL], tone: '#FFD27A' },
  { id: 'signals', label: 'Achievements', title: 'Achievements & Certifications', heading: 'Achievements', vh: 0, tick: true, out: { kind: 'flash', color: '#E8ECF5' }, alt: [DIGITAL, DIGITAL], tone: '#E8ECF5' },
  { id: 'transmit', label: 'Contact', title: 'Get in Touch', heading: 'Contact', vh: 320, tick: true, out: { kind: 'flash', color: '#3EF2FF' }, alt: [0, 35_786_000], tone: '#3EF2FF' },
];

export const BUILT_INTRO_VH = 80;
export const BUILT_PER_PROJECT_VH = 160;

export const chapterIndex = (id: ChapterId) => CHAPTERS.findIndex((c) => c.id === id);

export function chapterVh(def: ChapterDef, projectCount: number) {
  if (def.id === 'built') return BUILT_INTRO_VH + BUILT_PER_PROJECT_VH * Math.max(1, projectCount);
  // Radial chapters: length follows item count so each item gets the same unhurried scroll.
  if (def.id === 'core') return 90 + 58 * Math.max(1, skills.length);
  if (def.id === 'lab') return 90 + 75 * Math.max(1, inProgress.length);
  if (def.id === 'signals') return 70 + 45 * (achievements.length + 1);
  return def.vh;
}

export function formatAltitude(m: number): string {
  if (m <= DIGITAL / 2) return '−∞ / DIGITAL';
  if (m < 0) return `−${Math.max(1, Math.round(-m * 1e6)).toLocaleString('en-IN')} µm`;
  if (m >= 1000) return `${Math.round(m / 1000).toLocaleString('en-IN')} km`;
  if (m >= 10) return `${Math.round(m)} m`;
  return `${m.toFixed(1)} m`;
}
