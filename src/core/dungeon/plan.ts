import { DUNGEONS, HALLS, type DungeonId, type RankId } from '../data';
import { clamp, distance, type Vec2 } from '../math';
import type { Rng } from '../rng';
import { amberPlan } from './amber';
import { cellarPlan } from './cellar';
import { chapelPlan } from './chapel';
import { rootsPlan } from './roots';

/** Squares of the world with straight sides, between the lines of their walls. */
export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}
/** Ground to stand on. A round one is what lies within its circle too. */
export interface Area extends Rect {
  readonly round?: { readonly x: number; readonly z: number; readonly r: number };
}
export type Side = 'up' | 'right' | 'down' | 'left';
export const SIDES: Record<Side, Vec2> = {
  up: { x: 0, z: -1 },
  right: { x: 1, z: 0 },
  down: { x: 0, z: 1 },
  left: { x: -1, z: 0 },
};
const OPPOSITE: Record<Side, Side> = { up: 'down', down: 'up', left: 'right', right: 'left' };

/** What stands in a room. Barrels and crates break, and the rest is in the way. */
/** A tun is a cask as large as a house. */
export type FittingId = 'pillar' | 'barrel' | 'crate' | 'stairs' | 'chest' | 'tun' | 'fire';
export interface Fitting extends Vec2 {
  readonly id: FittingId;
  readonly r: number;
  readonly turn: number;
}
export const isBreakable = ({ id }: Fitting) => id === 'barrel' || id === 'crate';

/** What a room is for. It says who lives there before anybody climbs up. */
export type Theme =
  | ('racks' | 'guard' | 'range' | 'lane' | 'channel' | 'vault')
  | ('library' | 'glade' | 'thicket' | 'grove' | 'hollow' | 'heart')
  | ('chime' | 'cistern' | 'rose' | 'choir' | 'nave' | 'belfry')
  | ('prism' | 'gallery' | 'solar' | 'shaft' | 'hoard' | 'scarab')
  | 'camp';
/** A flower that holds light, or a bud that opens for who touches it. */
export interface Flower extends Vec2 {
  /** It holds a light from the start. */
  readonly lit?: boolean;
  /** Its room is solved when all of these hold one. */
  readonly goal?: boolean;
  /** It has a light of its own, which goes out after a while. These stand where somebody fights. */
  readonly bud?: boolean;
}
/** Roots that flee from the light of a flower: thorns in the way then open, and a bridge of roots is gone. */
export interface Gate extends Rect {
  readonly kind: 'thorns' | 'bridge';
  /** The flower, by its place in the list of the room. */
  readonly by: number;
}
/** What a window and its bell have in common, besides their color. */
export const BELL_SIGNS = ['sun', 'moon', 'star', 'drop'] as const;
export type BellSign = (typeof BELL_SIGNS)[number];
/** One that belongs to a song, one that calls or sends away water, or one that stops everybody around. */
export interface BellPlace extends Vec2 {
  readonly does: 'song' | 'tide' | 'alarm';
  readonly sign?: BellSign;
}
/** A way that lies dry at low water, or planks that only float at high water. */
export interface Crossing extends Rect {
  readonly kind: 'ford' | 'raft';
}
/** Daylight that comes in through a hole in the wall, and where it goes. */
export interface Sun extends Vec2 {
  readonly to: Vec2;
}
/** A lens of amber on a stand, which a blow turns. */
export interface LensPlace extends Vec2 {
  /** What it can look at, one after the other. Without these it swings to whoever is close. */
  readonly to?: readonly Vec2[];
  /** At which of them it looks first. */
  readonly at?: number;
  /** It also sends light this much further round, in radians. */
  readonly splits?: number;
  /** Daylight falls on it from above. */
  readonly isSun?: boolean;
}
export interface Room extends Area {
  /** In a camp nobody waits, and a fire gives all hearts back. */
  readonly kind: 'entry' | 'room' | 'puzzle' | 'hidden' | 'camp' | 'throne';
  /** How far along the way it lies. Two rooms to choose from share it, and a hidden one has that of its neighbour. */
  readonly step: number;
  /** Fights until here, this one included. They get harder with it. */
  readonly level: number;
  readonly fittings: Fitting[];
  readonly theme?: Theme;
  /** Paces that the floor lies above the stairs. Nothing but pictures asks for it. */
  readonly floor?: number;
  /** Who waits here, in order, where that is not left to chance. */
  readonly company?: readonly RankId[];
  /** Where somebody can walk, when that is not everywhere. Casks can cross the rest. */
  readonly walk?: readonly Area[];
  readonly casks?: readonly Vec2[];
  readonly plates?: readonly Vec2[];
  readonly blooms?: readonly Flower[];
  readonly gates?: readonly Gate[];
  /** Where a hedge of roots stands between the parts of a room. */
  readonly hedges?: readonly Rect[];
  readonly bells?: readonly BellPlace[];
  /** The bells that open its door, by their place in that list, in the order that its windows show. */
  readonly song?: readonly number[];
  readonly crossings?: readonly Crossing[];
  readonly suns?: readonly Sun[];
  readonly lenses?: readonly LensPlace[];
  /** Its door opens when light falls on all of these. */
  readonly locks?: readonly Vec2[];
  /** Amber between two parts of the room, which light melts. */
  readonly seams?: readonly Rect[];
  /** Where there is water, and whether it is high when somebody comes in. */
  readonly water?: { readonly areas: readonly Rect[]; readonly isHigh?: boolean };
  /** What falls down for whoever clears it. */
  readonly prize?: 'hearts' | 'coins';
}
/** Between two rooms. */
export interface Passage {
  /** Rooms by number. Its door opens when everything in the first one is done. */
  readonly from: number;
  readonly to: number;
  /** The way it leads. */
  readonly side: Side;
  readonly hall: Rect;
  /** The middle of both openings, on the line of the wall. */
  readonly out: Vec2;
  readonly in: Vec2;
  /** Whoever takes one of these leaves the others shut. */
  readonly isChoice?: boolean;
  /** Behind a cracked wall, which a rolling cask breaks. */
  readonly isCracked?: boolean;
  /** Behind thorns, which flee from this flower of the first room. */
  readonly litBy?: number;
  /** Behind water that falls down, until it is low in the first room. */
  readonly isDrowned?: boolean;
  /** Behind amber, until light fell on it. */
  readonly isSealed?: boolean;
}
export interface Plan {
  readonly rooms: Room[];
  readonly passages: Passage[];
}

