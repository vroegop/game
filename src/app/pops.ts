import type { PictureId } from '../assets/pictures';
import { Emitter } from '../core/events';

/** Short-lived things on the screen that start at a place in the world. */
interface Pops {
  /** Words that rise and fade. */
  float: {
    x: number;
    y: number;
    text: string;
    tone: 'plain' | 'gold' | 'damage' | 'weak' | 'perfect' | 'sleep';
  };
  /** A picture that flies into the backpack counter. */
  fly: { x: number; y: number; picture: PictureId };
}
export const pops = new Emitter<Pops>();
