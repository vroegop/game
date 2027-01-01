import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LatheGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { itemInfo, TIER, type ArmourSlot, type ItemId } from '../../core/data';
import { bake } from '../engine/geometry';
import type { Trinket } from '../engine/models';
import { palette } from '../palette';
import { block, faceted, shapes, smooth } from './block';

/**
 * What makes froststeel and embersteel look like no other armour: ice that grew on the metal with fur against the
 * cold, and horns and plates of burnt metal that still glow at their edges. Everything hangs on a bone and stands where
 * it is on a body with its arms wide, on top of the plain parts that `garment` picks.
 */
type Triple = [number, number, number];
type Sides = 1 | -1;

/** Something on both sides of the body, such as shoulders. `x` counts outward from the middle. */
function both(bone: string, make: (g: Group, side: Sides) => void): Trinket[] {
  return ([1, -1] as const).map((side) => {
    const g = new Group();
    make(g, side);
    return { bone: `${bone}${side > 0 ? 'l' : 'r'}`, parts: bake(g) };
  });
}
function one(bone: string, make: (g: Group) => void): Trinket[] {
  const g = new Group();
  make(g);
  return [{ bone, parts: bake(g) }];
}

/** A splinter of ice with five sides, one pace high, that stands on its thin end. */
const splinter = faceted(
  new LatheGeometry([new Vector2(0.55, 0), new Vector2(1, 0.5), new Vector2(0, 1)], 5),
);
/** Ice that grows from a place in a direction. */
function ice(
  g: Group,
  at: Triple,
  to: Triple,
  long: number,
  wide: number,
  shade = 0,
  of: readonly string[] = palette.crystal,
) {
  const [x, y, z] = to;
  // Leaning to the front first and sideways after that brings straight up to any direction.
  const flat = Math.hypot(y, z);
  block(g, splinter, {
    color: of[shade % of.length]!,
    at,
    size: [wide, long, wide],
    turn: [Math.atan2(z, y), 0, -Math.atan2(x, flat)],
    fade: 0.3,
  });
}
/** A roll of fur with a few thick tufts, one pace wide and as high as it is thick. */
const roll = (() => {
  const shape = new TorusGeometry(1, 1, 6, 18).rotateX(Math.PI / 2);
  const position = shape.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const turn = Math.atan2(z, x);
    // `TorusGeometry` put its middle at 1, and every tuft is a little thicker than what is between two of them.
    const out = (Math.hypot(x, z) - 1) * 0.22 * (1 + 0.28 * Math.cos(turn * 9));
    position.setXYZ(
      i,
      Math.cos(turn) * (1 + out),
      y * (1 + 0.28 * Math.cos(turn * 9)),
      Math.sin(turn) * (1 + out),
    );
  }
  return smooth(shape);
})();
/** Fur around something. With `turn` it goes around an arm. */
function fur(g: Group, at: Triple, [wide, deep]: [number, number], thick: number, turn?: Triple) {
  block(g, roll, { color: palette.frostFur, at, size: [wide, thick, deep], turn, fade: 0.1 });
}

const FROST: Record<ArmourSlot, () => Trinket[]> = {
  /** Ice that grew on both sides like wings, and a ridge of it over the top. */
  helmet: () =>
    one('head', (g) => {
      for (const side of [1, -1] as const) {
        ice(g, [side * 0.5, 1.9, 0.02], [side * 0.5, 1, 0], 0.78, 0.15, 0);
        ice(g, [side * 0.53, 1.84, -0.17], [side * 0.75, 1, -0.35], 0.58, 0.13, 1);
        ice(g, [side * 0.54, 1.82, 0.16], [side * 0.95, 1, 0.25], 0.44, 0.11, 2);
      }
      ice(g, [0, 2.2, 0.05], [0, 1, 0.05], 0.5, 0.13, 2);
      ice(g, [0, 2.15, -0.2], [0, 1, -0.5], 0.46, 0.12, 0);
      ice(g, [0, 2, -0.38], [0, 0.8, -0.9], 0.36, 0.1, 1);
    }),
  /** Ice on the shoulders, and a collar of fur. */
  plate: () => [
    ...one('chest', (g) => fur(g, [0, 1.17, -0.01], [0.42, 0.4], 0.12)),
    ...both('upperarm', (g, side) => {
      ice(g, [side * 0.34, 1.18, 0], [side * 0.55, 1, 0], 0.42, 0.11, 0);
      ice(g, [side * 0.42, 1.16, 0.08], [side * 0.9, 0.8, 0.5], 0.27, 0.08, 1);
      ice(g, [side * 0.42, 1.16, -0.08], [side * 0.9, 0.8, -0.5], 0.3, 0.08, 2);
    }),
  ],
  gloves: () =>
    both('lowerarm', (g, side) => {
      fur(g, [side * 0.54, 1.105, -0.01], [0.15, 0.15], 0.07, [0, 0, Math.PI / 2]);
      ice(g, [side * 0.62, 1.2, 0], [side * 0.75, 1, 0], 0.24, 0.065, 0);
      ice(g, [side * 0.7, 1.19, 0.03], [side, 0.8, 0.2], 0.16, 0.05, 1);
    }),
  /** Fur around the waist with ice that hangs from it. */
  legs: () =>
    one('hips', (g) => {
      fur(g, [0, 0.45, 0.03], [0.4, 0.3], 0.085);
      for (const side of [1, -1]) {
        ice(g, [side * 0.38, 0.48, 0.1], [side * 0.5, -1, 0.1], 0.3, 0.075, 0);
        ice(g, [side * 0.38, 0.48, -0.07], [side * 0.5, -1, -0.1], 0.24, 0.065, 1);
      }
    }),
  boots: () =>
    both('lowerleg', (g, side) => {
      fur(g, [side * 0.17, 0.26, 0.01], [0.16, 0.16], 0.065);
      ice(g, [side * 0.2, 0.22, 0.12], [side * 0.3, 1, 0.75], 0.24, 0.06, 0);
    }),
};

