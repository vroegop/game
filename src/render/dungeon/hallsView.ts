import { type Group, Matrix4, Vector3 } from 'three';
import { DUNGEONS, HALLS, type HallId } from '../../core/data';
import type { DungeonRun } from '../../core/dungeon/dungeon';
import { BANKS } from '../../core/dungeon/cellar';
import { WELL } from '../../core/dungeon/amber';
import { BANKS as EDGES } from '../../core/dungeon/roots';
import {
  isBreakable,
  isGreat,
  SIDES,
  type Fitting,
  type Passage,
  type Rect,
  type Room,
  type Side,
  type Theme,
} from '../../core/dungeon/plan';
import { clamp, distance, type Vec2 } from '../../core/math';
import { Rng } from '../../core/rng';
import { honeyFloor } from '../craft/amberwork';
import { songCells, tiling } from '../craft/chapelwork';
import { paving, slabs, type FloorLook } from '../craft/cellar';
import { HEART, soil } from '../craft/rootwork';
import { BARS, hallParts, type HallThing } from '../craft/halls';
import { ease, frame, now, random, smooth } from '../engine/frame';
import { build as made, isSolidMesh } from '../engine/geometry';
import type { Assortment, FreeCopies } from '../engine/assortment';
import type { Point } from '../engine/particles';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** Something that stands at the edge of a hall, with what hangs on it. It sinks when it is in the way. */
interface Standing extends Vec2 {
  thing: HallThing;
  turn: number;
  copies: FreeCopies;
  slot: number;
  /** How much of it is there, from `STUB` to 1. */
  up: number;
  /** The way that it looks into its room. Who stands behind it sees right through. Null for what has no back. */
  faces: number | null;
  /** How high its foot is when all of it is there, and how much it is stretched. */
  y: number;
  tall: number;
  /** It only sinks when somebody is right behind it, because one can see past it. */
  r: number;
  isDark: boolean;
  /** What is left of it when it sank, for what is no stone. */
  curb: { copies: FreeCopies; slot: number } | null;
  hangs: Hanging[];
  /** Takes its light away. */
  dark: (() => void) | null;
  light: { x: number; y: number; z: number; size: number } | null;
}
interface Hanging {
  copies: FreeCopies;
  slot: number;
  at: readonly [x: number, y: number, z: number];
  turn: number;
  size: number;
}
/** A place along a wall, and the way that it looks. */
interface Spot extends Vec2 {
  turn: number;
  /** On which side of the room, and how many walls from the middle of that side. */
  side: Side;
  off: number;
}
/** What hangs on a wall. */
interface Trim {
  torch?: boolean;
  lantern?: boolean;
  hangs?: readonly (readonly [HallThing, out: number, y: number, size?: number])[];
}
/** Bars that fall down in an opening. */
interface Door extends Vec2 {
  /** Which way it is in, by its number. */
  way: number;
  turn: number;
  copies: FreeCopies;
  slot: number;
  /** 1 is shut. */
  shut: number;
  isShut: boolean;
  wall: Standing;
}
interface Torch extends Vec2 {
  y: number;
  copies: FreeCopies;
  slot: number;
  turn: number;
  wall: Standing;
  /** Larger than that of a torch. */
  size?: number;
}

const { cell: CELL } = HALLS;
/** What is left of a wall between the camera and the hero: enough to see where the room ends. */
const STUB = 0.13;
/** A wall is in the way from this far in front of the hero on. */
const BEFORE = 1.1;
/** How high a wall is. */
const STOREY = 4;
/** Walls along stairs reach deeper, so that no dark shows under them. */
const STAIRS = { deeper: 0.8, tall: 1.4, step: 0.5 } as const;
/** Lanterns hang so far from their wall, and so high. */
const LANTERN = { out: 2.1, high: 4.5 } as const;
/** Around a pillar. */
const CROWN = 0.95;
const TORCH = { high: 2.05, out: 0.5, size: 1.1 } as const;
/** Bars fall fast and go up slowly. */
const DOOR = { falls: 0.22, opens: 0.9 } as const;
/** Paces in which fire gives off sparks. */
const IN_SIGHT = 22;
/** Floors with earth instead of tiles, by part. */
const EARTH: Record<HallId, number> = {
  ...{ cellar: 0.12, roots: 0.85, chapel: 0.05, amber: 0.3, iron: 0.08 },
  ...{ sand: 0.55, petal: 0.5, ice: 0.25, storm: 0.1 },
};
/** What floats goes down in these, as snow or petals do, and up in the others. */
const FALLS = new Set<HallId>(['petal', 'ice', 'sand']);
/** Dungeons that are made by hand. */
const isMade = (hall: HallId) =>
  hall === 'cellar' || hall === 'roots' || hall === 'chapel' || hall === 'amber';
const how = new Matrix4();
const turned = new Matrix4();
const sized = new Vector3();
const scaleOf = (x: number, y: number, z: number) => sized.set(x, y, z);

const HIGH_UP: ReadonlySet<HallThing> = new Set([
  ...(['aloft', 'lofty', 'lancet', 'songFrame', 'drawers', 'rafter'] as const),
]);
/** Where the beetle of the vaults hangs in its amber: the middle of the wall behind the chest. */
export const beetleWall = ({ round }: Room): Vec2 => ({ x: round!.x, z: round!.z - round!.r });
/** How deep the pits of the vaults are, and the one that goes down through all floors. */
const PITS = { low: 1.9, shaft: 15 } as const;

/**
 * The halls of a dungeon, as a doll's house: walls between the camera and the fight sink into the floor. Rooms are made
 * when their door opens, and everything shares two draw calls.
 */
export class HallsView implements View {
  private readonly stage: Stage;
  private readonly trip: DungeonRun;
  private readonly hall: HallId;
  private readonly things: Assortment<HallThing>;
  private readonly floors: Assortment<HallThing>;
  private readonly rng = new Rng(11);
  private readonly standing: Standing[] = [];
  private readonly doors: Door[] = [];
  private readonly torches: Torch[] = [];
  /** The floors of rooms that are one shape. */
  private readonly grounds: (Vec2 & { shape: Group; r: number })[] = [];
  private readonly breakable: { fitting: Fitting; copies: FreeCopies; slot: number; isGone: boolean }[] = [];
  private lid: { copies: FreeCopies; slot: number; open: number } | null = null;
  /** Rooms and stairs that are there. */
  private readonly shown = new Set<Room | Passage>();
  /** Stones in a cracked wall. */
  private crack: { copies: FreeCopies; slot: number; way: number; light: Point; dark: () => void } | null =
    null;
  /** Takes away the light on the way on. */
  private beacon: { at: string; dark: () => void } | null = null;

