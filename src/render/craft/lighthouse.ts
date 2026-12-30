import { ConeGeometry, CylinderGeometry, Group } from 'three';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes } from './block';

/** The storms left this many of its five rings. */
const LEFT = 3;

/**
 * Made of the same shapes and colors as KayKit's towers, so that it can stand there in every state.
 * `step` is how many steps of its repair are done: first the tower comes back, then the lamp, then the light.
 */
export function lighthouse(step = 4): readonly Part[] {
  const g = new Group();
  const { wall, stripe, unlit } = palette.lighthouse;
  const isWhole = step > 1;
  const glass = step > 3 ? palette.lighthouse.glass : unlit;
  const ring = (y: number, height: number, low: number, high: number, color: string, sides = 12) =>
    block(g, new CylinderGeometry(high, low, height, sides), {
      color,
      at: [0, y + height / 2, 0],
      size: [1, 1, 1],
    });
  // A foot of rough stones.
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    block(g, shapes.box, {
      color: palette.stone[i % 3]!,
      at: [Math.cos(a) * 1.95, 0.35, Math.sin(a) * 1.95],
      size: [1.05, 0.9 + (i % 3) * 0.16, 0.8],
      turn: [0, -a + Math.PI / 2, 0.05 * ((i % 3) - 1)],
    });
  }
  ring(0, 0.95, 1.95, 1.85, palette.stone[1]);
  const from = 0.95;
  const storey = 1.55;
  const width = (y: number) => 1.72 - y * 0.075;
  for (let i = 0; i < (isWhole ? 5 : LEFT); i++) {
    const y = from + i * storey;
    ring(y, storey, width(y), width(y + storey), i % 2 ? stripe : wall);
  }
  if (isWhole) lantern(g, from + 5 * storey, step > 2, glass);
  else jagged(g, from + LEFT * storey, width(from + LEFT * storey));
  // The door and two windows look at the island.
  block(g, shapes.box, { color: palette.post, at: [1.68, 1.55, 0], size: [0.3, 1.7, 1.05] });
  block(g, shapes.box, { color: palette.woodEnd, at: [1.72, 2.5, 0], size: [0.34, 0.2, 1.35] });
  for (const y of isWhole ? [4.6, 7] : [4.6]) {
    block(g, shapes.box, { color: palette.post, at: [width(y), y, 0], size: [0.2, 0.8, 0.6] });
    block(g, shapes.box, { color: glass, at: [width(y) + 0.06, y, 0], size: [0.16, 0.56, 0.38] });
  }
  return bake(g);
}

/** The balcony, and with a lamp the glass room and the roof. */
function lantern(g: Group, top: number, hasLamp: boolean, glass: string): void {
  const { roof, rail } = palette.lighthouse;
  const ring = (y: number, height: number, low: number, high: number, color: string, sides = 12) =>
    block(g, new CylinderGeometry(high, low, height, sides), {
      color,
      at: [0, y + height / 2, 0],
      size: [1, 1, 1],
    });
  ring(top, 0.28, 1.5, 1.6, rail);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    block(g, shapes.box, {
      color: rail,
      at: [Math.cos(a) * 1.46, top + 0.62, Math.sin(a) * 1.46],
      size: [0.09, 0.7, 0.09],
      turn: [0, -a, 0],
    });
    block(g, shapes.box, {
      color: rail,
      at: [Math.cos(a + 0.26) * 1.42, top + 0.95, Math.sin(a + 0.26) * 1.42],
      size: [0.09, 0.09, 0.8],
      turn: [0, -a - 0.26, 0],
    });
  }
  if (!hasLamp) return;
  ring(top + 0.28, 1.35, 0.82, 0.82, glass, 8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    block(g, shapes.box, {
      color: rail,
      at: [Math.cos(a) * 0.84, top + 0.95, Math.sin(a) * 0.84],
      size: [0.14, 1.36, 0.14],
      turn: [0, -a, 0],
    });
  }
  block(g, new ConeGeometry(1.25, 1.15, 12), { color: roof, at: [0, top + 2.2, 0], size: [1, 1, 1] });
  block(g, shapes.ball, { color: palette.gold, at: [0, top + 2.9, 0], size: [0.2, 0.2, 0.2] });
}
/** The edge where the tower broke off. */
function jagged(g: Group, y: number, radius: number): void {
  const { wall, stripe } = palette.lighthouse;
  block(g, shapes.cylinder, {
    color: palette.dark,
    at: [0, y - 0.02, 0],
    size: [radius * 0.8, 0.08, radius * 0.8],
  });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    // Higher at the back, so the player can look into it.
    const height = 0.35 + 0.75 * (1 - Math.cos(a - 3.9)) * (i % 2 ? 0.5 : 0.95);
    block(g, shapes.box, {
      color: i % 5 ? stripe : wall,
      at: [Math.cos(a) * radius * 0.88, y + height / 2 - 0.05, Math.sin(a) * radius * 0.88],
      size: [0.72, height, 0.3],
      turn: [0, -a + Math.PI / 2, 0],
    });
  }
}
