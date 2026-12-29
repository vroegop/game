import { Emitter } from '../core/events';

export interface Floater {
  /** Page position in CSS pixels. */
  x: number;
  y: number;
  text: string;
  big: boolean;
}

export const floaterBus = new Emitter<{ spawn: Floater }>();
export const spawnFloater = (floater: Floater): void => floaterBus.emit('spawn', floater);
