import type { DungeonId, SiteId } from '../core/data';
import type { Vec2 } from '../core/math';
import { ui } from './scale';

/** A finger needs this much room, in pixels of the interface. */
const TOUCH = 48;

/**
 * Labels in the interface that belong to a place in the world. React makes the element and gives it
 * a name; the view that knows the place moves it every frame, without a React render.
 */
const elements = new Map<string, HTMLElement>();

/** Marks at the edge of the screen for foes that come from behind. */
export const THREATS = 5;

/** On a hunt: sounds that show at once, and deer that may look up at once. */
export const HEARS = 4;
export const WATCHERS = 5;

/** The sign of a camp in the view from above, by the place of its fire. */
export const campSign = ({ x, z }: Vec2) => `far-camp-${x},${z}`;

/** The sign above a home for animals. */
export const barnSign = ({ x, z }: Vec2) => `barn-${x},${z}`;

/** The sign above a campfire that needs wood. */
export const fireSign = ({ x, z }: Vec2) => `campfire-${x},${z}`;

/** The sign of a dungeon, seen from high up. */
export const dungeonSign = (id: DungeonId) => `far-dungeon-${id}`;

/** The sign above something that a helper builds. */
export const buildSign = (id: SiteId) => `build-${id}`;

export const overlay = {
  /** Use as a React ref: `ref={overlay.ref('aim')}`. */
  ref: (name: string) => (element: HTMLElement | null) => {
    if (!element) return;
    elements.set(name, element);
    return () => void elements.delete(name);
  },
  get: (name: string): HTMLElement | undefined => elements.get(name),
  /** Puts it at a point of the page. Without a point it is hidden. */
  place(name: string, at: { x: number; y: number } | null): void {
    const element = elements.get(name);
    if (!element) return;
    element.style.visibility = at ? 'visible' : 'hidden';
    if (!at) return;
    const [x, y] = [at.x / ui.scale, at.y / ui.scale];
    element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  },
  /** The names of what hangs at a point of the page, the closest first. Small ones have room for a finger around them. */
  under(x: number, y: number): string[] {
    const found: { name: string; away: number }[] = [];
    for (const [name, element] of elements) {
      if (element.style.visibility !== 'visible') continue;
      for (const part of element.children) {
        const box = part.getBoundingClientRect();
        if (!box.width) continue;
        const [dx, dy] = [Math.abs(x - box.x - box.width / 2), Math.abs(y - box.y - box.height / 2)];
        const reach = (size: number) => Math.max(size, TOUCH * ui.scale) / 2;
        if (dx <= reach(box.width) && dy <= reach(box.height)) found.push({ name, away: Math.hypot(dx, dy) });
      }
    }
    return found.toSorted((a, b) => a.away - b.away).map(({ name }) => name);
  },
};
