/**
 * Which animals come into the game, and how they are made to fit beside KayKit characters.
 * The cow is a model of a pack. The sheep has its bones and moves, and a round shape of our own, because the sheep that
 * are free to use are flat and angular. The hen is all ours: see `hen.ts`.
 * The pack is "Ultimate Animated Animals" by Quaternius, CC0: https://quaternius.com/packs/ultimateanimatedanimals.html
 * All its animals have the same moves, so another one is another entry here.
 */
export type Point = readonly [number, number, number];

/** What a corner belongs to. The game gives every region its color, so one model has many coats. */
export const REGIONS = ['coat', 'patch', 'light', 'nose', 'hoof', 'horn', 'eye', 'white', 'udder'] as const;
export type Region = (typeof REGIONS)[number];

/** Something round, which moves along with a bone. */
export interface Round {
  region: Region;
  bone: string;
  at: Point;
  reach: Point;
  /** Turned around its own middle, in radians. */
  turn?: Point;
  /** How much thinner it is at the top than at the bottom, from 0 to 1. */
  taper?: number;
  /** Wool hangs on a bone of its own in this place, so that the game can make it thinner. */
  wool?: Point;
  /** Cut into this many steps. Small things need fewer. */
  detail?: number;
}
export interface Animal {
  /** The file in the glTF folder of the pack. */
  file: string;
  /** From the size in the pack to paces in the game. */
  size: number;
  /** Which region each material of the pack is. */
  regions: Record<string, Region>;
  /** Only its bones and moves are used. */
  bare?: true;
  /** Part of the triangles that stays. */
  detail?: number;
  /** KayKit heads are large, so heads grow a little. */
  head?: { bone: string; by: number };
  /** Round spots in another color, in the measures of the pack: middle and how far they reach. */
  patches?: readonly { at: Point; reach: Point; region?: Region }[];
  /** Small round spots on both flanks: how high, how far back, and how large. */
  dots?: readonly (readonly [y: number, z: number, size: number])[];
  /** A hard part that hangs on a bone by itself, such as antlers. `thick` makes it sturdier, in the measures of the pack. */
  hung?: { mesh: string; bone: string; region: Region; thick: number };
  /** Round things to add. */
  extra?: readonly Round[];
  /** Moves in the game, and what they are called in the pack. */
  clips: Record<string, string>;
}

const both = (round: Omit<Round, 'bone'> & { bone: string }): Round[] =>
  ['L', 'R'].map((side, i) => {
    const way = i ? -1 : 1;
    const { at, turn } = round;
    return {
      ...round,
      bone: round.bone.replace('*', `.${side}`),
      at: [at[0] * way, at[1], at[2]],
      ...(turn && { turn: [turn[0], turn[1] * way, turn[2] * way] as const }),
    };
  });
/** What the wool of a sheep shrinks towards. */
const BEHIND: Point = [0, 2.85, -1.05];
const FRONT: Point = [0, 2.8, 0.75];
const NECK: Point = [0, 3.55, 2.6];
const tuft = (bone: string, at: Point, size: number): Round => ({
  region: 'coat',
  bone,
  at,
  reach: [size, size * 0.94, size],
  wool: bone === 'Torso' ? BEHIND : bone === 'Neck2' ? NECK : FRONT,
  detail: 2,
});

/** Wool on the head stays when the sheep is shorn. */
const tuftOn = (at: Point, reach: Point): Round => ({ region: 'coat', bone: 'Head', at, reach });

/** The light part around the tail of a deer. */
const RUMP = { at: [0, 2.3, -1.75] as Point, reach: [0.6, 0.55, 0.42] as Point, region: 'light' as const };
const DEER_CLIPS = {
  idle: 'Idle',
  look: 'Idle_2',
  graze: 'Eating',
  walk: 'Walk',
  run: 'Gallop',
  leap: 'Gallop_Jump',
  fall: 'Death',
};

const teat = (x: number, z: number) =>
  ({ region: 'udder', bone: 'Torso', at: [x, 1.42, z], reach: [0.075, 0.17, 0.075] }) as const;

