/** Add ?debug to the URL for frame statistics. It works in production builds, to measure real phones. */
export const debugEnabled = new URLSearchParams(window.location.search).has('debug');

export interface DebugInfo {
  fps: number;
  worstMs: number;
  drawCalls: number;
  triangles: number;
  pixelRatio: number;
  /** Where the hero is on the page in CSS pixels, so that end-to-end tests can tap them. */
  hero: { x: number; y: number };
}

export const debugInfo: DebugInfo = {
  fps: 0,
  worstMs: 0,
  drawCalls: 0,
  triangles: 0,
  pixelRatio: 1,
  hero: { x: 0, y: 0 },
};

if (debugEnabled) Object.assign(window, { __debug: debugInfo });
