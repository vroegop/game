import { Group, TorusGeometry } from 'three';
import type { CapeId } from '../../core/data';
import { bake, type Part } from '../engine/geometry';
import type { Trinket } from '../engine/models';
import { palette } from '../palette';
import { block, shapes, smooth } from './block';
import { emblem } from './emblems';
import { sheet, type Point } from './sheet';

/** Where a cape begins and ends on a body of KayKit, in paces. */
const TOP = 1.2;
const LOW = 0.1;
const collar = smooth(new TorusGeometry(1, 0.2, 6, 20).rotateX(Math.PI / 2));

/** A place on the cloth: `k` is 0 at the shoulders and 1 at the hem, and `s` goes from -1 to 1. `out` lifts it off the cloth. */
function onCape(k: number, s: number, out = 0): Point {
  const wide = 0.33 + 0.2 * k ** 0.8;
  const folds = Math.cos(s * Math.PI * 3) * 0.022 * k;
  const back = 0.34 + 0.13 * k + folds - (0.2 - 0.1 * k) * s * s;
  return [s * wide, TOP - (TOP - LOW) * k + 0.05 * s * s * k, -back - out];
}
const steps = (from: number, to: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
const cloth = (ks: readonly number[], ss: readonly number[], out = 0) =>
  ks.map((k) => ss.map((s) => onCape(k, s, out)));

/** A cape with the sign of a skill. The one of a master has a border of gold, a collar and a second layer. */
export function capeParts(id: CapeId, isMaster: boolean): readonly Part[] {
  const g = new Group();
  const { cloth: color, deep } = palette.capes[id];
  const { gold } = palette;
  const goldDeep = palette.blade.gold[1];
  const add = (rows: Point[][], paint: string, twoSided = false) =>
    block(g, sheet(rows, { twoSided }), { color: paint, at: [0, 0, 0], size: [1, 1, 1], fade: 0.18 });
  const across = steps(-1, 1, 12);
  add(cloth(steps(0, 0.9, 5), across), color, true);
  add(cloth([0.9, 1], across), isMaster ? gold : deep, true);
  if (isMaster) {
    for (const side of [-1, 1]) {
      const edge = [side * 0.9, side].sort((a, b) => a - b);
      add(cloth(steps(0, 0.9, 5), edge, 0.006), gold);
    }
    // A short layer over the shoulders.
    add(cloth(steps(0, 0.2, 2), across, 0.03), deep);
    add(cloth([0.2, 0.235], across, 0.032), gold);
  }
  block(g, collar, {
    color: isMaster ? palette.frostFur : deep,
    at: [0, TOP - 0.015, -0.03],
    size: [0.34, 0.34, 0.3],
    fade: 0.1,
  });
  for (const side of [-1, 1])
    block(g, shapes.ball, {
      color: isMaster ? gold : goldDeep,
      at: [side * 0.25, TOP - 0.03, 0.22],
      size: [0.075, 0.075, 0.05],
    });
  // The sign lies on the cloth, which leans outward to its hem.
  const sign = emblem(id);
  const middle = onCape(isMaster ? 0.56 : 0.5, 0, 0.012);
  sign.scale.set(0.5, 0.5, 0.35);
  sign.rotation.set(0.13, Math.PI, 0);
  sign.position.set(...middle);
  g.add(sign);
  return bake(g);
}
/** The cape on somebody. It hangs on the chest, as the ones of KayKit do. */
export const capeOn = (id: CapeId, isMaster: boolean): Trinket => ({
  bone: 'chest',
  parts: capeParts(id, isMaster),
});

/** A banner for beside a house: what the player is a master of. */
export function masterBanner(id: CapeId): readonly Part[] {
  const g = new Group();
  const { cloth: color, deep } = palette.capes[id];
  const { gold, wood, stone } = palette;
  const goldDeep = palette.blade.gold[1];
  block(g, shapes.cylinder, { color: stone[1], at: [0, 0.09, 0], size: [0.36, 0.18, 0.36] });
  block(g, shapes.cylinder, { color: stone[2], at: [0, 0.22, 0], size: [0.24, 0.1, 0.24] });
  block(g, shapes.cylinder, { color: wood[1], at: [0, 1.32, 0], size: [0.065, 2.3, 0.065] });
  block(g, shapes.ball, { color: gold, at: [0, 2.56, 0], size: [0.14, 0.14, 0.14] });
  block(g, shapes.cylinder, {
    color: wood[2],
    at: [0, 2.3, 0.07],
    size: [0.055, 1.16, 0.055],
    turn: [0, 0, Math.PI / 2],
  });
  for (const x of [-0.6, 0.6])
    block(g, shapes.ball, { color: goldDeep, at: [x, 2.3, 0.07], size: [0.09, 0.09, 0.09] });
  const at = (k: number, s: number, out = 0): Point => {
    // Two points at the hem.
    const tail = 0.26 * (1 - Math.abs(Math.abs(s) * 2 - 1)) * k ** 4;
    return [s * 0.48, 2.3 - 1.3 * k - tail, 0.14 + Math.sin(k * 5) * 0.03 + out];
  };
  const ss = steps(-1, 1, 8);
  const add = (ks: readonly number[], across: readonly number[], paint: string, out = 0, twoSided = false) =>
    block(g, sheet(ks.map((k) => across.map((s) => at(k, s, out))).reverse(), { twoSided }), {
      color: paint,
      at: [0, 0, 0],
      size: [1, 1, 1],
      fade: 0.1,
    });
  add(steps(0, 0.92, 6), ss, color, 0, true);
  add([0.92, 1], ss, gold, 0, true);
  add([0, 0.1], ss, deep, 0.008);
  for (const side of [-1, 1])
    add(
      steps(0, 0.92, 6),
      [side * 0.88, side].sort((a, b) => a - b),
      gold,
      0.008,
    );
  const sign = emblem(id);
  sign.scale.set(0.68, 0.68, 0.6);
  sign.position.set(0, 1.68, 0.19);
  g.add(sign);
  return bake(g);
}