const { cell: CELL } = HALLS;
export const middleOf = ({ x0, z0, x1, z1 }: Rect): Vec2 => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 });
const meets = (a: Rect, b: Rect, gap: number) =>
  a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.z0 < b.z1 + gap && b.z0 < a.z1 + gap;

/** Counted in squares: a room that is entered through `at`, somewhere in the middle of its side. */
function besides(at: Vec2, side: Side, wide: number, deep: number, slide: number): Rect {
  const { x, z } = SIDES[side];
  if (x) {
    const z0 = at.z - slide;
    return { x0: x > 0 ? at.x : at.x - wide + 1, x1: x > 0 ? at.x + wide : at.x + 1, z0, z1: z0 + deep };
  }
  const x0 = at.x - slide;
  return { x0, x1: x0 + wide, z0: z > 0 ? at.z : at.z - deep + 1, z1: z > 0 ? at.z + deep : at.z + 1 };
}

/** Lays rooms after each other, without one on top of another. Returns null when it got stuck. */
function tryPlan(id: DungeonId, rng: Rng): { squares: Rect[]; halls: Rect[]; sides: Side[] } | null {
  const { rooms } = DUNGEONS[id];
  const squares: Rect[] = [{ x0: 0, z0: 0, x1: HALLS.entry, z1: HALLS.entry }];
  const halls: Rect[] = [];
  const sides: Side[] = [];
  for (let n = 1; n <= rooms; n++) {
    const from = squares.at(-1)!;
    const before = sides.at(-1);
    // Never back the way it came, and the first door lies opposite the stairs.
    const open: Side[] = before
      ? (['up', 'right', 'left'] as const).filter((side) => side !== OPPOSITE[before])
      : ['up'];
    const side = rng.pick(open);
    const isLast = n === rooms;
    const size = () => (isLast ? HALLS.throne : rng.int(HALLS.room[0], HALLS.room[1]));
    const [wide, deep] = [size(), size()];
    const { x, z } = SIDES[side];
    // The square of the corridor next to the wall: never in a corner of the room.
    const along = x ? [from.z0, from.z1] : [from.x0, from.x1];
    const [least, most] = [along[0]! + 1, along[1]! - 2];
    const at = before ? rng.int(least, most) : least;
    const first = x
      ? { x: x > 0 ? from.x1 : from.x0 - 1, z: at }
      : { x: at, z: z > 0 ? from.z1 : from.z0 - 1 };
    const last = { x: first.x + x * (HALLS.corridor - 1), z: first.z + z * (HALLS.corridor - 1) };
    const hall = {
      x0: Math.min(first.x, last.x),
      z0: Math.min(first.z, last.z),
      x1: Math.max(first.x, last.x) + 1,
      z1: Math.max(first.z, last.z) + 1,
    };
    // The captain stands opposite the door of its hall.
    const width = x ? deep : wide;
    const slide = isLast ? (width - 1) / 2 : rng.int(1, width - 2);
    const room = besides({ x: last.x + x, z: last.z + z }, side, wide, deep, slide);
    if (squares.some((other) => meets(other, room, 1))) return null;
    if (halls.some((other) => meets(other, room, 1))) return null;
    if (squares.some((other) => other !== from && meets(other, hall, 0))) return null;
    squares.push(room);
    halls.push(hall);
    sides.push(side);
  }
  return { squares, halls, sides };
}
const inPaces = ({ x0, z0, x1, z1 }: Rect): Rect => ({
  x0: x0 * CELL,
  z0: z0 * CELL,
  x1: x1 * CELL,
  z1: z1 * CELL,
});

