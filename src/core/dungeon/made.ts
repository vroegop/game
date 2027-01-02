import { HALLS } from '../data';
import { distance, type Vec2 } from '../math';
import type { Area, Fitting, LensPlace, Passage, Plan, Rect, Room, Side } from './plan';

// What the dungeons that are made by hand are built with.

const { cell: CELL } = HALLS;
/** Paces from the middle of a round room to the middle of its walls, for so many walls of one square. */
export const roundOf = (walls: number) => CELL / 2 / Math.tan(Math.PI / walls);
/** How long a corridor is. */
export const LONG = HALLS.corridor * CELL;

export const square = (x: number, z: number, wide: number, deep: number): Rect => ({
  x0: x - wide / 2,
  z0: z - deep / 2,
  x1: x + wide / 2,
  z1: z + deep / 2,
});
export const circle = (x: number, z: number, r: number): Area => ({
  ...square(x, z, r * 2, r * 2),
  round: { x, z, r },
});

/** The same room seen in a mirror. */
const flipped = <T extends Rect>({ x0, x1, ...rest }: T) => ({ ...rest, x0: -x1, x1: -x0 }) as T;
const mirrored = <T extends Vec2>(at: T): T => ({ ...at, x: -at.x });
const lensMirrored = ({ to, splits, ...lens }: LensPlace): LensPlace => ({
  ...mirrored(lens),
  ...(to && { to: to.map(mirrored) }),
  ...(splits && { splits: -splits }),
});
export function mirror({ rooms, passages }: Plan): Plan {
  const area = (one: Area): Area => ({ ...flipped(one), ...(one.round && { round: mirrored(one.round) }) });
  const other: Record<Side, Side> = { up: 'up', down: 'down', left: 'right', right: 'left' };
  return {
    rooms: rooms.map((room) => ({
      ...room,
      ...area(room),
      fittings: room.fittings.map((one) => ({ ...mirrored(one), turn: -one.turn })),
      ...(room.walk && { walk: room.walk.map(area) }),
      ...(room.casks && { casks: room.casks.map(mirrored) }),
      ...(room.plates && { plates: room.plates.map(mirrored) }),
      ...(room.blooms && { blooms: room.blooms.map(mirrored) }),
      ...(room.gates && { gates: room.gates.map(flipped) }),
      ...(room.hedges && { hedges: room.hedges.map(flipped) }),
      ...(room.bells && { bells: room.bells.map(mirrored) }),
      ...(room.suns && { suns: room.suns.map((sun) => ({ ...mirrored(sun), to: mirrored(sun.to) })) }),
      ...(room.lenses && { lenses: room.lenses.map(lensMirrored) }),
      ...(room.locks && { locks: room.locks.map(mirrored) }),
      ...(room.seams && { seams: room.seams.map(flipped) }),
      ...(room.crossings && { crossings: room.crossings.map(flipped) }),
      ...(room.water && { water: { ...room.water, areas: room.water.areas.map(flipped) } }),
    })),
    passages: passages.map((one) => ({
      ...one,
      side: other[one.side],
      hall: flipped(one.hall),
      out: mirrored(one.out),
      in: mirrored(one.in),
    })),
  };
}

/** A corridor that goes up from a place on a wall, or to the right. */
export function corridor(from: number, to: number, out: Vec2, side: 'up' | 'right', long: number): Passage {
  const into = side === 'up' ? { x: out.x, z: out.z - long } : { x: out.x + long, z: out.z };
  const hall =
    side === 'up' ? square(out.x, out.z - long / 2, CELL, long) : square(out.x + long / 2, out.z, long, CELL);
  return { from, to, side, hall, out, in: into };
}

export const fit = (id: Fitting['id'], x: number, z: number, r: number, turn = 0): Fitting => ({
  id,
  x,
  z,
  r,
  turn,
});
export const pillar = (x: number, z: number) => fit('pillar', x, z, HALLS.pillar);

/** The closest of a few places. */
export const closest = <T extends Vec2>(list: readonly T[], to: Vec2): T | undefined =>
  [...list].sort((a, b) => distance(a, to) - distance(b, to))[0];

/** Collects the rooms of a plan in the order of their numbers. */
export class Rooms {
  readonly rooms: Room[] = [];
  readonly passages: Passage[] = [];
  add(
    area: Area,
    kind: Room['kind'],
    about: { step: number; level: number; floor: number } & Partial<Omit<Room, 'kind'>>,
  ): void {
    this.rooms.push({ ...area, kind, ...about, fittings: about.fittings ?? [] });
  }
}
