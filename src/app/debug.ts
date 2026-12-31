/**
 * Add ?debug to the URL for frame statistics. It works in production builds, to measure real phones.
 * It also puts the running game on `window.__game`, the store on `window.__store` and the 3D scene on
 * `window.__scene`, for browser tests and for trying things in the console.
 */
export const debugEnabled = new URLSearchParams(window.location.search).has('debug');

/** Always measured. Only showing it needs ?debug. */
export interface DebugInfo {
  fps: number;
  worstMs: number;
  drawCalls: number;
  triangles: number;
  pixelRatio: number;
  /** Whether things are left out of the picture. */
  light: boolean;
}

export const debugInfo: DebugInfo = {
  fps: 0,
  worstMs: 0,
  drawCalls: 0,
  triangles: 0,
  pixelRatio: 1,
  light: false,
};

if (debugEnabled) Object.assign(window, { __debug: debugInfo });
