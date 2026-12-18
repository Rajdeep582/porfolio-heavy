/** Loading signals shared between the lazy WebGL chunk and the DOM loader. */
export const loadState = {
  /** WebGL chunk downloaded and mounted. */
  chunk: false,
  /** 0–1 asset progress from the three.js loading manager. */
  assets: 0,
  /** Boot shader compile in flight (rendering waits so nothing compiles synchronously). */
  compiling: false,
  /** Loader exit has started: the scene must render again for the reveal. */
  revealing: false,
};
