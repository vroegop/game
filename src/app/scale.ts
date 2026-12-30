/**
 * The interface is drawn for a page of this size, in CSS pixels. Most phones are about 70 mm wide but
 * call that anything from 320 to 430 pixels, and a browser takes some of the height for its bars. A
 * smaller page gets everything smaller, so the interface covers the same part of every phone.
 */
const DESIGN = { width: 430, height: 830 };
/** Smaller than this is hard to read and to tap. */
const SMALLEST = 0.7;

export function scaleFor(width: number, height: number): number {
  const fits = Math.min(1, width / DESIGN.width, height / DESIGN.height);
  return Math.max(SMALLEST, Math.round(fits * 100) / 100);
}

/**
 * How many pixels of the page one pixel of the interface is. CSS uses the same number as `--ui-scale`.
 * Divide a point of the page by it to place something in the interface there.
 */
export const ui = { scale: 1 };

/** Someone writes in a text field, so keys are letters and the keyboard may cover half the page. */
export const isTyping = () => document.activeElement instanceof HTMLTextAreaElement;

/** Call once, before the first render. */
export function fitInterface(): void {
  let width = 0;
  const fit = () => {
    // Android takes the height of the keyboard from the page. The interface keeps its size meanwhile.
    if (isTyping() && window.innerWidth === width) return;
    width = window.innerWidth;
    ui.scale = scaleFor(window.innerWidth, window.innerHeight);
    document.documentElement.style.setProperty('--ui-scale', String(ui.scale));
  };
  fit();
  window.addEventListener('resize', fit);
}