/** Dungeons whose rooms are made by hand. What stands where still changes with every visit. */
const MADE: Partial<Record<DungeonId, (rng: Rng) => Plan>> = {
  cellar: cellarPlan,
  roots: rootsPlan,
  chapel: chapelPlan,
  amber: amberPlan,
};

/** The hall of a captain that the camera shows before the fight. */
export const isGreat = ({ kind, theme }: Room) => kind === 'throne' && theme !== undefined;
/** Another layout on every visit. */
export function planOf(id: DungeonId, rng: Rng): Plan {
  return MADE[id]?.(rng) ?? chancePlan(id, rng);
}
/** Square rooms in a row. */
function chancePlan(id: DungeonId, rng: Rng): Plan {
  let made = tryPlan(id, rng);
  while (!made) made = tryPlan(id, rng);
  const { squares, halls, sides } = made;
  const passages = halls.map((squaresOfHall, i): Passage => {
    const hall = inPaces(squaresOfHall);
    const { x, z } = SIDES[sides[i]!];
    const { x: mx, z: mz } = middleOf(hall);
    const half = (HALLS.corridor * CELL) / 2;
    return {
      from: i,
      to: i + 1,
      side: sides[i]!,
      hall,
      out: { x: mx - x * half, z: mz - z * half },
      in: { x: mx + x * half, z: mz + z * half },
    };
  });
  const rooms = squares.map((square, n): Room => {
    const rect = inPaces(square);
    const kind = n === 0 ? 'entry' : n === squares.length - 1 ? 'throne' : 'room';
    const doors = [passages[n - 1]?.in, passages[n]?.out].filter((door) => door !== undefined);
    return { ...rect, kind, step: n, level: n, fittings: furnish(rect, kind, doors, sides[n - 1], rng) };
  });
  return { rooms, passages };
}

function furnish(rect: Rect, kind: Room['kind'], doors: Vec2[], side: Side | undefined, rng: Rng): Fitting[] {
  const middle = middleOf(rect);
  const list: Fitting[] = [];
  if (kind === 'entry') {
    list.push({ id: 'stairs', x: middle.x, z: rect.z1 - 1.6, r: 0, turn: Math.PI });
  } else {
    // In even rooms pillars stand on lines between squares, and in odd ones a little closer.
    const [far, wide] = kind === 'throne' ? [7, 7] : [rng.range(4, 5), rng.range(4, 5)];
    const shape = kind === 'throne' ? 'four' : rng.pick(['none', 'two', 'two', 'four'] as const);
    const turned = rng.chance(0.5);
    const places: [number, number][] =
      shape === 'none'
        ? []
        : shape === 'four'
          ? [
              [-1, -1],
              [1, -1],
              [-1, 1],
              [1, 1],
            ]
          : turned
            ? [
                [-1, 0],
                [1, 0],
              ]
            : [
                [-1, -1],
                [1, 1],
              ];
    for (const [x, z] of places)
      list.push({
        id: 'pillar',
        x: middle.x + x * wide,
        z: middle.z + z * far,
        r: HALLS.pillar,
        turn: 0,
      });
  }
  if (kind === 'throne') {
    const { x, z } = SIDES[side!];
    const half = (x ? rect.x1 - rect.x0 : rect.z1 - rect.z0) / 2 - 2.4;
    const at = { x: middle.x + x * half, z: middle.z + z * half };
    list.push({ id: 'chest', ...at, r: 1, turn: Math.atan2(-x, -z) });
  }
  // Barrels and crates stand together in corners, and never in front of a door.
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [x, z] of rng.shuffle(corners).slice(0, kind === 'entry' ? 1 : rng.int(1, 3))) {
    const corner = { x: x > 0 ? rect.x1 : rect.x0, z: z > 0 ? rect.z1 : rect.z0 };
    const spots: [number, number][] = [
      [1.25, 1.25],
      [2.5, 1.2],
      [1.2, 2.5],
    ];
    for (const [dx, dz] of spots.slice(0, rng.int(1, 3))) {
      const at = { x: corner.x - x * dx, z: corner.z - z * dz };
      if (doors.some((door) => distance(door, at) < 2.6)) continue;
      if (list.some((other) => distance(other, at) < other.r + 0.9)) continue;
      const id = rng.chance(0.55) ? 'barrel' : 'crate';
      list.push({ id, ...at, r: 0.55, turn: rng.range(0, Math.PI * 2) });
    }
  }
  return list;
}

