import { create } from 'zustand';
import type { ChapterId } from '../config/chapters';
import type { ProjectStatus } from '../content/projects';

export type QualityTier = 'high' | 'medium' | 'low';
export type Mode = QualityTier | 'fallback';
export type ProjectFilter = 'all' | ProjectStatus;
export type CursorLabel = '' | 'view' | 'drag' | 'open';
export type OverlayPhase = 'closed' | 'opening' | 'open' | 'closing';

const STORAGE = { audio: 'rb.audio', motion: 'rb.reduceMotion' };

function readBool(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}
export function writeBool(key: string, v: boolean) {
  try {
    window.localStorage.setItem(key, v ? '1' : '0');
  } catch {
    /* storage unavailable (private mode / embedded) — ignore */
  }
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

const systemReduced =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

type State = {
  chapter: ChapterId;
  /** Detected GPU tier; null until detect-gpu resolves. */
  tier: QualityTier | null;
  webgl: boolean;
  systemReducedMotion: boolean;
  userReducedMotion: boolean;
  audioOn: boolean;
  fontsReady: boolean;
  sceneReady: boolean;
  introDone: boolean;
  menuOpen: boolean;
  overlaySlug: string | null;
  overlayPhase: OverlayPhase;
  projectFilter: ProjectFilter;
  cursor: CursorLabel;
  activeSkill: string | null;
  activeMilestone: number;
  activeProject: number;
  activeAchievement: number;
  toast: string | null;
  layoutVersion: number;

  setChapter: (c: ChapterId) => void;
  setTier: (t: QualityTier) => void;
  downgradeTier: () => void;
  setUserReducedMotion: (v: boolean) => void;
  setSystemReducedMotion: (v: boolean) => void;
  setAudioOn: (v: boolean) => void;
  showToast: (msg: string) => void;
};

let toastTimer: number | undefined;

export const useExperience = create<State>((set, get) => ({
  chapter: 'orbit',
  tier: null,
  webgl: typeof window !== 'undefined' ? hasWebGL() : false,
  systemReducedMotion: !!systemReduced,
  userReducedMotion: typeof window !== 'undefined' ? readBool(STORAGE.motion) : false,
  audioOn: typeof window !== 'undefined' ? readBool(STORAGE.audio) : false,
  fontsReady: false,
  sceneReady: false,
  introDone: false,
  menuOpen: false,
  overlaySlug: null,
  overlayPhase: 'closed',
  projectFilter: 'all',
  cursor: '',
  activeSkill: null,
  activeMilestone: -1,
  activeProject: -1,
  activeAchievement: -1,
  toast: null,
  layoutVersion: 0,

  setChapter: (chapter) => get().chapter !== chapter && set({ chapter, cursor: '', activeSkill: null }),
  setTier: (tier) => set({ tier }),
  // Runtime auto-downgrade only. Never auto-upgrade mid-session.
  downgradeTier: () => {
    const t = get().tier;
    if (t === 'high') set({ tier: 'medium' });
    else if (t === 'medium') set({ tier: 'low' });
  },
  setUserReducedMotion: (v) => {
    writeBool(STORAGE.motion, v);
    set({ userReducedMotion: v });
  },
  setSystemReducedMotion: (v) => set({ systemReducedMotion: v }),
  setAudioOn: (v) => {
    writeBool(STORAGE.audio, v);
    set({ audioOn: v });
  },
  showToast: (msg) => {
    window.clearTimeout(toastTimer);
    set({ toast: msg });
    toastTimer = window.setTimeout(() => set({ toast: null }), 2200);
  },
}));

/** Rendering mode: a GPU tier, or the static fallback (no WebGL / reduced motion). */
export const selectMode = (s: State): Mode | null => {
  if (!s.webgl || s.systemReducedMotion || s.userReducedMotion) return 'fallback';
  return s.tier;
};
