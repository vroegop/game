import type { CircleId } from '../core/save/schema';
import { useGame } from './store';

/** In the order of the settings. Every one has another sign, which `instead` tells. */
export const CIRCLES: readonly { id: CircleId; label: string; instead: string }[] = [
  { id: 'work', label: 'Trees and rocks', instead: 'Or watch the blows' },
  { id: 'fishing', label: 'Fishing', instead: 'Or watch the float' },
  { id: 'hens', label: 'Catching hens', instead: 'Or watch for the hop' },
  { id: 'hunting', label: 'Hunting', instead: 'Or watch the arrowhead' },
  { id: 'fights', label: 'Fights', instead: 'Or watch the small arrow' },
];

/** For views, which ask every frame. Components read the setting from the store. */
export const showsCircle = (id: CircleId): boolean => useGame.getState().settings.circles[id];

/** When to let go of the string, for somebody with and without the circle. */
export const BOW_SAYS = () => (showsCircle('hunting') ? 'the ring is gold' : 'the arrowhead shines');
