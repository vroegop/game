import type { SiteId } from '../core/data';
import type { Vec2 } from '../core/math';
import { ui } from './scale';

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
};