export const ANIMALS: Record<string, Animal> = {
  cow: {
    file: 'Cow.gltf',
    size: 0.44,
    regions: {
      Main: 'coat',
      Main_Light: 'light',
      Hooves: 'hoof',
      Muzzle: 'nose',
      Eye_Black: 'eye',
      Eye_White: 'white',
      Horns: 'horn',
    },
    head: { bone: 'Head', by: 1.2 },
    patches: [
      // The head, up to the white stripe that the model has by itself.
      { at: [0, 3.95, 4.3], reach: [1.6, 1.5, 1.35] },
      { at: [0.9, 3.5, 0.75], reach: [1.0, 0.95, 0.72] },
      { at: [0.9, 2.95, 0.25], reach: [0.8, 0.62, 0.75] },
      { at: [0.75, 3.8, -1.75], reach: [1.15, 0.7, 0.62] },
      { at: [0.9, 3.15, -2.2], reach: [0.7, 0.75, 0.55] },
      { at: [-0.9, 3.65, 1.35], reach: [0.95, 0.85, 0.62] },
      { at: [-0.95, 3.05, 1.75], reach: [0.8, 0.7, 0.55] },
      { at: [-0.95, 3.35, -0.55], reach: [0.85, 0.5, 0.75] },
      { at: [-0.75, 3.75, -1.35], reach: [0.9, 0.75, 0.75] },
      { at: [-0.95, 2.6, -2.15], reach: [0.7, 0.6, 0.5] },
    ],
    extra: [
      { region: 'udder', bone: 'Torso', at: [0, 1.82, -1.2], reach: [0.38, 0.34, 0.46] },
      teat(0.17, -1.02),
      teat(-0.17, -1.02),
      teat(0.17, -1.38),
      teat(-0.17, -1.38),
    ],
    clips: {
      idle: 'Idle',
      look: 'Idle_2',
      graze: 'Eating',
      walk: 'Walk',
      run: 'Gallop',
      hurt: 'Idle_HitReact1',
      fall: 'Death',
    },
  },
  sheep: {
    file: 'Cow.gltf',
    size: 0.285,
    bare: true,
    detail: 0.5,
    regions: {},
    extra: [
      // What is left without the wool.
      { region: 'light', bone: 'Torso', at: [0, 2.85, -1.05], reach: [0.98, 1.02, 1.35] },
      { region: 'light', bone: 'Torso2', at: [0, 2.8, 0.75], reach: [0.95, 1.05, 1.4] },
      { region: 'coat', bone: 'Neck1', at: [0, 3.25, 2.1], reach: [0.62, 0.75, 0.85] },
      { region: 'coat', bone: 'Neck2', at: [0, 3.55, 2.8], reach: [0.5, 0.58, 0.7] },
      // Wool: three large heaps with tufts around them.
      { region: 'coat', bone: 'Torso', at: [0, 2.95, -1.15], reach: [1.36, 1.3, 1.4], wool: BEHIND },
      { region: 'coat', bone: 'Torso2', at: [0, 2.9, 0.55], reach: [1.4, 1.32, 1.55], wool: FRONT },
      ...both(tuft('Torso', [0.95, 3.45, -1.6], 0.72)),
      ...both(tuft('Torso', [1.08, 2.6, -1.35], 0.74)),
      ...both(tuft('Torso', [0.98, 3.6, -0.35], 0.72)),
      ...both(tuft('Torso2', [1.12, 2.7, 0.1], 0.74)),
      ...both(tuft('Torso2', [0.95, 3.55, 0.95], 0.72)),
      ...both(tuft('Torso2', [1.02, 2.65, 1.45], 0.7)),
      tuft('Torso', [0, 4.0, -1.1], 0.78),
      tuft('Torso2', [0, 4.02, 0.3], 0.8),
      tuft('Torso', [0, 3.2, -2.45], 0.72),
      tuft('Torso2', [0, 3.75, 1.6], 0.84),
      tuft('Torso2', [0, 2.75, 2.1], 0.82),
      tuft('Neck2', [0, 3.75, 2.55], 0.8),
      // The head, with a cap of wool and hanging ears.
      { region: 'patch', bone: 'Head', at: [0, 3.95, 3.75], reach: [0.62, 0.68, 0.78] },
      { region: 'patch', bone: 'Head', at: [0, 3.62, 4.45], reach: [0.44, 0.45, 0.66], turn: [0.35, 0, 0] },
      { region: 'nose', bone: 'Head', at: [0, 3.62, 5.02], reach: [0.22, 0.14, 0.14], detail: 1 },
      tuftOn([0, 4.55, 3.55], [0.6, 0.48, 0.58]),
      ...both(tuftOn([0.34, 4.42, 3.25], [0.42, 0.44, 0.46])),
      ...both({
        region: 'patch',
        bone: 'Head',
        at: [0.84, 4.05, 3.45],
        reach: [0.46, 0.15, 0.25],
        turn: [0.2, 0.2, -0.45],
        detail: 1,
      }),
      ...both({ region: 'white', bone: 'Head', at: [0.44, 4.02, 4.2], reach: [0.17, 0.21, 0.17], detail: 1 }),
      ...both({ region: 'eye', bone: 'Head', at: [0.5, 4.02, 4.28], reach: [0.13, 0.17, 0.13], detail: 1 }),
      // Legs.
      ...both({
        region: 'patch',
        bone: 'FrontUpperLeg*',
        at: [0.61, 1.7, 1.95],
        reach: [0.3, 0.85, 0.32],
        detail: 1,
      }),
      ...both({
        region: 'patch',
        bone: 'FrontLowerLeg*',
        at: [0.61, 0.75, 1.98],
        reach: [0.24, 0.72, 0.26],
        detail: 1,
      }),
      ...both({ region: 'hoof', bone: 'FF*', at: [0.61, 0.17, 2.08], reach: [0.3, 0.19, 0.36], detail: 1 }),
      ...both({
        region: 'patch',
        bone: 'BackUpperLeg*',
        at: [0.58, 1.72, -2.1],
        reach: [0.3, 0.78, 0.36],
        turn: [0.8, 0, 0],
        detail: 1,
      }),
      ...both({
        region: 'patch',
        bone: 'BackLowerLeg*',
        at: [0.57, 0.78, -2.45],
        reach: [0.24, 0.74, 0.27],
        detail: 1,
      }),
      ...both({
        region: 'hoof',
        bone: 'FFB*',
        at: [0.57, 0.17, -2.33],
        reach: [0.3, 0.19, 0.36],
        detail: 1,
      }),
      {
        region: 'coat',
        bone: 'Torso',
        at: [0, 3.6, -2.9],
        reach: [0.34, 0.5, 0.3],
        turn: [-0.5, 0, 0],
        wool: BEHIND,
      },
    ],
    clips: { idle: 'Idle', look: 'Idle_2', graze: 'Eating', walk: 'Walk', run: 'Gallop' },
  },
  deer: {
    file: 'Deer.gltf',
    size: 0.4,
    regions: {
      Main: 'coat',
      Main_Light: 'light',
      Main_Dark: 'nose',
      Hooves: 'hoof',
      Eye_Lighter: 'light',
      Eye_Black: 'eye',
      Eye_White: 'white',
    },
    head: { bone: 'Head', by: 1.24 },
    patches: [RUMP],
    dots: [
      [2.66, -1.22, 0.11],
      [2.4, -1.05, 0.1],
      [2.72, -0.86, 0.12],
      [2.42, -0.68, 0.12],
      [2.74, -0.48, 0.09],
      [2.42, -0.28, 0.12],
      [2.72, -0.08, 0.12],
      [2.42, 0.14, 0.11],
      [2.72, 0.34, 0.11],
    ],
    clips: DEER_CLIPS,
  },
  stag: {
    file: 'Stag.gltf',
    size: 0.47,
    regions: {
      Material: 'coat',
      'Material.001': 'hoof',
      'Material.003': 'light',
      'Material.010': 'nose',
      'Material.011': 'eye',
    },
    head: { bone: 'Head', by: 1.16 },
    patches: [RUMP],
    hung: { mesh: 'Stag_Horns', bone: 'Head', region: 'horn', thick: 0.05 },
    clips: DEER_CLIPS,
  },
};
