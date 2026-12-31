import {
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Shape,
  TorusGeometry,
  Vector2,
} from 'three';
import { BENCHES, BENCHES_FROM, BOARD, TO_BENCH } from '../../core/home/greatFire';
import { Rng } from '../../core/rng';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, faceted, shapes } from './block';
import { heap, planks, pole } from './ruins';

const TURN = Math.PI * 2;
const { stone, wood, woodEnd, post } = palette;
const { copper, bronze, iron } = palette.blade;

/** Where the flame stands: in the hearth at first, then in the bowl, and at last on the pile of wood. */
export const flameOf = (step: number): { y: number; size: number } | null =>
  step < 2
    ? null
    : step < 3
      ? { y: 0.6, size: 1.6 }
      : step < 6
        ? { y: 1.3, size: 1.5 }
        : { y: 1.55, size: 4 };
const PILLARS = [0, 1, 2, 3].map((i) => (i / 4) * TURN + Math.PI / 4);
const TO_PILLAR = 1.78;
const PILLAR_TOP = 3.3;

/** Stones that still have to be laid for the hearth, one by one while the player brings them. */
const MISSING = [2, 6, 7];
const ROUND = 13;
export const HEARTH_STONES = MISSING.length + ROUND;

/** The fire in the middle of the village, after so many steps. `laid` stones of the hearth are back already. */
export function greatFire(step: number, { bench = true, notes = -1, laid = 0 } = {}): readonly Part[] {
  const g = new Group();
  // The ground it stands on, with a rim of worn stones.
  block(g, new CylinderGeometry(1.95, 2.1, 0.16, 18), { color: stone[1], at: [0, 0.08, 0], size: [1, 1, 1] });
  if (step < 1) ruin(g);
  else if (step < 2) cleared(g, laid);
  else hearth(g);
  if (step >= 3) bowl(g);
  if (step >= 4) for (const a of PILLARS) pillar(g, a);
  if (step >= 5) pyre(g);
  if (step >= 6) cloths(g);
  if (bench && step >= BENCHES_FROM) for (const heading of BENCHES) seat(g, heading);
  if (notes >= 0) {
    const sign = board(notes);
    sign.position.set(BOARD.x, 0, BOARD.z);
    sign.rotation.y = BOARD_TURN;
    g.add(sign);
  }
  return bake(g);
}