  constructor(stage: Stage, trip: DungeonRun) {
    this.stage = stage;
    this.trip = trip;
    this.hall = DUNGEONS[trip.id].hall;
    stage.sparks.covering = false;
    stage.blend(`below-${this.hall}`, `below-${this.hall}`, 0);
    const parts = hallParts(stage.models, this.hall);
    const isFloor = (id: HallThing) =>
      HIGH_UP.has(id) || id === 'step' || id.startsWith('tiles') || id.startsWith('earth');
    const some = (floor: boolean) => new Map([...parts].filter(([id]) => isFloor(id) === floor));
    this.things = stage.assortment(some(false), { cast: true });
    // Floors, and what is so high up that its shadow only costs time.
    this.floors = stage.assortment(some(true), { cast: false });
    this.build(0);
    this.reveal();

    const { chips, sparks } = stage;
    stage.on('crateBroken', ({ at, id }) => {
      const wood = id === 'barrel' ? palette.barrelWood : palette.crateWood;
      chips.burst({ ...at, y: 0.5 }, wood, 16, { speed: 4.5, up: 5, size: 0.14 });
      stage.dust({ ...at, y: 0.3 }, 7, 0.28);
      stage.shake(0.06);
    });
    stage.on('roomEntered', ({ isThrone }) => stage.shake(isThrone ? 0.3 : 0.16));
    stage.on('foeStrikes', ({ foe }) => {
      if (!foe.captain || this.hall !== 'cellar') return;
      // Every blow shakes something loose from the roof.
      const { x, z } = trip.hero.position;
      for (let i = 0; i < 4; i++) {
        const at = { x: x + random(-7, 7), y: random(6, 9), z: z + random(-7, 7) };
        chips.burst(at, palette.halls[this.hall].stone, 4, { speed: 0.6, up: 0, size: 0.13 });
      }
    });
    stage.on('hoardOpened', ({ at, isFirst }) => {
      stage.shake(0.15);
      const colors = [palette.gold, palette.goldLight, palette.gem];
      const burst = (n: number) => sparks.burst({ ...at, y: 0.9 }, colors, n, { speed: 4, up: 9, life: 1.3 });
      burst(isFirst ? 46 : 26);
      if (isFirst) stage.after(0.35, () => burst(36));
      stage.halo({ ...at, y: 1 }, palette.goldLight, 6, true);
    });
  }

  // ---------- Laying the halls out ----------

  /** Every room behind a door that can be opened now, with the stairs to it. */
  private reveal(): void {
    const { trip } = this;
    trip.plan.passages.forEach((passage, n) => {
      if (this.shown.has(passage)) return;
      if (!trip.isOpen(n) && trip.room !== passage.to) return;
      this.shown.add(passage);
      this.stairs(passage);
      if (!this.shown.has(trip.plan.rooms[passage.to]!)) this.build(passage.to);
      // Somebody broke through this wall, so what is behind it has to be closed at its sides too.
      if (this.crack?.way === n) this.breakCrack();
    });
  }
  private build(n: number): void {
    const { plan } = this.trip;
    const room = plan.rooms[n]!;
    this.shown.add(room);
    this.floor(room);
    const openings = plan.passages.flatMap((one, way) => [
      ...(one.from === n ? [{ ...one.out, way, passage: one }] : []),
      ...(one.to === n ? [{ ...one.in, way, passage: null }] : []),
    ]);
    const spots = this.spotsAround(room);
    for (const spot of spots) {
      const door = openings.find((o) => distance(o, spot) < 1);
      const isStairs = n === 0 && spot.side === 'down' && spot.off === 0;
      if (door || isStairs) {
        const wall = this.put('door', spot.x, spot.z, spot.turn, 0, 0);
        if (isStairs) this.stairsUp(spot);
        else if (door?.passage?.isCracked) {
          // Thorns in front of a door belong to `LightsView`.
          if (door.passage.litBy === undefined && !door.passage.isDrowned && !door.passage.isSealed)
            this.pileUp(spot, door.way);
        } else if (door) this.hangDoor(spot, spot.turn, wall, door.way);
        if (door?.passage?.isChoice) this.hangSign(wall, plan.rooms[door.passage.to]!);
      } else this.dress(room, spot);
      this.raise(room, spot);
    }
    if (room.round) this.cornersOf(room, spots.length);
    else
      for (const [x, z] of [
        [room.x0, room.z0],
        [room.x1, room.z0],
        [room.x0, room.z1],
        [room.x1, room.z1],
      ] as const)
        for (const y of this.storeys(room)) {
          const post = this.put('post', x, z, 0, 0, 0, y);
          post.faces = Math.atan2((room.x0 + room.x1) / 2 - x, (room.z0 + room.z1) / 2 - z);
        }
    for (const fitting of room.fittings) this.furnish(fitting, n);
    if (room.kind !== 'entry') this.strew(room, spots);
    if (room.kind === 'throne') this.hoard();
    if (this.hall === 'chapel') this.flood(room);
    if (this.hall === 'amber') this.furnishVault(room);
    if (room.kind === 'hidden') this.treasure(room);
  }

