import type { Vec2 } from '../core/math';

/** Turns places on the page into places on the ground. */
export interface GroundPointer {
  /** `height` is for the top of things, in paces above the ground. */
  under: (x: number, y: number, height?: number) => Vec2;
  /** The distance on the ground for a distance on the page. */
  drag: (dx: number, dy: number) => Vec2;
}

/** Written by the thumb stick and read once per frame by the world, which knows where the camera looks. */
export const controls = {
  /** x to the right and y down, together at most 1 long. `amount` is that length, or 0 near the middle. */
  stick: { x: 0, y: 0, amount: 0 },
  /** Pixels that a finger dragged to look around, since the last frame. */
  look: { x: 0, y: 0 },
  /** How far out two fingers hold the camera, 0 to 1. Null without them: then the store decides. */
  zoom: null as number | null,
  /**
   * Set by the thumb stick. Something that lies over it gives it a finger that turned out to walk, with the
   * point where the finger came down.
   */
  walkWith: null as ((e: PointerEvent, from: { x: number; y: number }) => void) | null,
  /** Which way the hero on the page with the gear looks, and whether a finger turns them. Null until they show. */
  turntable: null as number | null,
  turning: false,
  /** Set by the home world, for build mode. */
  ground: null as GroundPointer | null,
};
