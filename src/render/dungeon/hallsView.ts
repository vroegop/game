import { Matrix4, Vector3 } from 'three';
import { DUNGEONS, HALLS, type HallId } from '../../core/data';
import type { DungeonRun } from '../../core/dungeon/dungeon';
import { isBreakable, SIDES, type Fitting, type Rect, type Side } from '../../core/dungeon/plan';
import { clamp, distance, type Vec2 } from '../../core/math';
import { Rng } from '../../core/rng';
import { BARS, hallParts, type HallThing } from '../craft/halls';
import { ease, frame, now, random, smooth } from '../engine/frame';
import type { Assortment, FreeCopies } from '../engine/assortment';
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
  /** It only sinks when somebody is right behind it, because one can see past it. */
  r: number;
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
/** Bars that fall down in an opening. */
interface Door extends Vec2 {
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
}

const { cell: CELL } = HALLS;
/** What is left of a wall between the camera and the hero: enough to see where the room ends. */
const STUB = 0.13;
/** A wall is in the way from this far in front of the hero on. */
const BEFORE = 1.1;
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
const how = new Matrix4();
const turned = new Matrix4();
const sized = new Vector3();
const scaleOf = (x: number, y: number, z: number) => sized.set(x, y, z);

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
  private readonly breakable: { fitting: Fitting; copies: FreeCopies; slot: number; isGone: boolean }[] = [];
  private lid: { copies: FreeCopies; slot: number; open: number } | null = null;
  /** Rooms that are there. */
  private shown = 0;
  /** Takes away the light on the way on. */
  private beacon: { at: string; dark: () => void } | null = null;

  constructor(stage: Stage, trip: DungeonRun) {
    this.stage = stage;
    this.trip = trip;
    this.hall = DUNGEONS[trip.id].hall;
    stage.sparks.covering = false;
    stage.blend(`below-${this.hall}`, `below-${this.hall}`, 0);
    const parts = hallParts(stage.models, this.hall);
    const isFloor = (id: HallThing) => id.startsWith('tiles') || id.startsWith('earth');
    const some = (floor: boolean) => new Map([...parts].filter(([id]) => isFloor(id) === floor));
    this.things = stage.assortment(some(false), { cast: true });
    this.floors = stage.assortment(some(true), { cast: false });
    this.build(0);
    this.build(1);

    const { chips, sparks } = stage;
    stage.on('crateBroken', ({ at, id }) => {
      const wood = id === 'barrel' ? palette.barrelWood : palette.crateWood;
      chips.burst({ ...at, y: 0.5 }, wood, 16, { speed: 4.5, up: 5, size: 0.14 });
      stage.dust({ ...at, y: 0.3 }, 7, 0.28);
      stage.shake(0.06);
    });
    stage.on('roomEntered', ({ isThrone }) => stage.shake(isThrone ? 0.3 : 0.16));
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

  /** A room with the corridor that leads to it. */
  private build(n: number): void {
    const { plan } = this.trip;
    const room = plan.rooms[n];
    if (!room) return;
    this.shown = n;
    const before = plan.passages[n - 1];
    const after = plan.passages[n];
    if (before) {
      this.pave(before.hall);
      this.enclose(before.hall, n, [before.out, before.in], true);
    }
    this.pave(room);
    this.enclose(
      room,
      n,
      [before?.in, after?.out].filter((at) => at !== undefined),
    );
    for (const [x, z] of [
      [room.x0, room.z0],
      [room.x1, room.z0],
      [room.x0, room.z1],
      [room.x1, room.z1],
    ] as const)
      this.put('post', x, z, 0, 0, 0);
    for (const fitting of room.fittings) this.furnish(fitting, n);
    if (room.kind !== 'entry') this.strew(room, n);
    if (room.kind === 'throne') this.hoard();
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
  /** Walls around a room, or along a corridor. */
  private enclose(rect: Rect, n: number, openings: readonly Vec2[], isCorridor = false): void {
    const sides: [Side, number, boolean][] = [
      ['up', rect.z0, true],
      ['down', rect.z1, true],
      ['left', rect.x0, false],
      ['right', rect.x1, false],
    ];
    const isThrone = this.trip.plan.rooms[n]?.kind === 'throne';
    for (const [side, line, flat] of sides) {
      const [from, to] = flat ? [rect.x0, rect.x1] : [rect.z0, rect.z1];
      const inward = SIDES[side];
      const turn = Math.atan2(-inward.x, -inward.z);
      const count = Math.round((to - from) / CELL);
      for (let i = 0; i < count; i++) {
        const along = from + (i + 0.5) * CELL;
        const at = flat ? { x: along, z: line } : { x: line, z: along };
        const door = openings.find((o) => distance(o, at) < 1);
        if (isCorridor) {
          // Its ends are walls of the rooms.
          if (!openings.some((o) => Math.abs(flat ? o.z - line : o.x - line) < 0.5))
            this.wall('wall', at, turn);
          continue;
        }
        const isStairs = n === 0 && side === 'down' && i === (count - 1) / 2;
        if (door || isStairs) {
          const wall = this.put('door', at.x, at.z, turn, 0, 0);
          if (door) this.hangDoor(at, turn, wall);
          else this.stairsUp(at);
          continue;
        }
        const middle = i === Math.floor((count - 1) / 2);
        const isHead = isThrone && !openings.some((o) => Math.abs(flat ? o.z - line : o.x - line) < 0.5);
        this.wall(this.pickWall(), at, turn, {
          torch: n === 0 ? middle : isThrone ? i % 2 === (isHead ? 0 : 1) : i % 3 === 1,
          banner: isHead && middle ? 'bannerWide' : isThrone && i % 2 === 0 && !isHead ? 'banner' : null,
        });
      }
    }
  }
  private pickWall(): HallThing {
    const { rng } = this;
    const k = rng.next();
    return k < 0.56 ? 'wall' : k < 0.72 ? 'arch' : k < 0.86 ? 'niche' : 'window';
  }
  private put(thing: HallThing, x: number, z: number, turn: number, r: number, up = STUB): Standing {
    const copies = this.things.of(thing);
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
        hangs: [],
        dark: null,
        light: null,
      },
    };
    this.standing.push(s);
    this.pose(s);
    return s;
  }
  private wall(
    thing: HallThing,
    at: Vec2,
    turn: number,
    { torch = false, banner = null }: { torch?: boolean; banner?: 'banner' | 'bannerWide' | null } = {},
  ): void {
    // Something hangs there, so it needs a whole wall.
    const wall = this.put(torch || banner ? 'wall' : thing, at.x, at.z, turn, 0, 0);
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const hang = (id: HallThing, out: number, y: number, size = 1) => {
      const copies = this.things.of(id);
      const spot = [at.x + sin * out, y, at.z + cos * out] as const;
      wall.hangs.push({ copies, slot: copies.add(...spot, turn, size), at: spot, turn, size });
      return spot;
    };
    if (torch) {
      const [x, y, z] = hang('torch', TORCH.out - 0.04, TORCH.high, TORCH.size);
      const copies = this.things.of('flame');
      const fire = { x: x + sin * 0.34, y: y + 0.35, z: z + cos * 0.34 };
      this.torches.push({ ...fire, copies, slot: copies.add(fire.x, fire.y, fire.z), turn, wall });
      wall.light = { ...fire, y: fire.y + 0.25, size: 5.2 };
    } else if (banner) hang(banner, banner === 'banner' ? 0.06 : 0.04, 0.1, 1.02);
    else if (this.hall === 'iron' && thing === 'wall' && this.rng.chance(0.45)) hang('arms', 0.62, 2.1, 1);
    else if (thing === 'niche') wall.light = { x: at.x + sin * 0.5, y: 1.5, z: at.z + cos * 0.5, size: 2 };
  }
  private hangDoor(at: Vec2, turn: number, wall: Standing): void {
    const copies = this.things.of('bars');
    this.doors.push({
      ...at,
      turn,
      copies,
      slot: copies.add(at.x, 0, at.z, turn),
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
      if (this.hall === 'chapel') pillar.light = { x, y: 0.5, z, size: 1.4 };
    } else if (isBreakable(fitting)) {
      const copies = this.things.of(id);
      const slot = copies.add(x, 0, z, turn, id === 'barrel' ? 1.08 : 0.95);
      this.breakable.push({ fitting, copies, slot, isGone: false });
    }
  }
  /** Bones, and what grows along the walls. Nobody walks there, so nothing is in the way. */
  private strew(room: Rect, n: number): void {
    const { rng, things, trip } = this;
    const { fittings, kind } = trip.plan.rooms[n]!;
    const doors = trip.plan.passages.flatMap(({ out, in: into }) => [out, into]);
    const spots: (readonly [Vec2, number])[] = [];
    for (let x = room.x0 + CELL / 2; x < room.x1; x += CELL)
      spots.push([{ x, z: room.z0 + 0.95 }, 0], [{ x, z: room.z1 - 0.95 }, Math.PI]);
    for (let z = room.z0 + CELL / 2; z < room.z1; z += CELL)
      spots.push([{ x: room.x0 + 0.95, z }, Math.PI / 2], [{ x: room.x1 - 0.95, z }, -Math.PI / 2]);
    let count = kind === 'throne' ? 9 : 7;
    for (const [spot, turn] of rng.shuffle(spots)) {
      if (!count) break;
      const at = {
        x: spot.x + Math.cos(turn) * rng.range(-1, 1),
        z: spot.z + Math.sin(turn) * rng.range(-1, 1),
      };
      if (doors.some((door) => distance(door, at) < 2.8)) continue;
      if (fittings.some((other) => distance(other, at) < other.r + 1.3)) continue;
      count -= 1;
      const k = rng.next();
      const id = k < 0.42 ? 'growth' : k < 0.78 ? 'growthSmall' : 'bones';
      const size = rng.range(0.8, 1.1);
      if (id === 'bones') things.of(id).add(at.x, 0, at.z, rng.range(0, 6), size);
      else this.put(id, at.x, at.z, turn, 0.01, 0);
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
    if (trip.cleared + 1 > this.shown) this.build(trip.cleared + 1);
    for (const door of this.doors) this.moveDoor(door);
    for (const thing of this.breakable) {
      if (thing.isGone || !trip.isBroken(thing.fitting)) continue;
      thing.isGone = true;
      thing.copies.remove(thing.slot);
    }
    this.openLid();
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
  /** Light at the door that leads on, or at the chest. */
  private lead(): void {
    const { trip, stage } = this;
    const at = trip.wayOn;
    const key = at ? `${at.x.toFixed(1)},${at.z.toFixed(1)}` : '';
    if (key !== (this.beacon?.at ?? '')) {
      this.beacon?.dark();
      this.beacon = at && { at: key, dark: stage.halo({ ...at, y: 0.9 }, palette.wayOn, 4.2, true) };
    }
    if (!at || !now(7)) return;
    const spot = { x: at.x + random(-0.9, 0.9), y: 0.1, z: at.z + random(-0.9, 0.9) };
    stage.sparks.add(spot, palette.wayOn, { velocity: [0, random(0.8, 1.7), 0], size: 0.16, life: 1.1 });
  }
  private moveDoor(door: Door): void {
    const { trip, stage } = this;
    const { passages } = trip.plan;
    const isAt = (at: Vec2) => distance(at, door) < 1;
    const n = passages.findIndex((passage) => isAt(passage.out) || isAt(passage.in));
    const isOut = isAt(passages[n]!.out);
    const isShut = isOut ? trip.cleared < n : trip.fighting && trip.room === n + 1;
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
      const { copies, slot, x, y, z, turn, wall } = torch;
      if (wall.up < 0.9) return copies.hide(slot);
      const flicker = 1 + Math.sin(frame.time * 11 + i * 2.1) * 0.08 + Math.sin(frame.time * 17 + i) * 0.07;
      copies.set(slot, x, y, z, turn + Math.sin(frame.time * 3 + i) * 0.3, 1.05, flicker * 1.05);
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
    // There is one real lamp, and it hangs at the torch beside the hero.
    const { lamp } = stage;
    const near = closest as Torch | null;
    lamp.color.set(colors[0]);
    lamp.intensity += ((near && shortest < 13 ? 26 : 0) - lamp.intensity) * smooth(5);
    if (near && distance(near, lamp.position) > 0.5 && lamp.intensity < 24) {
      const sin = Math.sin(near.turn);
      lamp.position.set(near.x + sin * 0.8, near.y + 0.5, near.z + Math.cos(near.turn) * 0.8);
    } else if (near && distance(near, lamp.position) > 1.2) lamp.intensity *= 1 - smooth(9);
  }

  /** Whatever stands between the camera and the fight sinks into the floor. */
  clearView(hero: Vec2, foes: readonly Vec2[]): void {
    const { position: eye } = this.stage.camera;
    const far = Math.hypot(hero.x - eye.x, hero.z - eye.z) || 1;
    const [dx, dz] = [(hero.x - eye.x) / far, (hero.z - eye.z) / far];
    for (const s of this.standing) {
      const along = (s.x - eye.x) * dx + (s.z - eye.z) * dz;
      const isBefore = s.r
        ? along < far && (this.between(hero, s, s.r) || foes.some((foe) => this.between(foe, s, s.r)))
        : along < far - BEFORE;
      const goal = isBefore ? STUB : 1;
      if (Math.abs(s.up - goal) < 0.002) {
        if (s.up === goal) continue;
        s.up = goal;
      } else s.up += (goal - s.up) * smooth(isBefore ? 13 : 7);
      this.pose(s);
    }
  }
  private pose(s: Standing): void {
    const { copies, slot, x, z, turn, up, hangs, light } = s;
    copies.set(slot, x, 0, z, turn, 1, Math.max(0.02, up));
    const isWhole = up > 0.9;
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