  /** The places of all walls of a room. */
  private spotsAround(room: Room): Spot[] {
    const spots: Spot[] = [];
    const { round } = room;
    if (round) {
      const count = Math.round(Math.PI / Math.atan(CELL / 2 / round.r));
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        const quarter = Math.round((i / count) * 4) % 4;
        const side = (['down', 'right', 'up', 'left'] as const)[quarter]!;
        const off = i - Math.round((i / count) * 4) * (count / 4);
        const at = { x: round.x + Math.sin(angle) * round.r, z: round.z + Math.cos(angle) * round.r };
        spots.push({ ...at, turn: angle + Math.PI, side, off });
      }
      return spots;
    }
    for (const side of ['up', 'down', 'left', 'right'] as const) {
      const out = SIDES[side];
      const flat = out.x === 0;
      const [from, to] = flat ? [room.x0, room.x1] : [room.z0, room.z1];
      const line = { up: room.z0, down: room.z1, left: room.x0, right: room.x1 }[side];
      const count = Math.round((to - from) / CELL);
      for (let i = 0; i < count; i++) {
        const along = from + (i + 0.5) * CELL;
        const at = flat ? { x: along, z: line } : { x: line, z: along };
        spots.push({ ...at, turn: Math.atan2(-out.x, -out.z), side, off: i - Math.floor((count - 1) / 2) });
      }
    }
    return spots;
  }
  private cornersOf({ round }: Room, count: number): void {
    const { x, z, r } = round!;
    const far = r / Math.cos(Math.PI / count) + 0.12;
    for (let i = 0; i < count; i++) {
      const angle = ((i + 0.5) / count) * Math.PI * 2;
      const post = this.put('post', x + Math.sin(angle) * far, z + Math.cos(angle) * far, angle, 0, 0);
      post.faces = angle + Math.PI;
    }
  }
  /** How high the foot of every row of walls is. Deeper down the halls get higher. */
  private storeys({ theme, kind }: Room): readonly number[] {
    if (this.hall === 'chapel') {
      const count = theme === 'belfry' ? 5 : kind === 'entry' || kind === 'hidden' ? 3 : 4;
      return Array.from({ length: count }, (_, i) => i * STOREY);
    }
    if (this.hall === 'amber') {
      const count = theme === 'scarab' ? 5 : theme === 'shaft' ? 4 : theme && theme !== 'camp' ? 3 : 2;
      return Array.from({ length: count }, (_, i) => i * STOREY);
    }
    if (theme === 'heart') return [0, STOREY, STOREY * 2, STOREY * 3];
    if (theme === 'vault' || theme === 'hollow' || theme === 'grove') return [0, STOREY, STOREY * 2];
    return theme || (kind === 'entry' && isMade(this.hall)) ? [0, STOREY] : [0];
  }

  /** The wall at the height of the eyes, which tells what kind of room this is. */
  private dress(room: Room, { x, z, turn, side, off }: Spot): void {
    const at = { x, z };
    const even = off % 2 === 0;
    const { theme, kind } = room;
    if (this.hall === 'roots') return this.grow(room, { x, z, turn, side, off });
    if (this.hall === 'amber') return this.collect(room, { x, z, turn, side, off });
    if (this.hall === 'chapel' && theme !== 'guard' && theme !== 'range')
      return this.carve(room, { x, z, turn, side, off });
    switch (theme) {
      case 'racks':
        return this.wall(even ? 'rack' : 'wall', at, turn, even ? {} : { lantern: true });
      case 'guard':
        // Shields and swords wherever one looks.
        if (off % 3 === 0) return this.wall('wall', at, turn, { torch: true });
        return this.wall('wall', at, turn, {
          hangs: even ? [['shield', 0.58, 2.1]] : [['arms', 0.62, 2.1, 1.15]],
        });
      case 'range':
        // None beside the door, or the arrows in them go through who comes in.
        if (side === 'up' || (side !== 'down' && even && z < room.z1 - CELL * 1.5))
          return this.wall('wall', at, turn, { hangs: [['target', 0.3, 0, 1.05]], lantern: side === 'up' });
        return this.wall(even ? 'wall' : 'arch', at, turn, { torch: even });
      case 'lane':
        return off % 3 === 1
          ? this.wall('wall', at, turn, { torch: true })
          : this.wall(off % 3 === 0 ? 'rack' : this.pickWall(), at, turn);
      case 'channel':
        return this.wall(even ? 'arch' : 'wall', at, turn, { torch: !even && off % 4 === 1 });
      case 'vault':
        if (side === this.headOf(room) && Math.abs(off) < 2) return this.wall('wall', at, turn);
        return this.wall(even ? 'wall' : 'niche', at, turn, {
          torch: even && off % 4 === 0,
          lantern: side === this.headOf(room) && Math.abs(off) === 2,
          hangs: even && off % 4 ? [['banner', 0.06, 0.1, 1.02]] : [],
        });
      default: {
        const isHead = kind === 'throne' && side === this.headOf(room);
        const torch = kind === 'entry' ? off === 0 : kind === 'throne' ? even === isHead : off % 3 === 0;
        const isWide = isHead && off === 0;
        const isBanner = isWide || (kind === 'throne' && !torch);
        this.wall(this.pickWall(), at, turn, {
          torch: torch && !isWide,
          hangs: isBanner ? [[isWide ? 'bannerWide' : 'banner', isWide ? 0.04 : 0.06, 0.1, 1.02]] : [],
        });
      }
    }
  }
  /** A wall of roots. What grows on it tells what kind of cave it is. */
  private grow(room: Room, { x, z, turn, side, off }: Spot): void {
    const at = { x, z };
    const even = off % 2 === 0;
    const plain = this.rng.chance(0.5) ? 'wall' : 'window';
    switch (room.theme) {
      case 'library':
        return this.wall(off % 3 === 2 ? 'wall' : 'shelf', at, turn, { lantern: off % 3 === 2 });
      case 'guard':
        if (off % 3 === 0) return this.wall(plain, at, turn, { lantern: true });
        return this.wall('wall', at, turn, {
          hangs: even ? [['shield', 0.75, 2.1]] : [['arms', 0.8, 2.1, 1.15]],
        });
      case 'grove':
        // Only the buds give light here.
        return this.wall(even ? plain : 'arch', at, turn);
      case 'heart':
        if (side === this.headOf(room) && Math.abs(off) < 3) return this.wall('wall', at, turn);
        return this.wall(even ? 'niche' : plain, at, turn, { lantern: off % 4 === 2 });
      default:
        return this.wall(even ? (off % 4 ? 'arch' : 'niche') : plain, at, turn, { lantern: off % 3 === 1 });
    }
  }
  /** Walls of carved stone. */
  private carve(room: Room, { x, z, turn, side, off }: Spot): void {
    const at = { x, z };
    const even = off % 2 === 0;
    switch (room.theme) {
      case 'choir':
        return this.wall(even ? 'niche' : 'arch', at, turn, { torch: !even && off % 4 === 1 });
      case 'nave':
        return this.wall('arch', at, turn, {
          hangs: even ? [] : [['banner', 0.3, 0.1, 1.02]],
          torch: even && off % 4 === 0,
        });
      case 'belfry':
        if (side === this.headOf(room)) return this.wall(even ? 'niche' : 'arch', at, turn);
        return this.wall(even ? 'niche' : 'wall', at, turn, { lantern: !even });
      default:
        return this.wall(even ? 'niche' : 'arch', at, turn, {
          lantern: Math.abs(off) % 4 === 1 && side !== 'up',
        });
    }
  }
  /** Whether this part of the wall is where the beetle hangs. */
  private isBeetle(room: Room, { side, off }: Spot): boolean {
    return room.theme === 'scarab' && side === 'up' && Math.abs(off) <= 1;
  }
  /** Shelves, mirrors and honeycombs. */
  private collect(room: Room, spot: Spot): void {
    const { x, z, turn, side, off } = spot;
    const at = { x, z };
    const even = off % 2 === 0;
    switch (room.theme) {
      case 'guard':
        if (off % 3 === 0) return this.wall('wall', at, turn, { lantern: true });
        return this.wall('wall', at, turn, {
          hangs: even ? [['shield', 0.42, 2.05, 1.05]] : [['arms', 0.45, 2.1, 1.15]],
        });
      case 'library':
        return this.wall(off % 3 === 2 ? 'window' : 'shelf', at, turn, { lantern: off % 3 === 2 });
      case 'gallery':
        return this.wall(even ? 'arch' : off % 4 === 1 ? 'vitrine' : 'niche', at, turn);
      case 'solar':
        return this.wall(even ? 'niche' : 'window', at, turn);
      case 'shaft':
        return this.wall(even ? 'vitrine' : 'window', at, turn, { lantern: !even && off % 4 === 1 });
      case 'hoard':
        if (side !== 'down' && !even && off % 4 === 1)
          return this.wall('wall', at, turn, { hangs: [['target', 0.3, 0, 1.05]] });
        return this.wall(even ? 'arch' : 'wall', at, turn, { lantern: !even });
      case 'camp':
        return this.wall('wall', at, turn, { lantern: side !== 'up' && off === 1 });
      case 'scarab':
        if (this.isBeetle(room, spot)) return;
        return this.wall(even ? 'vitrine' : 'window', at, turn, { lantern: !even && off % 4 === 1 });
      default:
        return this.wall(even ? 'niche' : 'window', at, turn, { lantern: !even && off % 4 === 1 });
    }
  }
  /** More drawers than anybody ever opened, and a dome above them. */
  private stack(room: Room, spot: Spot): void {
    if (this.isBeetle(room, spot)) return;
    const { x, z, turn, off } = spot;
    const levels = this.storeys(room).slice(1);
    for (const [i, y] of levels.entries()) {
      if (room.theme === 'camp') {
        if (off % 2 === 0 && off) this.put('rafter', x, z, turn, 0, 0, y - 0.6);
        continue;
      }
      const isShelves = room.theme === 'library' || room.theme === 'gallery' || room.theme === 'hoard';
      const thing = i === levels.length - 1 ? 'lofty' : isShelves && off % 2 === 0 ? 'drawers' : 'aloft';
      this.put(thing, x, z, turn, 0, 0, y);
    }
  }
  /** What stands in the rooms of the vaults, and the hole that the sun shines through. */
  private furnishVault(room: Room): void {
    const { things, rng, stage } = this;
    const { x0, x1, z0, z1, theme, suns = [], kind } = room;
    const middle = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
    for (const sun of suns) {
      if (theme === 'shaft') continue;
      const way = sun.to.x > sun.x ? 1 : -1;
      const at = { x: way > 0 ? x0 : x1, z: sun.z };
      const hole = this.put('sunHole', at.x, at.z, (way * Math.PI) / 2, 0, 0);
      hole.light = { x: at.x + way * 0.5, y: 1.36, z: at.z, size: 4.5 };
    }
    for (const pit of this.pitsOf(room)) this.railAround(pit, room);
    const heaps = (list: readonly (readonly [x: number, z: number, size: number])[], y = 0) => {
      for (const [x, z, size] of list) {
        how.makeRotationY(rng.range(0, 6)).multiply(turned.makeScale(size, size, size));
        const copies = things.of('heap');
        copies.pose(copies.add(x, 0, z), x, y, z, how);
      }
    };
    if (theme === 'gallery')
      for (const { x0: a, x1: b, z0: c, z1: d } of this.pitsOf(room))
        for (let x = a + 1.6; x < b - 1; x += 2.9) heaps([[x, (c + d) / 2, rng.range(0.7, 0.95)]], -PITS.low);
    if (theme === 'hoard')
      heaps([
        [x0 + 0.5, z0 + 0.6, 1.25],
        [x1 - 0.5, z0 + 0.6, 1.3],
        [x0 + 0.1, middle.z - 1, 0.95],
        [x1 - 0.1, middle.z - 1, 0.95],
        [middle.x - 7.5, z0 + 0.1, 0.9],
        [middle.x + 7.5, z0 + 0.1, 0.9],
      ]);
    if (theme === 'camp') return this.pitchCamp(middle);
    if (theme === 'prism' || theme === 'shaft' || kind === 'entry')
      for (const side of [-1, 1]) {
        const at = { x: middle.x + side * (theme === 'shaft' ? 3.2 : 2.7), z: z0 + 1 };
        this.put('statue', at.x, at.z, 0, 0.01, 1);
      }
    if (theme !== 'scarab') return;
    const wall = beetleWall(room);
    this.put('amberFrame', wall.x, wall.z, 0, 0, 1);
    this.put('giantBeetle', wall.x, wall.z - 2, 0, 0, 1);
    for (const side of [-1, 1]) heaps([[wall.x + side * 4.6, wall.z + 1.9, 0.85]]);
    stage.halo({ x: wall.x, y: 13.3, z: wall.z + 0.5 }, palette.amberVaults.honey[0], 8, true);
  }
  /** Where the floor of a room is open. Amber fills some of it. */
  private pitsOf({ theme, hedges = [], seams = [], x0, x1, z0, z1 }: Room): readonly Rect[] {
    if (theme === 'shaft') {
      const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
      return [{ x0: x - WELL, x1: x + WELL, z0: z - WELL, z1: z + WELL }];
    }
    return hedges.flatMap((hedge) => {
      const over = seams.find((seam) => seam.z0 < hedge.z1 && seam.z1 > hedge.z0);
      if (!over) return [hedge];
      return [
        { ...hedge, x1: over.x0 },
        { ...hedge, x0: over.x1 },
      ].filter((pit) => pit.x1 - pit.x0 > 0.5);
    });
  }
  private railAround({ x0, x1, z0, z1 }: Rect, room: Room): void {
    const line = (ax: number, az: number, bx: number, bz: number) => {
      const long = Math.hypot(bx - ax, bz - az);
      const count = Math.max(1, Math.round(long / 2));
      const turn = ax === bx ? Math.PI / 2 : 0;
      const copies = this.things.of('rail');
      for (let i = 0; i < count; i++) {
        const k = (i + 0.5) / count;
        const [x, z] = [ax + (bx - ax) * k, az + (bz - az) * k];
        how.makeRotationY(turn).multiply(turned.makeScale(long / count / 2, 1, 1));
        copies.pose(copies.add(x, 0, z), x, 0, z, how);
      }
    };
    const out = 0.22;
    line(x0, z0 - out, x1, z0 - out);
    line(x0, z1 + out, x1, z1 + out);
    if (x0 > room.x0 + 0.1) line(x0 - out, z0, x0 - out, z1);
    if (x1 < room.x1 - 0.1) line(x1 + out, z0, x1 + out, z1);
  }
  /** What somebody left around the fire. */
  private pitchCamp({ x, z }: Vec2): void {
    const { things } = this;
    for (const [thing, dx, dz, turn] of [
      ['bedroll', -3.4, -2.6, 0.9],
      ['bedroll', 3.6, -2.9, -0.8],
      ['flask', 1.5, -1.5, 0.4],
      ['seat', -2.5, 1.2, 0.5],
      ['seat', 2.6, 1, 2.4],
      ['heap', -7.6, -5.6, 1],
      ['gold', 7.9, -5.8, 2],
    ] as const)
      things.of(thing).add(x + dx, 0, z + dz, turn, thing === 'heap' ? 0.55 : 1);
  }
  /** Tall windows between rows of arches, and the ribs that once held a roof. */
  private vault(room: Room, { x, z, turn, side, off }: Spot): void {
    const levels = this.storeys(room).slice(1);
    const song = side === 'up' && room.song ? songCells(room.song.length) : null;
    const isTall = song ? song.includes(off) : room.kind !== 'entry' && off % 2 === 0;
    for (const [i, y] of levels.entries()) {
      if (isTall && i === 1) continue;
      const isTop = i === levels.length - 1;
      const thing = isTop ? 'lofty' : isTall && !i ? (song ? 'songFrame' : 'lancet') : 'aloft';
      this.put(thing, x, z, turn, 0, 0, y);
    }
  }
  /** Rows of benches, half under water, and what fell through the roof. */
  private flood(room: Room): void {
    const { things, rng } = this;
    const { x0, x1, z0, z1, theme } = room;
    const isLast = theme === 'belfry';
    if (!isLast && theme !== 'nave') return;
    for (const side of [-1, 1])
      for (let z = z0 + (isLast ? 9 : 4); z < z1 - 2; z += 3.1) {
        if (rng.chance(0.16)) continue;
        const x = (side < 0 ? x0 : x1) - side * rng.range(2.4, 2.9);
        // Some of them lost a leg, or float a little to the side.
        how
          .makeRotationY(rng.range(-0.16, 0.16))
          .multiply(turned.makeRotationZ(rng.range(-0.13, 0.13)))
          .multiply(turned.makeScale(1, 1, 1));
        const copies = things.of('pew');
        copies.pose(copies.add(x, 0, z), x, rng.range(-0.62, -0.4), z, how);
      }
    if (!isLast) return;
    const at = { x: (x0 + x1) / 2, z: z0 + 2.7 };
    things.of('giant').add(at.x, -0.9, at.z);
    for (const [dx, dz, y, lean, turn] of [
      [-8.5, 0.4, 0.5, 0.42, 0.7],
      [8.8, -0.3, 0.3, -0.5, -0.4],
      [11.4, 4.6, -0.2, 0.3, 1.9],
    ] as const) {
      how.makeRotationY(turn).multiply(turned.makeRotationX(lean));
      const copies = things.of('roofBeam');
      copies.pose(copies.add(at.x + dx, 0, at.z + dz), at.x + dx, y, at.z + dz, how);
    }
  }
  /** Its trunks go on into the dark, and lean over the room. */
  private growUp(room: Room, { x, z, turn, side, off }: Spot): void {
    const isHead = room.theme === 'heart' && side === this.headOf(room);
    const levels = this.storeys(room).slice(1);
    for (const [i, y] of levels.entries()) {
      if (isHead && Math.abs(off) < 2) continue;
      this.put(i === levels.length - 1 ? 'lofty' : 'aloft', x, z, turn, 0, 0, y);
    }
    if (!isHead || off) return;
    // The tree that all of these roots belong to. Its heart beats, which `LightsView` shows.
    this.put('tree', x, z, turn, 0, 0);
    for (const lean of [-0.62, -0.2, 0.25, 0.66])
      this.put(
        'bough',
        x + Math.cos(turn) * lean * 5,
        z - Math.sin(turn) * lean * 5,
        turn + lean,
        0,
        0,
        11.5,
      );
  }
  /** The side of a hall where the chest stands. */
  private headOf({ x0, x1, z0, z1 }: Room): Side {
    const { x, z } = this.trip.chest;
    const [dx, dz] = [x - (x0 + x1) / 2, z - (z0 + z1) / 2];
    return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'right' : 'left') : dz > 0 ? 'down' : 'up';
  }
  /** The walls above that, up into the dark. */
  private raise(room: Room, { x, z, turn, side, off }: Spot): void {
    if (this.hall === 'roots') return this.growUp(room, { x, z, turn, side, off });
    if (this.hall === 'chapel') return this.vault(room, { x, z, turn, side, off });
    if (this.hall === 'amber') return this.stack(room, { x, z, turn, side, off });
    const even = off % 2 === 0;
    for (const y of this.storeys(room).slice(1)) {
      const isTop = y > STOREY;
      const isHead = side === this.headOf(room) && off === 0;
      if (isTop && off % 3 === 0 && !isHead) this.put('rib', x, z, turn, 0, 0, y + STOREY - 0.6);
      if (room.theme === 'vault' && side === this.headOf(room) && Math.abs(off) <= 1) {
        // Wood from one side to the other, above the chest.
        if (off === 0 && !isTop) {
          const face = this.put('colossus', x, z, turn, 0, 0, y - 0.2);
          // Somebody made a fire behind its eyes.
          const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
          face.light = { x: x + sin * 1.6, y: y + 5.6, z: z + cos * 1.6, size: 7 };
        }
        this.put('wall', x, z, turn, 0, 0, y);
        continue;
      }
      const thing: HallThing =
        room.theme === 'vault'
          ? isTop
            ? even
              ? 'window'
              : 'wall'
            : 'great'
          : room.theme === 'racks' || room.theme === 'lane'
            ? 'great'
            : even
              ? 'window'
              : 'wall';
      this.put(thing, x, z, turn, 0, 0, y);
    }
  }
  /** What is behind a door, above it. So nobody has to guess which weapon to take. */
  private hangSign(wall: Standing, { theme }: Room): void {
    const signs: Partial<Record<Theme, HallThing>> = {
      ...{ guard: 'signGuard', range: 'signRange', library: 'signBook' },
    };
    const sign = theme && signs[theme];
    if (!sign) return;
    // Below the windows, which have signs of their own.
    if (this.hall === 'chapel') return void this.hang(wall, sign, 0.86, 3, 0.72);
    if (this.hall === 'amber') return void this.hang(wall, sign, 0.95, 3.2, 0.78);
    this.hang(wall, sign, this.hall === 'roots' ? 1.05 : 0.85, 3.55, 1.05);
  }

  private floor(room: Room): void {
    const { round, theme } = room;
    if (this.hall === 'roots') return this.grass(room);
    if (this.hall === 'chapel' && !round) return this.tile(room);
    if (this.hall === 'amber') return this.comb(room);
    if (!round) return this.hall === 'cellar' ? this.lay(room) : this.pave(room);
    const shape = made(
      paving({
        r: round.r,
        ...(theme === 'channel' && { gap: [BANKS.near, BANKS.far] as const }),
        star: theme === 'vault' ? 4.4 : theme === 'choir' ? 3.4 : theme ? 0 : 2.2,
        ...(this.hall === 'chapel' && { hall: 'chapel' as const }),
      }),
      false,
    );
    // The channel lies across the way ahead.
    shape.rotation.y = theme === 'channel' ? Math.PI / 2 : 0;
    this.grounds.push({ x: round.x, z: round.z, r: round.r, shape });
    shape.position.set(round.x, 0, round.z);
    shape.traverse((part) => (part.receiveShadow = true));
    this.stage.stand(shape);
  }
  /** Earth and moss, with old stones from door to door. */
  private grass(room: Room): void {
    const { x0, x1, z0, z1, round, theme } = room;
    const at = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
    const doors = this.trip.plan.passages
      .flatMap((one) => [
        ...(one.from === this.trip.plan.rooms.indexOf(room) ? [one.out] : []),
        ...(one.to === this.trip.plan.rooms.indexOf(room) ? [one.in] : []),
      ])
      .map((door) => ({ x: door.x - at.x, z: door.z - at.z }));
    const path: [number, number][] = [];
    for (const door of doors)
      for (let d = 1; d < Math.hypot(door.x, door.z); d += 1.7) {
        const k = 1 - d / Math.hypot(door.x, door.z);
        path.push([door.x * k + Math.sin(d) * 0.5, door.z * k]);
      }
    const shape = made(
      soil({
        ...{ wide: x1 - x0, deep: z1 - z0, seed: Math.round(z1 * -3) + 1 },
        ...(round && { r: round.r + 0.2 }),
        ...(theme === 'hollow' && { gap: [EDGES.far, EDGES.near] as const }),
        path: theme === 'hollow' ? path.filter(([, z]) => z < EDGES.far - 1 || z > EDGES.near + 1) : path,
      }),
      false,
    );
    this.grounds.push({ ...at, r: Math.hypot(x1 - x0, z1 - z0) / 2, shape });
    shape.position.set(at.x, 0, at.z);
    shape.traverse((part) => (part.receiveShadow = true));
    this.stage.stand(shape);
  }
  /** Tiles of a honeycomb, open where there is a pit. */
  private comb(room: Room): void {
    const { x0, x1, z0, z1, round, theme } = room;
    const at = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
    const shape = made(
      honeyFloor({
        ...{ wide: x1 - x0, deep: z1 - z0, seed: Math.round(z1 * -3) + 1 },
        ...(round && { r: round.r }),
        pits: this.pitsOf(room).map((pit) => ({
          ...{ x0: pit.x0 - at.x, x1: pit.x1 - at.x, z0: pit.z0 - at.z, z1: pit.z1 - at.z },
        })),
        down: theme === 'shaft' ? PITS.shaft : PITS.low,
        sun: theme === 'scarab' ? 5.4 : theme === 'solar' ? 4.2 : 0,
      }),
      false,
    );
    this.grounds.push({ ...at, r: Math.hypot(x1 - x0, z1 - z0) / 2, shape });
    shape.position.set(at.x, 0, at.z);
    shape.traverse((part) => (part.receiveShadow = true));
    this.stage.stand(shape);
  }
  /** Large stones, with basins where there is water. */
  private tile({ x0, x1, z0, z1, theme, kind, water }: Room): void {
    const at = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
    const shape = made(
      tiling({
        ...{ wide: x1 - x0, deep: z1 - z0, seed: Math.round(z1 * -3) + 1 },
        pools: (water?.areas ?? []).map((one) => ({
          ...{ x0: one.x0 - at.x, x1: one.x1 - at.x, z0: one.z0 - at.z, z1: one.z1 - at.z },
        })),
        runner: kind === 'entry' || theme === 'chime' || theme === 'nave',
      }),
      false,
    );
    this.grounds.push({ ...at, r: Math.hypot(x1 - x0, z1 - z0) / 2, shape });
    shape.position.set(at.x, 0, at.z);
    shape.traverse((part) => (part.receiveShadow = true));
    this.stage.stand(shape);
  }
  /** One floor for the whole room, with something in it that fits who lives there. */
  private lay({ x0, x1, z0, z1, theme }: Room): void {
    const looks: Partial<Record<Theme, FloorLook>> = { guard: 'square', range: 'lanes', lane: 'rails' };
    const look = (theme && looks[theme]) ?? 'plain';
    const shape = made(slabs(x1 - x0, z1 - z0, look), false);
    const at = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
    this.grounds.push({ ...at, r: Math.hypot(x1 - x0, z1 - z0) / 2, shape });
    shape.position.set(at.x, 0, at.z);
    shape.traverse((part) => (part.receiveShadow = true));
    this.stage.stand(shape);
  }
  private pave({ x0, z0, x1, z1 }: Rect): void {
    const { rng, floors, hall } = this;
    for (let x = x0 + CELL / 2; x < x1; x += CELL)
      for (let z = z0 + CELL / 2; z < z1; z += CELL) {
        const id = rng.chance(EARTH[hall])
          ? rng.chance(0.3)
            ? 'earthRocky'
            : 'earth'
          : rng.chance(0.1)
            ? 'tilesBroken'
            : 'tiles';
        // What sticks out would trip everybody. Any deeper, and the side of the next square shows as a dark line.
        const sunk = id === 'tiles' || id === 'earth' ? -0.03 : -0.045;
        // A little larger than their square, so that no dark shows between them.
        floors.of(id).add(x, sunk, z, (rng.int(0, 3) * Math.PI) / 2, 1.012);
      }
  }
  /** From one door to the next. Most of them go down. */
  private stairs(passage: Passage): void {
    const { hall, side, out, in: into, from, to } = passage;
    const { rooms } = this.trip.plan;
    const isSteep = (rooms[from]!.floor ?? 0) !== (rooms[to]!.floor ?? 0);
    const way = SIDES[side];
    const long = Math.abs(into.x - out.x + into.z - out.z);
    const turn = Math.atan2(way.x, way.z);
    if (isSteep)
      for (let d = STAIRS.step / 2; d < long; d += STAIRS.step)
        this.floors.of('step').add(out.x + way.x * d, 0.03, out.z + way.z * d, turn);
    else this.pave(hall);
    for (let d = CELL / 2; d < long; d += CELL)
      for (const hand of [-1, 1]) {
        const at = {
          x: out.x + way.x * d + way.z * hand * (CELL / 2),
          z: out.z + way.z * d - way.x * hand * (CELL / 2),
        };
        const wall = this.put('wall', at.x, at.z, turn - (hand * Math.PI) / 2, 0, 0);
        if (isSteep) Object.assign(wall, { y: -STAIRS.deeper, tall: STAIRS.tall });
        this.pose(wall);
      }
  }
  /** Loose stones in a door that nobody knows about. */
  private pileUp({ x, z, turn }: Spot, way: number): void {
    const copies = this.things.of('crack');
    const light = { x: x + Math.sin(turn) * 0.5, y: 1.3, z: z + Math.cos(turn) * 0.5 };
    const dark = this.stage.halo(light, palette.wayOn, 2.6, true);
    this.crack = { copies, slot: copies.add(x, 0, z, turn), way, light, dark };
  }
  private breakCrack(): void {
    const { crack, stage, trip } = this;
    if (!crack) return;
    crack.copies.hide(crack.slot);
    crack.dark();
    this.crack = null;
    const { out } = trip.plan.passages[crack.way]!;
    stage.shake(0.45);
    for (const y of [0.5, 1.3, 2.1])
      stage.chips.burst({ ...out, y }, palette.halls[this.hall].stone, 12, { speed: 6, up: 4, size: 0.26 });
    stage.dust({ ...out, y: 0.6 }, 26, 0.5);
  }
  private pickWall(): HallThing {
    const { rng } = this;
    const k = rng.next();
    return k < 0.56 ? 'wall' : k < 0.72 ? 'arch' : k < 0.86 ? 'niche' : 'window';
  }
  private put(thing: HallThing, x: number, z: number, turn: number, r: number, up = STUB, y = 0): Standing {
    const copies = (HIGH_UP.has(thing) ? this.floors : this.things).of(thing);
    const s: Standing = {
      ...{
        x,
        z,
        turn,
        r,
        thing,
        copies,
        slot: copies.add(x, 0, z, turn),
        up,
        y,
        tall: 1,
        faces: r ? null : turn,
        curb: null,
        isDark: false,
        hangs: [],
        dark: null,
        light: null,
      },
    };
    if (thing === 'rack') {
      const wall = this.things.of('wall');
      s.curb = { copies: wall, slot: wall.add(x, 0, z, turn) };
    }
    this.standing.push(s);
    this.pose(s);
    return s;
  }
  private hang(wall: Standing, id: HallThing, out: number, y: number, size = 1): Hanging['at'] {
    const { x, z, turn } = wall;
    const copies = this.things.of(id);
    const spot = [x + Math.sin(turn) * out, y, z + Math.cos(turn) * out] as const;
    wall.hangs.push({ copies, slot: copies.add(...spot, turn, size), at: spot, turn, size });
    return spot;
  }
  private wall(
    thing: HallThing,
    at: Vec2,
    turn: number,
    { torch = false, lantern = false, hangs = [] }: Trim = {},
  ): void {
    // Something hangs there, so it needs a whole wall.
    const wall = this.put(torch || hangs.length ? 'wall' : thing, at.x, at.z, turn, 0, 0);
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    for (const [id, out, y, size] of hangs) this.hang(wall, id, out, y, size);
    if (torch) {
      const [x, y, z] = this.hang(wall, 'torch', TORCH.out - 0.04, TORCH.high, TORCH.size);
      const copies = this.things.of('flame');
      const fire = { x: x + sin * 0.34, y: y + 0.35, z: z + cos * 0.34 };
      this.torches.push({ ...fire, copies, slot: copies.add(fire.x, fire.y, fire.z), turn, wall });
      wall.light = { ...fire, y: fire.y + 0.25, size: 5.2 };
    }
    if (lantern) {
      const [x, y, z] = this.hang(wall, 'lantern', LANTERN.out, LANTERN.high, 1.25);
      wall.light = { x, y: y + 0.4, z, size: this.hall === 'chapel' ? 4.2 : 6.5 };
    } else if (torch || hangs.length) return;
    else if (this.hall === 'iron' && thing === 'wall' && this.rng.chance(0.45))
      this.hang(wall, 'arms', 0.62, 2.1, 1);
    else if (thing === 'niche') wall.light = { x: at.x + sin * 0.5, y: 1.5, z: at.z + cos * 0.5, size: 2 };
  }
  private hangDoor({ x, z }: Vec2, turn: number, wall: Standing, way: number): void {
    const copies = this.things.of('bars');
    this.doors.push({
      ...{ x, z, turn, way },
      copies,
      slot: copies.add(x, 0, z, turn),
      shut: 0,
      isShut: false,
      wall,
    });
  }
  /** The way up, with daylight at its end. */
  private stairsUp({ x, z }: Vec2): void {
    this.put('stairs', x, z + 4.3, Math.PI, 0, 0);
    this.stage.halo({ x, y: 3.6, z: z + 2.4 }, palette.daylightBelow, 7, true);
  }
  private furnish(fitting: Fitting, n: number): void {
    const { id, x, z, turn } = fitting;
    if (id === 'pillar') {
      const pillar = this.put('post', x, z, 0, CROWN, n ? 0 : 1);
      const { rooms } = this.trip.plan;
      // Trees of the grove and of the last hall go up as far as their walls.
      if (this.hall !== 'cellar' && isMade(this.hall) && this.storeys(rooms[n]!).length > 2)
        for (const y of this.storeys(rooms[n]!).slice(1))
          this.put(this.hall === 'amber' ? 'postHigh' : 'post', x, z, 0, CROWN, 0, y);
      if (this.hall === 'chapel') pillar.light = { x, y: 0.5, z, size: 1.4 };
    } else if (id === 'fire') {
      const fire = this.put('campfire', x, z, 0, 0.3, 1);
      const flames = this.things.of('flame');
      for (const [dx, dz, size] of [
        [0, 0, 2.1],
        [0.24, 0.12, 1.5],
        [-0.22, 0.14, 1.6],
        [0.02, -0.24, 1.4],
      ] as const)
        this.torches.push({
          ...{ x: x + dx, y: 0.16, z: z + dz, size, turn: dx * 9, wall: fire, copies: flames },
          slot: flames.add(x + dx, 0, z + dz),
        });
      fire.light = { x, y: 0.7, z, size: 4.5 };
    } else if (isBreakable(fitting)) {
      const copies = this.things.of(id);
      const slot = copies.add(x, 0, z, turn, id === 'barrel' ? 1.08 : 0.95);
      this.breakable.push({ fitting, copies, slot, isGone: false });
    }
  }
  /** Bones, and what grows along the walls. Nobody walks there, so nothing is in the way. */
  private strew(room: Room, edge: readonly Spot[]): void {
    const { fittings, kind, casks = [], plates = [], blooms = [], lenses = [], locks = [], suns = [] } = room;
    const { rng, things, trip } = this;
    const doors = trip.plan.passages.flatMap(({ out, in: into }) => [out, into]);
    const taken = [
      ...fittings,
      ...[...casks, ...plates, ...blooms, ...lenses, ...locks, ...suns].map(({ x, z }) => ({ x, z, r: 1 })),
    ];
    const pits = this.pitsOf(room);
    const spots = edge.map(
      ({ x, z, turn }) => [{ x: x + Math.sin(turn) * 0.95, z: z + Math.cos(turn) * 0.95 }, turn] as const,
    );
    let count = kind === 'throne' ? 9 : kind === 'camp' ? 3 : 7;
    for (const [spot, turn] of rng.shuffle(spots)) {
      if (!count) break;
      const at = {
        x: spot.x + Math.cos(turn) * rng.range(-1, 1),
        z: spot.z + Math.sin(turn) * rng.range(-1, 1),
      };
      if (doors.some((door) => distance(door, at) < 2.8)) continue;
      if (taken.some((other) => distance(other, at) < other.r + 1.3)) continue;
      if (
        pits.some((pit) => at.x > pit.x0 - 1 && at.x < pit.x1 + 1 && at.z > pit.z0 - 1 && at.z < pit.z1 + 1)
      )
        continue;
      count -= 1;
      const k = rng.next();
      const id = k < 0.42 ? 'growth' : k < 0.78 ? 'growthSmall' : 'bones';
      const size = rng.range(0.8, 1.1);
      if (id === 'bones') things.of(id).add(at.x, 0, at.z, rng.range(0, 6), size);
      else this.put(id, at.x, at.z, turn, 0.01, 0);
    }
  }
  /** What somebody hid behind a wall, by the light of candles that never went out. */
  private treasure({ x0, x1, z0, z1 }: Room): void {
    const { things, rng, stage } = this;
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
    for (const [dx, dz, size] of [
      [0.6, -3.6, 1.7],
      [-0.9, -4, 1.2],
      [2, -4.1, 1.3],
      [3.9, 0.3, 1.4],
      [4.1, -1.4, 1],
    ] as const)
      things.of('gold').add(x + dx, 0, z + dz, rng.range(0, 6), size);
    for (const [dx, dz] of [
      [-2.3, -4.2],
      [4.1, 1.9],
      [-3.9, 3.9],
    ] as const) {
      things.of('candles').add(x + dx, 0, z + dz, rng.range(0, 6), 1.2);
      stage.halo({ x: x + dx, y: 0.7, z: z + dz }, palette.halls[this.hall].flame[0], 2.6, true);
    }
  }
  /** The chest of the captain, and what did not fit in it. */
  private hoard(): void {
    const { things, trip, rng } = this;
    const { x, z, turn } = trip.chest;
    things.of('chest').add(x, 0, z, turn, 1.15);
    const copies = things.of('lid');
    this.lid = { copies, slot: copies.add(x, 0, z, turn), open: -1 };
    for (const [side, ahead, size] of [
      [-1.55, 0.2, 1.1],
      [1.5, 0.35, 1],
      [-1.9, 0.95, 0.8],
      [1.95, -0.3, 1.2],
    ] as const) {
      const at = {
        x: x + Math.cos(turn) * side + Math.sin(turn) * ahead,
        z: z - Math.sin(turn) * side + Math.cos(turn) * ahead,
      };
      things.of('gold').add(at.x, 0, at.z, rng.range(0, 6), size);
    }
    for (const side of [-2.7, 2.7])
      things.of('candles').add(x + Math.cos(turn) * side, 0, z - Math.sin(turn) * side, side, 1.1);
  }

  // ---------- Every frame ----------

  update(): void {
    const { trip, stage } = this;
    this.reveal();
    for (const door of this.doors) this.moveDoor(door);
    for (const thing of this.breakable) {
      if (thing.isGone || !trip.isBroken(thing.fitting)) continue;
      thing.isGone = true;
      thing.copies.remove(thing.slot);
    }
    this.openLid();
    // Whoever looks closely sees that there is something behind the stones.
    if (this.crack && now(3)) {
      const { x, z } = this.crack.light;
      const at = { x: x + random(-0.5, 0.5), y: random(0.3, 2.3), z: z + random(-0.5, 0.5) };
      stage.sparks.add(at, palette.wayOn, { velocity: [0, 0.35, 0], size: 0.12, life: 1.6, wander: 0.3 });
    }
    this.burn();
    this.lead();
    const { position } = trip.hero;
    if (now(9)) {
      const falls = FALLS.has(this.hall);
      stage.sparks.add(
        {
          x: position.x + random(-9, 9),
          y: falls ? random(3, 5) : random(0.2, 2.5),
          z: position.z + random(-9, 9),
        },
        palette.halls[this.hall].motes,
        {
          velocity: [random(-0.3, 0.3), falls ? -0.7 : 0.3, random(-0.2, 0.2)],
          size: 0.15,
          life: 4,
          wander: 0.7,
        },
      );
    }
  }
  dispose(): void {
    for (const { shape } of this.grounds)
      shape.traverse((part) => void (isSolidMesh(part) && part.geometry.dispose()));
  }
  /** Light at the door that leads on, or at the chest. */
  private lead(): void {
    const { trip, stage } = this;
    const at = trip.wayOn;
    const key = at ? `${at.x.toFixed(1)},${at.z.toFixed(1)}` : '';
    if (key !== (this.beacon?.at ?? '')) {
      this.beacon?.dark();
      this.beacon = at && {
        at: key,
        dark: stage.halo({ ...at, y: 0.9 }, palette.wayOn, trip.task ? 2.6 : 4.2, true),
      };
    }
    if (!at || !now(7)) return;
    const spot = { x: at.x + random(-0.9, 0.9), y: 0.1, z: at.z + random(-0.9, 0.9) };
    stage.sparks.add(spot, palette.wayOn, { velocity: [0, random(0.8, 1.7), 0], size: 0.16, life: 1.1 });
  }
  private moveDoor(door: Door): void {
    const { trip, stage } = this;
    const isShut = !trip.isOpen(door.way);
    if (isShut !== door.isShut) {
      door.isShut = isShut;
      // Those that nobody saw open stand as they are.
      if (!isShut) stage.dust({ x: door.x, y: 0.1, z: door.z }, 6, 0.25);
    }
    const goal = isShut ? 1 : 0;
    if (door.shut !== goal) {
      const was = door.shut;
      const by = frame.delta / (isShut ? DOOR.falls : DOOR.opens);
      door.shut = isShut ? Math.min(1, was + by) : Math.max(0, was - by);
      if (door.shut === 1) {
        stage.dust({ x: door.x, y: 0.1, z: door.z }, 12, 0.3);
        stage.chips.burst({ x: door.x, y: 0.2, z: door.z }, palette.halls[this.hall].stone, 8, { up: 3 });
      }
    }
    const { up } = door.wall;
    const k = door.shut * (isShut ? door.shut : 1);
    if (k < 0.02 || up < 0.05) return door.copies.hide(door.slot);
    // They hang from the lintel, and never stick out above a wall that sank.
    how
      .makeTranslation(0, BARS.high * up * (1 - k), 0)
      .multiply(turned.makeRotationY(door.turn))
      .scale(scaleOf(1, Math.max(0.02, k * up), 1));
    door.copies.pose(door.slot, door.x, 0, door.z, how);
  }
  private openLid(): void {
    const { lid, trip } = this;
    if (!lid) return;
    const open = lid.open < 0 ? 0 : clamp(lid.open + (trip.chestIsOpen ? frame.delta / 0.55 : 0), 0, 1);
    if (open === lid.open) return;
    lid.open = open;
    const { x, z, turn } = trip.chest;
    const size = 1.15;
    how
      .makeRotationY(turn)
      .scale(scaleOf(size, size, size))
      .multiply(turned.makeTranslation(0, 0.5, -0.765))
      .multiply(turned.makeRotationX(-ease.back(open) * 1.75));
    lid.copies.pose(lid.slot, x, 0, z, how);
  }
  private burn(): void {
    const { stage, trip, torches } = this;
    const { position } = trip.hero;
    const colors = palette.halls[this.hall].flame;
    let closest: Torch | null = null;
    let shortest = Infinity;
    torches.forEach((torch, i) => {
      const { copies, slot, x, y, z, turn, wall, size = 1 } = torch;
      if (wall.up < 0.9 || wall.isDark) return copies.hide(slot);
      const flicker = 1 + Math.sin(frame.time * 11 + i * 2.1) * 0.08 + Math.sin(frame.time * 17 + i) * 0.07;
      copies.set(
        slot,
        x,
        y,
        z,
        turn + Math.sin(frame.time * 3 + i) * 0.3,
        1.05 * size,
        flicker * 1.05 * size,
      );
      const d = distance(torch, position);
      if (d < IN_SIGHT && now(2.2))
        stage.sparks.add({ x, y: y + 0.4, z }, colors, {
          ...{ velocity: [random(-0.2, 0.2), random(0.7, 1.4), random(-0.2, 0.2)], size: 0.12 },
          ...{ life: 0.9, wander: 0.3 },
        });
      if (d >= shortest) return;
      shortest = d;
      closest = torch;
    });
    // The chest of a captain shines on everything around it.
    const { chest } = trip;
    const isVault = isGreat(trip.plan.rooms[trip.room]!);
    // There is one real lamp, and it hangs at the torch beside the hero.
    const { lamp } = stage;
    const near = closest as Torch | null;
    lamp.color.set(isVault && this.hall === 'roots' ? palette.hollowRoots.heart : colors[0]);
    lamp.distance = isVault ? 22 : 11;
    if (isVault) {
      const [sin, cos] = [Math.sin(chest.turn), Math.cos(chest.turn)];
      const flicker = 1 + Math.sin(frame.time * 9) * 0.05;
      lamp.intensity += (100 * flicker - lamp.intensity) * smooth(2);
      const high = stage.heightAt(chest.x, chest.z) + (this.hall === 'roots' ? HEART.high : 4.6);
      return void lamp.position.set(chest.x + sin * 3.4, high, chest.z + cos * 3.4);
    }
    lamp.intensity += ((near && shortest < 13 ? 26 : 0) - lamp.intensity) * smooth(5);
    if (near && distance(near, lamp.position) > 0.5 && lamp.intensity < 24) {
      const sin = Math.sin(near.turn);
      lamp.position.set(
        near.x + sin * 0.8,
        stage.heightAt(near.x, near.z) + near.y + 0.5,
        near.z + Math.cos(near.turn) * 0.8,
      );
    } else if (near && distance(near, lamp.position) > 1.2) lamp.intensity *= 1 - smooth(9);
  }

  /** Whatever stands between the camera and the fight sinks into the floor. */
  clearView(hero: Vec2, foes: readonly Vec2[], dark: number): void {
    const { position: eye } = this.stage.camera;
    const far = Math.hypot(hero.x - eye.x, hero.z - eye.z) || 1;
    const [dx, dz] = [(hero.x - eye.x) / far, (hero.z - eye.z) / far];
    for (const { shape, x, z, r } of this.grounds)
      shape.visible = Math.hypot(x - eye.x, z - eye.z) - r < dark;
    for (const s of this.standing) {
      // Nobody sees what lies in the dark, and a whole dungeon is a lot to draw.
      const isDark = Math.hypot(s.x - eye.x, s.z - eye.z) > dark;
      if (isDark !== s.isDark) {
        s.isDark = isDark;
        this.pose(s);
      }
      if (isDark) continue;
      const along = (s.x - eye.x) * dx + (s.z - eye.z) * dz;
      const isBehind =
        s.faces !== null && (eye.x - s.x) * Math.sin(s.faces) + (eye.z - s.z) * Math.cos(s.faces) < 0.3;
      const isBefore = s.r
        ? along < far && (this.between(hero, s, s.r) || foes.some((foe) => this.between(foe, s, s.r)))
        : isBehind || along < far - BEFORE;
      const goal = isBefore ? STUB : 1;
      if (Math.abs(s.up - goal) < 0.002) {
        if (s.up === goal) continue;
        s.up = goal;
      } else s.up += (goal - s.up) * smooth(isBefore ? 13 : 7);
      this.pose(s);
    }
  }
  private pose(s: Standing): void {
    const { copies, slot, x, z, turn, up, y, tall, hangs, light } = s;
    // A wall above another one comes down with it, and nothing is left of it in the end.
    const isGone = up < 0.3 && (y > 0 || s.curb !== null);
    if (s.curb && isGone) s.curb.copies.set(s.curb.slot, x, y, z, turn, 1, up);
    else s.curb?.copies.hide(s.curb.slot);
    if (isGone) copies.hide(slot);
    else copies.set(slot, x, y > 0 ? y * up : y, z, turn, 1, Math.max(0.02, up) * tall);
    if (s.isDark) {
      copies.hide(slot);
      s.curb?.copies.hide(s.curb.slot);
    }
    const isWhole = up > 0.9 && !s.isDark;
    for (const { copies: what, slot: n, at, turn: way, size } of hangs)
      if (isWhole) what.set(n, ...at, way, size);
      else what.hide(n);
    if (!light || isWhole === !!s.dark) return;
    if (isWhole) s.dark = this.stage.halo(light, palette.halls[this.hall].flame[0], light.size, true);
    else {
      s.dark?.();
      s.dark = null;
    }
  }
  private between(who: Vec2, at: Vec2, r: number): boolean {
    const { position: eye } = this.stage.camera;
    const dx = who.x - eye.x;
    const dz = who.z - eye.z;
    const along = clamp(((at.x - eye.x) * dx + (at.z - eye.z) * dz) / (dx * dx + dz * dz), 0, 1);
    return along < 0.95 && Math.hypot(eye.x + dx * along - at.x, eye.z + dz * along - at.z) < r + 0.5;
  }
}
