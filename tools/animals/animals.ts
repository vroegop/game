/**
 * Which animals of the pack come into the game, and how they are made to fit beside KayKit characters.
 * The pack is "Ultimate Animated Animals" by Quaternius, CC0: https://quaternius.com/packs/ultimateanimatedanimals.html
 * All its animals have the same moves, so another one is another entry here.
 */
export type Point = readonly [number, number, number];

/** What a corner belongs to. The game gives every region its color, so one model has many coats. */
export const REGIONS = ['coat', 'patch', 'light', 'nose', 'hoof', 'horn', 'eye', 'white', 'udder'] as const;
export type Region = (typeof REGIONS)[number];

export interface Animal {
  /** The file in the glTF folder of the pack. */
  file: string;
  /** From the size in the pack to paces in the game. */
  size: number;
  /** Which region each material of the pack is. */
  regions: Record<string, Region>;
  /** KayKit heads are large, so heads grow a little. */
  head: { bone: string; by: number };
  /** Round spots in another color, in the measures of the pack: middle and how far they reach. */
  patches?: readonly { at: Point; reach: Point }[];
  /** Round things to add, which move along with a bone. */
  extra?: readonly { region: Region; bone: string; at: Point; reach: Point }[];
  /** Moves in the game, and what they are called in the pack. */
  clips: Record<string, string>;
}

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
};