/** The ground that somebody can walk on, as areas that overlap in the doors. */
export class Ground {
  /** Everywhere between its walls, and the part of it where somebody can walk. */
  readonly rooms: Area[];
  private readonly walks: readonly (readonly Area[])[];
  private readonly halls: Area[][];
  private readonly gates: readonly (readonly Area[])[];
  constructor({ rooms, passages }: Plan) {
    const { wall, opening } = HALLS;
    const shrink = (area: Area, x: number, z: number): Area => ({
      x0: area.x0 + x,
      z0: area.z0 + z,
      x1: area.x1 - x,
      z1: area.z1 - z,
      ...(area.round && { round: { ...area.round, r: area.round.r - x } }),
    });
    this.rooms = rooms.map((room) => shrink(room, wall, wall));
    this.walks = rooms.map(
      ({ walk }, n) => walk?.map((area) => shrink(area, wall, wall)) ?? [this.rooms[n]!],
    );
    this.gates = rooms.map(({ gates = [], crossings = [], seams = [] }) => [
      ...[...gates, ...crossings].map((gate) => shrink(gate, wall, wall)),
      // They only fill the gap, so the way through reaches further than they do.
      ...seams.map((seam) => shrink(seam, wall, -1.6)),
    ]);
    this.halls = passages.map(({ hall, side, ...passage }) => {
      const through = (at: Vec2): Rect => {
        const [dx, dz] = SIDES[side].x ? [2.5, opening] : [opening, 2.5];
        return { x0: at.x - dx, z0: at.z - dz, x1: at.x + dx, z1: at.z + dz };
      };
      return [shrink(hall, wall, wall), through(passage.out), through(passage.in)];
    });
  }
  /** Where somebody can go who is in a room with closed doors. */
  inRoom(room: number): Area[] {
    return [...this.walks[room]!];
  }
  /** What a gate of a room adds to it while it lets somebody through. */
  gate(room: number, n: number): Area {
    return this.gates[room]![n]!;
  }
  gatesOf(room: number): readonly Area[] {
    return this.gates[room]!;
  }
  /** The parts of a room, each without anything in the way. */
  partsOf(room: number): readonly Area[] {
    return this.walks[room]!;
  }
  /** The same for who can reach these rooms and passages. */
  within(rooms: Iterable<number>, passages: Iterable<number>): Area[] {
    const list: Area[] = [];
    for (const n of rooms) list.push(...this.walks[n]!);
    for (const n of passages) list.push(...this.halls[n]!);
    return list;
  }
}
/** Whether a round body stands on one of them. */
export const standsOn = (areas: readonly Area[], { x, z }: Vec2, r = 0) =>
  areas.some(
    (a) =>
      x >= a.x0 + r &&
      x <= a.x1 - r &&
      z >= a.z0 + r &&
      z <= a.z1 - r &&
      (!a.round || Math.hypot(x - a.round.x, z - a.round.z) <= a.round.r - r + 1e-6),
  );
/** Brings a round body back to the closest place where it can stand. */
export function keepOn(areas: readonly Area[], p: Vec2, r: number): void {
  if (standsOn(areas, p, r)) return;
  let best = Infinity;
  let [bx, bz] = [p.x, p.z];
  for (const { x0, z0, x1, z1, round } of areas) {
    let x = clamp(p.x, x0 + r, x1 - r);
    let z = clamp(p.z, z0 + r, z1 - r);
    if (round) {
      const far = Math.hypot(x - round.x, z - round.z);
      const most = round.r - r;
      if (far > most) {
        x = clamp(round.x + ((x - round.x) / far) * most, x0 + r, x1 - r);
        z = clamp(round.z + ((z - round.z) / far) * most, z0 + r, z1 - r);
      }
    }
    const d = Math.hypot(x - p.x, z - p.z);
    if (d >= best) continue;
    best = d;
    [bx, bz] = [x, z];
  }
  p.x = bx;
  p.z = bz;
}