/** One round of stones. `gaps` are left out. */
function ring(g: Group, seed: number, radius: number, y: number, n: number, gaps: readonly number[] = []) {
  const rng = new Rng(seed);
  for (let i = 0; i < n; i++) {
    const turn = rng.range(-0.07, 0.07);
    const color = rng.pick(stone);
    const tall = rng.range(0.94, 1.1);
    if (gaps.includes(i)) continue;
    const a = ((i + (y > 0.4 ? 0.5 : 0)) / n) * TURN;
    block(g, shapes.box, {
      color,
      at: [Math.cos(a) * radius, y + 0.2 * tall, Math.sin(a) * radius],
      size: [0.44, 0.4 * tall, ((TURN * radius) / n) * 0.94],
      turn: [0, -a + turn, 0],
    });
  }
}
function ashes(g: Group, y: number): void {
  const { ash, coal } = palette.greatFire;
  block(g, shapes.cylinder, { color: ash, at: [0, y, 0], size: [1.05, 0.06, 1.05] });
  const rng = new Rng(12);
  for (let i = 0; i < 7; i++)
    block(g, shapes.box, {
      color: coal,
      at: [rng.range(-0.6, 0.6), y + 0.08, rng.range(-0.6, 0.6)],
      size: [rng.range(0.3, 0.8), 0.16, 0.18],
      turn: [0.1, rng.range(0, 3), 0.1],
    });
}
function ruin(g: Group): void {
  ring(g, 4, 1.4, 0.14, 13, [1, 2, 6, 7, 11]);
  ring(g, 5, 1.35, 0.54, 13, [0, 1, 2, 3, 5, 6, 7, 8, 10, 11, 12]);
  ashes(g, 0.2);
  heap(g, 21, 11, 1.15, 0.75, 0.85, 0.6);
  heap(g, 8, 7, -1.1, -0.9, 0.6, 0.5);
  planks(g, 3, 4, -0.5, 1.2, 0.7, 1.7);
  // One old pillar still leans there, and another one broke off.
  pole(g, [-1.5, 0, -1.2], [-1.15, 1.9, -0.85], 0.24, stone[0]);
  block(g, shapes.cylinder, {
    color: stone[2],
    at: [1.7, 0.24, -1.1],
    size: [0.24, 1.3, 0.24],
    turn: [Math.PI / 2, 0, 0.7],
  });
}
function cleared(g: Group, laid: number): void {
  ring(g, 4, 1.4, 0.14, ROUND, MISSING.slice(laid));
  const above = Array.from({ length: ROUND }, (_, i) => i).slice(Math.max(0, laid - MISSING.length));
  if (above.length < ROUND) ring(g, 5, 1.36, 0.54, ROUND, above);
  ashes(g, 0.2);
}
function hearth(g: Group): void {
  ring(g, 4, 1.42, 0.14, 13);
  ring(g, 5, 1.36, 0.54, 13);
  ashes(g, 0.62);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4 + 0.3;
    block(g, shapes.cylinder, {
      color: wood[i % 3]!,
      ends: woodEnd,
      at: [Math.cos(a) * 0.12, 0.8, Math.sin(a) * 0.12],
      size: [0.13, 1.6, 0.13],
      turn: [Math.PI / 2 - 0.22, 0, a],
    });
  }
}
/** A wide bowl of copper with a thick rim. */
function bowl(g: Group): void {
  const line = [
    [0.5, 0.86],
    [1.05, 0.98],
    [1.42, 1.28],
    [1.62, 1.66],
    [1.5, 1.66],
    [1.3, 1.36],
    [0.9, 1.16],
    [0.01, 1.12],
  ].map(([x, y]) => new Vector2(x, y));
  block(g, new LatheGeometry(line, 18), { color: copper[0], at: [0, 0, 0], size: [1, 1, 1] });
  block(g, new TorusGeometry(1.57, 0.1, 6, 22).rotateX(Math.PI / 2), {
    color: copper[1],
    at: [0, 1.66, 0],
    size: [1, 1, 1],
  });
  const rng = new Rng(7);
  for (let i = 0; i < 6; i++)
    block(g, shapes.cylinder, {
      color: palette.greatFire.coal,
      at: [Math.cos(i) * 0.4, 1.3, Math.sin(i) * 0.4],
      size: [0.12, rng.range(0.9, 1.4), 0.12],
      turn: [Math.PI / 2 - 0.12, 0, i * 1.1],
    });
}
function pillar(g: Group, a: number): void {
  const [x, z] = [Math.cos(a) * TO_PILLAR, Math.sin(a) * TO_PILLAR];
  const box = (y: number, w: number, h: number, color: string) =>
    block(g, shapes.box, { color, at: [x, y + h / 2, z], size: [w, h, w], turn: [0, -a, 0] });
  box(0, 0.72, 0.34, stone[1]);
  box(0.34, 0.5, 1.2, stone[2]);
  box(1.54, 0.53, 0.16, bronze[0]);
  box(1.7, 0.47, 1.24, stone[0]);
  box(2.94, 0.62, 0.18, bronze[0]);
  block(g, faceted(new ConeGeometry(0.36, 0.46, 4).rotateY(Math.PI / 4)), {
    color: bronze[1],
    at: [x, PILLAR_TOP + 0.05, z],
    size: [1, 1, 1],
    turn: [0, -a, 0],
  });
}
/** Logs that lean against each other, held by bands of iron. */
function pyre(g: Group): void {
  const rng = new Rng(31);
  for (const [n, low, high, y, top] of [
    [11, 1.12, 0.28, 1.3, 3.5],
    [7, 0.66, 0.1, 1.4, 4],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TURN + rng.range(-0.08, 0.08) + n;
      pole(
        g,
        [Math.cos(a) * low, y, Math.sin(a) * low],
        [Math.cos(a + 0.25) * high, top + rng.range(-0.25, 0.2), Math.sin(a + 0.25) * high],
        rng.range(0.13, 0.18),
        rng.pick(wood),
      );
    }
  for (const [y, r] of [
    [1.95, 1.02],
    [2.75, 0.7],
  ] as const)
    block(g, new TorusGeometry(r, 0.055, 5, 16).rotateX(Math.PI / 2), {
      color: iron[1],
      at: [0, y, 0],
      size: [1, 1, 1],
    });
}
/** Strings with cloths hang between the pillars, from the day it burns. */
function cloths(g: Group): void {
  const colors = palette.greatFire.cloths;
  PILLARS.forEach((a, side) => {
    const b = a + TURN / 4;
    for (let i = 1; i < 7; i++) {
      const k = i / 7;
      const x = (Math.cos(a) * (1 - k) + Math.cos(b) * k) * TO_PILLAR;
      const z = (Math.sin(a) * (1 - k) + Math.sin(b) * k) * TO_PILLAR;
      const y = PILLAR_TOP - 0.2 - Math.sin(k * Math.PI) * 0.42;
      block(g, new ConeGeometry(0.17, 0.36, 3), {
        color: colors[(i + side) % colors.length]!,
        at: [x, y - 0.14, z],
        size: [1, 1, 0.2],
        turn: [Math.PI, a + TURN / 8, 0],
      });
    }
  });
}
function seat(g: Group, heading: number): void {
  const [x, z] = [Math.sin(heading) * TO_BENCH, Math.cos(heading) * TO_BENCH];
  block(g, shapes.cylinder, {
    color: wood[1],
    ends: woodEnd,
    at: [x, 0.34, z],
    size: [0.27, 1.9, 0.27],
    turn: [Math.PI / 2, 0, -heading - Math.PI / 2],
  });
  for (const side of [-0.6, 0.6])
    block(g, shapes.box, {
      color: post,
      at: [x + Math.cos(heading) * side, 0.1, z - Math.sin(heading) * side],
      size: [0.24, 0.2, 0.5],
      turn: [0, heading, 0],
    });
}

/** The notice board. `notes` hang on it, one for each request. */
export function board(notes: number): Group {
  const g = new Group();
  const box = (color: string, at: [number, number, number], size: [number, number, number], roll = 0) =>
    block(g, shapes.box, { color, at, size, turn: [0, 0, roll] });
  for (const x of [-0.92, 0.92]) {
    box(post, [x, 1.1, 0], [0.18, 2.2, 0.18]);
    box(stone[0], [x, 0.1, 0], [0.42, 0.24, 0.42]);
  }
  for (let i = 0; i < 4; i++) box(wood[i % 3]!, [0, 0.98 + i * 0.29, 0], [1.72, 0.27, 0.1]);
  for (const side of [-1, 1])
    block(g, shapes.box, {
      color: palette.greatFire.cloths[0],
      at: [side * 0.58, 2.42, 0.04],
      size: [1.36, 0.1, 0.72],
      turn: [0, 0, side * -0.36],
    });
  const { paper, cloths: colors } = palette.greatFire;
  for (let i = 0; i < notes; i++) {
    const x = -0.52 + i * 0.52;
    const y = 1.45 + (i % 2) * 0.1;
    const roll = [0.08, -0.06, 0.05][i % 3]!;
    box(paper[i % 3]!, [x, y, 0.075], [0.42, 0.54, 0.03], roll);
    for (let line = 0; line < 3; line++)
      box(palette.greatFire.ash, [x, y + 0.08 - line * 0.1, 0.095], [0.26 - line * 0.04, 0.025, 0.01], roll);
    block(g, shapes.ball, { color: colors[(i + 1) % 4]!, at: [x, y + 0.2, 0.1], size: [0.05, 0.05, 0.05] });
  }
  return g;
}
/** For quests about friends. */
export function heart(): readonly Part[] {
  const line = new Shape();
  line.moveTo(0, -1);
  line.bezierCurveTo(-0.45, -0.6, -1.05, -0.2, -1.05, 0.32);
  line.bezierCurveTo(-1.05, 0.95, -0.25, 1.05, 0, 0.45);
  line.bezierCurveTo(0.25, 1.05, 1.05, 0.95, 1.05, 0.32);
  line.bezierCurveTo(1.05, -0.2, 0.45, -0.6, 0, -1);
  const g = new Group();
  const shape = new ExtrudeGeometry(line, {
    depth: 0.24,
    curveSegments: 12,
    bevelThickness: 0.2,
    bevelSize: 0.16,
    bevelSegments: 4,
  });
  block(g, shape, { color: palette.hearts[0], at: [0, 0, -0.12], size: [1, 1, 1] });
  return bake(g);
}
/** Which way the board looks: at the camera. */
const BOARD_TURN = Math.PI / 4;
