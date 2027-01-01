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
/** Half the size of a sign with its arrow, and how long the places of the buttons are remembered. */
const SIGN = 30;
const REMEMBERS_MS = 500;
const buttons = { boxes: [] as DOMRect[], at: -Infinity };
function buttonBoxes(): readonly DOMRect[] {
  const now = performance.now();
  if (now - buttons.at > REMEMBERS_MS) {
    buttons.at = now;
    const all = document.querySelectorAll('.home > button, .home > .dock > button, .home > .minimap');
    buttons.boxes = [...all].map((button) => button.getBoundingClientRect()).filter(({ width }) => width > 0);
  }
  return buttons.boxes;
}
/** Moves a sign towards the middle of the page, until no button lies over it. Otherwise nobody can tap it. */
function besideButtons({ x, y }: Pixels): Pixels {
  const room = SIGN * ui.scale;
  const middle = window.innerWidth / 2;
  const side = x < middle ? 1 : -1;
  for (const { left, right, top, bottom } of buttonBoxes()) {
    // What is as wide as half the page belongs to no side.
    if (right - left > middle || y + room < top || y - room > bottom) continue;
    if (x + room > left && x - room < right) x = side > 0 ? right + room : left - room;
  }
  return { x, y };
}

/** A wide sign stays on the page as a whole, for as long as what it belongs to is there. `half` is half its width. */
export function keepOnPage(at: Pixels | null, half: number): Pixels | null {
  const { innerWidth: width } = window;
  if (!at || at.x < 0 || at.x > width) return at;
  return { x: clamp(at.x, half * ui.scale, width - half * ui.scale), y: at.y };
}

/** Two signs closer together than this are hard to tell apart, and hard to tap. */
const APART = 64;
/** Moves a sign along the edge of the screen, toward the middle of that side, until it is clear of another one. */
export function giveWay(sign: Pixels, other: Pixels | null): void {
  const { innerWidth, innerHeight } = window;
  const apart = APART * ui.scale;
  if (!other || Math.hypot(sign.x - other.x, sign.y - other.y) >= apart) return;
  const isOnSide = other.x < 60 || other.x > innerWidth - 60;
  if (isOnSide) sign.y = other.y + (other.y < innerHeight / 2 ? apart : -apart);
  else sign.x = other.x + (other.x < innerWidth / 2 ? apart : -apart);
}

const places = new Map<string, Pixels>();
/** Where a sign at the edge is now, or null while it does not show. */
export function placeOfSign(name: string): Pixels | null {
  return overlay.get(name)?.style.visibility === 'visible' ? (places.get(name) ?? null) : null;
}
/** Puts a sign at the edge of the screen, with an arrow that points outside. */
export function pointFromEdge(name: string, to: Pixels, at = atEdge(to)): void {
  const sign = besideButtons(at);
  places.set(name, sign);
  overlay.place(name, sign);
  const angle = Math.atan2(to.y - sign.y, to.x - sign.x);
  overlay.get(name)?.style.setProperty('--angle', `${angle}rad`);
}
export function showOnSign(name: string, url: string): void {
  overlay.get(name)?.querySelector('img')?.setAttribute('src', url);
}
