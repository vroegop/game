import { overlay } from '../../app/overlay';
import { ui } from '../../app/scale';
import { clamp } from '../../core/math';

interface Pixels {
  x: number;
  y: number;
}
/** The part of the page where something counts as visible, in pixels of the interface. */
const MARGIN = { side: 40, top: 188, bottom: 170 };

export function offScreen({ x, y }: Pixels): boolean {
  const { innerWidth, innerHeight } = window;
  const top = (MARGIN.top - 108) * ui.scale;
  const bottom = (MARGIN.bottom - 90) * ui.scale;
  return x < 6 || x > innerWidth - 6 || y < top || y > innerHeight - bottom;
}
/** Where a sign at the edge of the screen stands for something outside of it. */
export function atEdge(to: Pixels): Pixels {
  const middle = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const [dx, dy] = [to.x - middle.x, to.y - middle.y];
  const roomX = middle.x - MARGIN.side * ui.scale;
  const roomY = middle.y - (dy < 0 ? MARGIN.top : MARGIN.bottom) * ui.scale;
  const k = clamp(Math.min(roomX / Math.abs(dx || 1), roomY / Math.abs(dy || 1)), 0, 1);
  return { x: middle.x + dx * k, y: middle.y + dy * k };
}
/** Puts a sign at the edge of the screen, with an arrow that points outside. */
export function pointFromEdge(name: string, to: Pixels, at = atEdge(to)): void {
  overlay.place(name, at);
  const angle = Math.atan2(to.y - window.innerHeight / 2, to.x - window.innerWidth / 2);
  overlay.get(name)?.style.setProperty('--angle', `${angle}rad`);
}
export function showOnSign(name: string, url: string): void {
  overlay.get(name)?.querySelector('img')?.setAttribute('src', url);
}
