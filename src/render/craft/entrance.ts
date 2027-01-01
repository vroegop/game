import { Color, Group } from 'three';
import { DUNGEONS, ENTRANCE, type DungeonId } from '../../core/data';
import { Rng } from '../../core/rng';
import { bake, build, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { dye } from '../engine/paint';
import { palette } from '../palette';
import { block, shapes } from './block';
import { hallParts, stained, WALL } from './halls';

const CRYPT = 0.74;
/** How many stones lie in the door of an entrance that nobody touched. */
export const RUBBLE_STONES = 15;
/** Where the light comes from when the way down is open, in front of the middle. */
export const MOUTH = { y: 1.1, z: 1.55 } as const;
/** Bowls of fire beside an open door. */
export const BOWLS = [
  { x: -1.75, z: 2.5 },
  { x: 1.75, z: 2.5 },
] as const;

/** Steps of the stairs that can be seen from outside. */
const STEPS = 5;

const strength = ({ r, g, b }: Color) => 1 - Math.min(r, g, b) / Math.max(r, g, b, 0.001);

/** The crypt over the stairs, with a stone beside it that counts how hard it is, and what grows below it. */
export function entrance(models: Models, id: DungeonId): readonly Part[] {
  const { hall, difficulty } = DUNGEONS[id];
  const { stone, cloth } = palette.halls[hall];
  const g = new Group();
  const roofed = dye(models.parts('crypt'), (c) => (strength(c) > 0.7 ? cloth[0] : null));
  const crypt = build(stained(roofed, stone, WALL * 1.9));
  crypt.scale.setScalar(CRYPT);
  g.add(crypt);
  // The way down is dark.
  block(g, shapes.box, {
    color: palette.dark,
    at: [0, 0.95, 1.42],
    size: [1.15, 1.75, 0.1],
    worn: 0,
    fade: 0,
  });
  // Its first steps still catch some light. Seen from above, each one lies higher in the door and shows less.
  for (let i = 0; i < STEPS; i++) {
    const color = `#${new Color(stone).lerp(new Color(palette.dark), 0.3 + (i / STEPS) * 0.62).getHexString()}`;
    const at = [0, 0.14 + i * 0.17, 1.48 - i * 0.004] as const;
    block(g, shapes.box, { color, at, size: [1.06 - i * 0.07, 0.11 - i * 0.012, 0.06], worn: 0, fade: 0 });
  }

  const grave = build(stained(models.parts('gravestone'), stone, WALL * 1.9));
  grave.position.set(-2.55, -0.05, 1.5);
  grave.rotation.set(-0.06, 0.28, 0.04);
  grave.scale.setScalar(0.92);
  g.add(grave);
  // A notch for each level, as a prisoner counts days: four, and one across.
  for (let i = 0; i < difficulty; i++) {
    const five = Math.floor(i / 5);
    const isAcross = i % 5 === 4;
    const x = -0.28 + five * 0.62 + (isAcross ? 0.18 : (i % 5) * 0.12);
    const at = [-2.55 + Math.cos(0.28) * x + 0.13, 0.36, 1.5 - Math.sin(0.28) * x + 0.33] as const;
    block(g, shapes.box, {
      color: palette.gold,
      at,
      size: [0.055, isAcross ? 0.5 : 0.26, 0.05],
      turn: [0, 0.28, isAcross ? 1.1 : 0],
      worn: 0,
      fade: 0,
    });
  }

  const parts = hallParts(models, hall);
  for (const [thing, x, z, turn, size] of [
    ['growth', 2.5, 0.35, 0.5, 0.95],
    ['growthSmall', -2.1, 0.1, -0.6, 0.95],
    ['growthSmall', 2.9, 1.9, 0.9, 0.75],
    ['bones', -1.6, 3.6, 1, 0.7],
  ] as const) {
    const one = build(parts.get(thing)!);
    one.position.set(x, 0, z);
    one.rotation.y = turn;
    one.scale.setScalar(size);
    g.add(one);
  }
  return bake(g);
}

/** A stone of the rubble, and how it lies. The last ones in the list lie on top, and go first. */
export interface RubbleStone {
  at: readonly [number, number, number];
  size: number;
  turn: number;
  tilt: number;
}
export function rubbleStones(id: DungeonId): readonly RubbleStone[] {
  const rng = new Rng(40 + DUNGEONS[id].difficulty);
  const stones = Array.from({ length: RUBBLE_STONES }, (_, i): RubbleStone => {
    // Wide at the foot, and a few on top.
    const layer = i < 7 ? 0 : i < 12 ? 1 : 2;
    const wide = [1.25, 0.8, 0.3][layer]!;
    const inLayer = [i / 6, (i - 7) / 4, (i - 12) / 2][layer]!;
    return {
      at: [
        (inLayer * 2 - 1) * wide + rng.range(-0.12, 0.12),
        [0.3, 0.86, 1.36][layer]! + rng.range(-0.06, 0.06),
        ENTRANCE.door - 0.55 + rng.range(-0.35, 0.45) - layer * 0.16,
      ],
      size: [0.56, 0.46, 0.38][layer]! * rng.range(0.85, 1.15),
      turn: rng.range(0, Math.PI * 2),
      tilt: rng.range(-0.35, 0.35),
    };
  });
  return stones;
}
/** One stone with worn edges, in the color of the hall behind it. */
export function rubbleStone(id: DungeonId): readonly Part[] {
  const color = new Color(palette.halls[DUNGEONS[id].hall].stone);
  const g = new Group();
  const shade = (k: number) => `#${color.clone().multiplyScalar(k).getHexString()}`;
  block(g, shapes.box, { color: shade(0.92), at: [0, 0, 0], size: [1.5, 1.15, 1.25], worn: 0.17, fade: 0.2 });
  block(g, shapes.box, {
    color: shade(1.06),
    at: [0.12, 0.28, 0.06],
    size: [1.05, 0.9, 0.95],
    turn: [0.25, 0.7, 0.2],
    worn: 0.13,
    fade: 0.2,
  });
  return bake(g);
}

/** A bowl on a foot for a fire, and where its flame stands. */
export const BOWL_FIRE = 1.0;
export function fireBowl(id: DungeonId): readonly Part[] {
  const [outer] = palette.halls[DUNGEONS[id].hall].flame;
  const [dark, light] = palette.hallBars;
  const g = new Group();
  block(g, shapes.cylinder, { color: dark, at: [0, 0.07, 0], size: [0.3, 0.14, 0.3] });
  block(g, shapes.cylinder, { color: dark, at: [0, 0.45, 0], size: [0.09, 0.75, 0.09] });
  block(g, shapes.cylinder, { color: light, at: [0, 0.92, 0], size: [0.38, 0.24, 0.38], ends: outer });
  return bake(g);
}
