import { Group, IcosahedronGeometry, SphereGeometry } from 'three';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes } from './block';

export type TimberId = 'wall' | 'door' | 'fence' | 'seed';
export const WALL_HEIGHT = 2.1;
const LOGS = 5;
const RADIUS = WALL_HEIGHT / LOGS / 2;
const { wood, woodEnd, post } = palette;

const make: Record<TimberId, (g: Group) => void> = {
  wall(g) {
    for (let i = 0; i < LOGS; i++) log(g, 0, i, 2);
    for (const x of [-1, 1]) pole(g, x, WALL_HEIGHT + 0.14);
  },
  door(g) {
    const side = 0.36;
    for (let i = 0; i < LOGS; i++) {
      log(g, -1 + side / 2, i, side);
      log(g, 1 - side / 2, i, side);
    }
    for (const x of [-1, 1]) pole(g, x, WALL_HEIGHT + 0.14);
    for (const x of [-0.62, 0.62]) pole(g, x, WALL_HEIGHT + 0.02, 0.12);
    block(g, shapes.box, { color: post, at: [0, WALL_HEIGHT - 0.02, 0], size: [1.6, 0.2, 0.34] });
  },
  fence(g) {
    for (const x of [-1, 0, 1]) pole(g, x, 0.92, 0.12);
    block(g, shapes.box, { color: wood[0], at: [0, 0.36, 0], size: [2, 0.15, 0.09] });
    block(g, shapes.box, { color: wood[1], at: [0, 0.7, 0], size: [2, 0.15, 0.09] });
  },
  seed(g) {
    const shell = new IcosahedronGeometry(1, 1);
    const leaf = new SphereGeometry(1, 7, 5);
    block(g, shell, { color: palette.seedShell, at: [0, 0.2, 0], size: [0.24, 0.26, 0.24] });
    block(g, shapes.cylinder, { color: palette.sprout, at: [0, 0.52, 0], size: [0.035, 0.4, 0.035] });
    palette.sproutLeaves.forEach((color, i) => {
      const side = i ? -1 : 1;
      block(g, leaf, {
        color,
        at: [side * 0.2, 0.74, 0],
        size: [0.23, 0.05, 0.13],
        turn: [0, 0, side * 0.55],
      });
    });
  },
};
function log(g: Group, x: number, i: number, length: number): void {
  block(g, shapes.cylinder, {
    color: wood[i % wood.length]!,
    ends: woodEnd,
    at: [x, RADIUS + i * RADIUS * 2, 0],
    size: [RADIUS * 1.08, length, RADIUS * 1.08],
    turn: [0, 0, Math.PI / 2],
  });
}
function pole(g: Group, x: number, height: number, width = 0.17): void {
  block(g, shapes.cylinder, {
    color: post,
    ends: woodEnd,
    at: [x, height / 2, 0],
    size: [width, height, width],
  });
}

const made = new Map<TimberId, readonly Part[]>();
/** Wall, doorway and fence, two units wide, and the seedling. */
export function timber(id: TimberId): readonly Part[] {
  let parts = made.get(id);
  if (!parts) {
    const group = new Group();
    make[id](group);
    parts = bake(group);
    made.set(id, parts);
  }
  return parts;
}
