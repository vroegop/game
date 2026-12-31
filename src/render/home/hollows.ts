import type { Rock } from '../../core/home/plants';
import { bulge, type FormationSize, hollowOf, OPEN, REACH } from '../craft/formation';

export const formSize = ({ whole }: Rock): FormationSize =>
  whole >= 20 ? 'large' : whole > 1 ? 'small' : 'loose';
/** Formations are drawn in paces, and rocks have any size. */
export const scaleOf = (rock: Rock) => (rock.r * 1.04) / REACH[formSize(rock)];
/** How far the ground is open around a rock in every direction. What is empty was filled up. */
export function hollowAt(rock: Rock): ((angle: number) => number) | null {
  const size = formSize(rock);
  if (size === 'loose' || rock.loads <= 0) return null;
  const { mouth } = hollowOf(rock.kind, size);
  return (angle) => (mouth * bulge(angle + rock.turn) + OPEN) * scaleOf(rock);
}
