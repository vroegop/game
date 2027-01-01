import { audio } from '../platform/audio';
import { haptic } from '../platform/haptics';
import { motion } from './hooks';

/** Says no, without words: the thing that is in the way shakes. */
export function refuse(element?: Element | null): void {
  motion.shake(element);
  audio.play('no');
  haptic('medium');
}