/** A horn as a row of rings along a bend, dark at its foot and glowing at its point. */
function horn(side: Sides): BufferGeometry {
  const [rings, around] = [7, 7];
  const { burnt, glow, hot } = palette.burntSteel;
  const shades = [burnt, burnt, burnt, burnt, glow, glow, hot].map((c) => new Color(c));
  const corners: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < rings; i++) {
    const k = i / (rings - 1);
    // Out to the side first, then up and a little forward.
    const bend = k * 1.9;
    const middle = new Vector3(Math.sin(bend) * 0.42, (1 - Math.cos(bend)) * 0.5, k * k * 0.14);
    const out = new Vector3(-Math.sin(bend), Math.cos(bend), 0);
    const wide = 0.18 * (1 - k) ** 0.8 + 0.006;
    for (let j = 0; j < around; j++) {
      const turn = (j / around) * Math.PI * 2;
      const at = middle.clone().addScaledVector(out, Math.cos(turn) * wide);
      corners.push(at.x * side, at.y, at.z + Math.sin(turn) * wide);
      shades[i]!.toArray(colors, colors.length);
      if (i === rings - 1) continue;
      const [a, b] = [i * around + j, i * around + ((j + 1) % around)];
      const [c, d] = [a + around, b + around];
      index.push(...(side > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
  shape.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}
/** A plate of burnt metal with a glowing edge that shows below it. */
function scale(g: Group, at: Triple, size: Triple, turn: Triple) {
  const { burnt, glow } = palette.burntSteel;
  const down = new Vector3(0, -Math.max(size[1] * 0.16, 0.035), 0).applyEuler(
    new Group().rotation.set(...turn),
  );
  block(g, shapes.box, { color: burnt, at, size, turn, worn: 0.03, fade: 0.25 });
  block(g, shapes.box, {
    color: glow,
    at: [at[0] + down.x, at[1] + down.y, at[2] + down.z],
    size: [size[0] * 0.86, size[1], size[2] * 0.72],
    turn,
    worn: 0,
    fade: 0,
  });
}
const coal = smooth(shapes.ball);

const EMBER: Record<ArmourSlot, () => Trinket[]> = {
  /** Horns, and a mane of fire. */
  helmet: () =>
    one('head', (g) => {
      for (const side of [1, -1] as const)
        block(g, horn(side), { color: '', at: [side * 0.5, 1.84, 0], size: [1, 1, 1], fade: 0 });
      const { glow, hot } = palette.burntSteel;
      for (const [y, z, up, back, long] of [
        [2.12, 0.22, 1, -0.2, 0.46],
        [2.16, 0.06, 1, -0.35, 0.58],
        [2.12, -0.1, 1, -0.5, 0.6],
        [2.02, -0.25, 1, -0.65, 0.56],
        [1.86, -0.36, 1, -0.8, 0.5],
        [1.68, -0.42, 1, -0.95, 0.42],
      ] as const)
        ice(g, [0, y, z], [0, up, back], long, 0.14, 0, [long > 0.55 ? hot : glow]);
    }),
  /** Plates over the shoulders like the shingles of a roof, and a coal on the chest. */
  plate: () => [
    ...one('chest', (g) => {
      const { burnt, glow, hot } = palette.burntSteel;
      const flat: Triple = [Math.PI / 2, 0, 0];
      block(g, shapes.cylinder, { color: burnt, at: [0, 0.86, 0.33], size: [0.13, 0.07, 0.13], turn: flat });
      block(g, coal, { color: glow, at: [0, 0.86, 0.36], size: [0.09, 0.09, 0.045], fade: 0 });
      block(g, coal, { color: hot, at: [0, 0.87, 0.385], size: [0.045, 0.045, 0.03], fade: 0 });
    }),
    ...one('chest', (g) => {
      for (const side of [1, -1]) {
        scale(g, [side * 0.35, 1.25, 0], [0.34, 0.1, 0.5], [0, 0, side * 0.12]);
        scale(g, [side * 0.44, 1.14, 0], [0.34, 0.1, 0.44], [0, 0, side * -0.45]);
      }
    }),
  ],
  gloves: () =>
    both('lowerarm', (g, side) => {
      scale(g, [side * 0.6, 1.23, 0], [0.24, 0.06, 0.2], [0, 0, side * 0.25]);
    }),
  legs: () =>
    one('hips', (g) => {
      for (const side of [1, -1]) {
        scale(g, [side * 0.36, 0.42, 0.02], [0.07, 0.28, 0.34], [0, 0, side * 0.35]);
        scale(g, [side * 0.15, 0.4, 0.31], [0.24, 0.24, 0.07], [-0.25, 0, 0]);
      }
    }),
  boots: () =>
    both('lowerleg', (g, side) => {
      scale(g, [side * 0.17, 0.26, 0.13], [0.2, 0.2, 0.07], [0.3, 0, 0]);
    }),
};

/** What is made in code for a piece of armour, if it has anything of its own. */
export function ornaments(slot: ArmourSlot, id: ItemId): Trinket[] {
  const { make, tier } = itemInfo(id);
  if (make !== 'metal') return [];
  return tier === TIER.froststeel ? FROST[slot]() : tier === TIER.embersteel ? EMBER[slot]() : [];
}
