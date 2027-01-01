import { CELL, livesIn, livestockInfo, pieceInfo, type LivestockId, type PieceId } from '../data';
import { distance, type Vec2 } from '../math';
import { inRoom, snap, type Placed, type Spot, type Square } from '../rules/grid';
import { mostIn, newBarn, roomIn, squaresAt } from '../rules/livestock';
import { connected, middleOf, Pen, squareOf, type Fence } from '../rules/pen';
import { levelOf } from '../rules/skills';
import type { HomeSim } from './home';
import { settledInland } from './island';
import { whoIn, type Barn } from './livestock';
import type { Piece } from './pieces';

/** A finger this close to a fence means the fence, and not the square. */
const ON_FENCE = 0.5;
/** How far in front of a home the middle of a new pen lies. */
const IN_FRONT = 2.6;
/** People sit this close around a fire. */
const BY_FIRE = 3.6;
/** What a tap did. */
export type PenChange = 'added' | 'removed' | 'gate' | null;

/** The fenced ground around every home for animals. The player adds squares to it and says where the gate is. */
export class Pens {
  /** Goes up with every change. */
  version = 0;
  /** Whose pen the player changes now. Everything else waits meanwhile. */
  editing: Barn | null = null;
  /** The pen that the hero stands in. */
  inside: Barn | null = null;
  /** Why the last tap did nothing, or an empty string. */
  problem = '';
  private readonly home: HomeSim;
  private known = new Map<Barn, { of: object; key: string; pen: Pen }>();
  private walled: { key: string; list: readonly Placed[] } = { key: '', list: [] };

  constructor(home: HomeSim) {
    this.home = home;
  }

  // ---------- What there is ----------

  private get barns(): readonly Barn[] {
    return this.home.pieces.barns;
  }
  /** The pen of a home, or null for one that has no ground around it. */
  of(barn: Barn): Pen | null {
    const { pen: state } = barn.barn;
    if (!state?.squares.length) return null;
    const known = this.known.get(barn);
    if (known?.of === state && known.key === barn.key) return known.pen;
    const pen = new Pen(barn, state);
    this.known.set(barn, { of: state, key: barn.key, pen });
    return pen;
  }
  /** The home whose pen lies here. */
  at(p: Vec2): Barn | null {
    return this.barns.find((barn) => this.of(barn)?.covers(p)) ?? null;
  }
  /** The fences of a pen. Where a wall of a house stands, there is none. */
  fencesOf(barn: Barn): readonly Fence[] {
    const { pieces } = this.home;
    return (this.of(barn)?.fences ?? []).filter(({ key }) => !pieces.at(key));
  }
  /** Looks whether the hero went in or out. */
  step(): void {
    const inside = this.at(this.home.hero.position);
    if (inside === this.inside) return;
    this.inside = inside;
    this.changed();
  }
  /** Fences for whoever walks: a wall all around, with a doorway where the gate is. */
  get walls(): readonly Placed[] {
    const key = `${this.home.pieces.version},${this.version}`;
    if (key !== this.walled.key) {
      const list = this.barns.flatMap((barn) =>
        this.fencesOf(barn).map(({ x, z, turn, key, isGate }): Placed => ({
          id: isGate ? 'door' : 'wall',
          x,
          z,
          turn,
          key,
        })),
      );
      this.walled = { key, list };
    }
    return this.walled.list;
  }
  /** How many squares the pen of a home can have. */
  most(who: LivestockId): number {
    const opens = pieceInfo(livestockInfo(who).home).needs?.level ?? 1;
    return squaresAt(who, levelOf(this.home.player.xp.farming).level, opens);
  }
  /** The farming level that allows another square, or null when it is as large as it gets. */
  nextLevel(who: LivestockId): number | null {
    const { pen, home } = livestockInfo(who);
    const most = this.most(who);
    if (most >= pen.most) return null;
    return (pieceInfo(home).needs?.level ?? 1) + (most - pen.first + 1) * pen.levels;
  }
  /** What a pen has room for, who is in it, and what would make it larger. */
  roomOf(barn: Barn): { n: number; room: number; most: number; isFull: boolean; canExtend: boolean } {
    const n = barn.barn.animals.length;
    const room = roomIn(whoIn(barn), barn.barn);
    const size = barn.barn.pen?.squares.length ?? 0;
    return {
      n,
      room,
      most: mostIn(whoIn(barn), barn.barn),
      isFull: n >= room,
      canExtend: size < this.most(whoIn(barn)) && this.best(barn) !== null,
    };
  }

  // ---------- What may stand where ----------

  /** Why something cannot be built on the ground of a pen, or an empty string. */
  problemWith(piece: Placed, moving: Piece | null = null): string {
    const isEdge = pieceInfo(piece.id).kind === 'edge';
    for (const barn of this.barns) {
      if (barn === moving) continue;
      const pen = this.of(barn);
      if (!pen) continue;
      const [dx, dz] = piece.turn % 2 ? [CELL / 2, 0] : [0, CELL / 2];
      const isInside = isEdge
        ? pen.covers({ x: piece.x + dx, z: piece.z + dz }) && pen.covers({ x: piece.x - dx, z: piece.z - dz })
        : pen.covers(piece);
      if (isInside) return 'Your animals live here';
      if (isEdge && pen.gate?.key === piece.key) return 'The gate of a pen is here';
    }
    return '';
  }
  /** Why a home for animals cannot come here: two of them need ground beside it. */
  problemForHome(id: PieceId, spot: Spot, moving: Piece | null = null): string {
    const who = livesIn(id);
    if (!who || moving) return '';
    const home: Barn = { id, ...spot, barn: newBarn() };
    const wanted = livestockInfo(who).space * 2;
    const ground = [squareOf(spot)];
    for (let i = 0; i < ground.length && ground.length <= wanted; i++)
      for (const next of new Pen(middleOf(ground[i]!), { squares: [], gate: '' }).beside)
        if (!ground.some((one) => String(one) === String(next)) && !this.problemAt(home, next))
          ground.push(next);
    return ground.length > wanted ? '' : 'No room for a pen here';
  }
  /** Why a pen cannot have a square, or an empty string. */
  problemAt(barn: Barn, square: Square): string {
    const { home } = this;
    const at = middleOf(square);
    const spot = snap('thing', at.x, at.z, 0);
    const other = this.at(at);
    if (other && other !== barn) return 'Another pen is here';
    const camp = home.camps.at(at);
    if (!camp) return 'Too far from your campfire';
    if (distance(camp, at) < BY_FIRE) return 'Too close to the fire';
    if (home.pieces.at(spot.key) && home.pieces.at(spot.key) !== barn) return 'Something stands here';
    if (home.pieces.at(snap('floor', at.x, at.z, 0).key)) return 'A floor lies here';
    if (home.pieces.rooms.some((room) => inRoom(room, at))) return 'Not under a roof';
    const pen = this.of(barn);
    const between = pen
      ? home.pieces.walls.some(({ x, z, turn }) => {
          const [dx, dz] = turn % 2 ? [1, 0] : [0, 1];
          const [a, b] = [
            { x: x + dx, z: z + dz },
            { x: x - dx, z: z - dz },
          ];
          const isHere = (p: Vec2) => String(squareOf(p)) === String(square);
          return (isHere(a) && pen.covers(b)) || (isHere(b) && pen.covers(a));
        })
      : false;
    if (between) return 'A wall stands in between';
    return home.plan.keepsFree(barn.id, spot) || home.problemOnSite(barn.id, spot, barn);
  }

  // ---------- Changing it ----------

  open(barn: Barn): void {
    this.home.rest();
    this.editing = barn;
    this.problem = '';
    if (!this.of(barn)) this.layOut(barn);
    this.changed();
  }
  close(): void {
    if (!this.editing) return;
    this.editing = null;
    this.home.builderClosed();
    this.home.events.emit('penDone', undefined);
    this.changed();
  }
  /** A tap on the ground: a fence gets the gate, a square beside the pen joins it, and one of it goes. */
  tap(at: Vec2): PenChange {
    const { editing: barn } = this;
    if (!barn) return null;
    const pen = this.of(barn);
    const square = squareOf(at);
    this.problem = '';
    const fence = pen?.fences.find(
      ({ x, z, turn }) =>
        Math.abs(turn % 2 ? at.x - x : at.z - z) < ON_FENCE && Math.abs(turn % 2 ? at.z - z : at.x - x) < 1,
    );
    if (fence) return this.setGate(barn, fence);
    const inside = pen?.has(square) ?? false;
    return inside ? this.remove(barn, square) : this.add(barn, square);
  }
  /** One more square, where it makes the pen roundest. */
  extend(): boolean {
    const { editing: barn } = this;
    if (!barn) return false;
    const square = this.best(barn);
    if (square) return this.add(barn, square) !== null;
    this.refuse('There is no room around it');
    return false;
  }
  add(barn: Barn, square: Square): PenChange {
    const { squares } = barn.barn.pen ?? { squares: [] };
    const who = whoIn(barn);
    const pen = this.of(barn);
    const problem =
      (pen && !pen.beside.some((one) => String(one) === String(square)) && 'Tap a square beside the pen') ||
      (squares.length >= this.most(who) && this.limit(who)) ||
      this.problemAt(barn, square);
    if (problem) return this.refuse(problem);
    this.set(barn, [...squares, square]);
    this.home.events.emit('penChanged', { at: middleOf(square), what: 'added' });
    return 'added';
  }
  remove(barn: Barn, square: Square): PenChange {
    const pen = this.of(barn);
    if (!pen?.has(square)) return null;
    if (String(square) === String(squareOf(barn))) return this.refuse('Their home stands here');
    if (pen.squares.length <= 2) return this.refuse('They need a little room');
    if (!pen.holdsWithout(square)) return this.refuse('The pen would fall apart');
    const left = barn.barn.pen!.squares.filter((one) => String(one) !== String(square));
    if (barn.barn.animals.length > mostIn(whoIn(barn), { ...barn.barn, pen: { squares: left, gate: '' } }))
      return this.refuse('Too many animals live here');
    this.set(barn, left);
    this.home.events.emit('penChanged', { at: middleOf(square), what: 'removed' });
    return 'removed';
  }
  private setGate(barn: Barn, fence: Fence): PenChange {
    if (fence.isGate) return null;
    const problem = this.problemWithGate(fence);
    if (problem) return this.refuse(problem);
    this.set(barn, barn.barn.pen!.squares, fence.key);
    this.home.events.emit('penChanged', { at: { x: fence.x, z: fence.z }, what: 'gate' });
    return 'gate';
  }
  /** Somebody has to be able to walk through it. */
  private problemWithGate({ x, z, out, key }: Fence): string {
    const { home } = this;
    if (home.pieces.at(key)) return 'A wall stands here';
    const before = { x: x + out.x * 0.8, z: z + out.z * 0.8 };
    if (this.at(before)) return 'Another pen is behind it';
    return home.isBlocked(before, 0.35) || settledInland(before.x, before.z) < 1.9
      ? 'Nobody could walk through here'
      : '';
  }
  private refuse(why: string): null {
    this.problem = why;
    this.home.events.emit('penRefused', { why });
    this.changed();
    return null;
  }
  private limit(who: LivestockId): string {
    const level = this.nextLevel(who);
    return level ? `Farming ${level} gives one more square` : 'This is as large as it gets';
  }
  /** The ground of a pen, with a gate that is still in its fence. */
  private set(barn: Barn, squares: readonly Square[], gate = barn.barn.pen?.gate ?? ''): void {
    barn.barn.pen = { squares: [...squares], gate };
    const pen = this.of(barn);
    if (pen && !pen.gate) barn.barn.pen = { squares: [...squares], gate: this.gateFor(barn, pen, gate) };
    this.version += 1;
    this.home.livestock.settleIn(barn);
    this.changed();
  }
  /** Whether there is room in front of a gate for somebody who brings animals. */
  private isWide({ x, z, out }: Fence): boolean {
    return [1.6, 2.6, 3.6].every((far) =>
      [-0.7, 0.7].every((side) => {
        const at = { x: x + out.x * far + out.z * side, z: z + out.z * far + out.x * side };
        return !this.home.isBlocked(at, 0.4) && !this.at(at);
      }),
    );
  }
  /** The side closest to where it was, or else in front of their home. */
  private gateFor(barn: Barn, pen: Pen, before: string): string {
    const [x, z] = before.slice(1).split(',').map(Number);
    const front = frontOf(barn);
    const near = before ? { x: x!, z: z! } : { x: barn.x + front.x * 9, z: barn.z + front.z * 9 };
    const sides = [...pen.fences].sort((a, b) => distance(a, near) - distance(b, near));
    const free = sides.filter((side) => !this.problemWithGate(side));
    return (free.find((side) => this.isWide(side)) ?? free[0] ?? sides[0])?.key ?? '';
  }

  // ---------- A pen that lays itself out ----------

  /** The free square that keeps it compact, in front of their home. */
  private best(barn: Barn): Square | null {
    const pen = this.of(barn) ?? new Pen(barn, { squares: [], gate: '' });
    const front = frontOf(barn);
    const middle = { x: barn.x + front.x * IN_FRONT, z: barn.z + front.z * IN_FRONT };
    const score = (square: Square) => {
      const beside = pen.squares.filter(
        ([x, z]) => Math.abs(x - square[0]) + Math.abs(z - square[1]) === CELL,
      );
      return distance(middleOf(square), middle) - beside.length * 0.7;
    };
    return (
      pen.beside
        .map((square) => ({ square, at: score(square) }))
        .sort((a, b) => a.at - b.at)
        .find(({ square }) => !this.problemAt(barn, square))?.square ?? null
    );
  }
  /** Gives a home as many squares as it may have at first, or as everybody in it needs. */
  layOut(barn: Barn): void {
    const who = whoIn(barn);
    const { pen, space } = livestockInfo(who);
    const wanted = Math.min(this.most(who), Math.max(pen.first, barn.barn.animals.length * space));
    this.fill(barn, wanted);
    // The gate looks to the front of the whole pen, and not of its first square.
    if (barn.barn.pen) this.set(barn, barn.barn.pen.squares, '');
  }
  /** Homes from before there were fences get their ground when the game opens. */
  settle(): void {
    for (const barn of this.barns) if (!this.of(barn)) this.layOut(barn);
  }
  private fill(barn: Barn, wanted: number): void {
    while ((barn.barn.pen?.squares.length ?? 0) < wanted) {
      const square = this.best(barn);
      if (!square) break;
      this.set(barn, [...(barn.barn.pen?.squares ?? []), square]);
    }
  }
  /** Their home moved, and the pen moves along. Where it cannot be, it grows on another side. */
  follow(barn: Barn, from: Vec2): void {
    const { pen } = barn.barn;
    if (!pen) return;
    const by = { x: barn.x - from.x, z: barn.z - from.z };
    const wanted = pen.squares.length;
    const moved = pen.squares.map(([x, z]): Square => [x + by.x, z + by.z]);
    const [x, z] = pen.gate.slice(1).split(',').map(Number);
    delete barn.barn.pen;
    const free = moved.filter((square) => !this.problemAt(barn, square));
    const whole = connected([squareOf(barn), ...free]).slice(1);
    if (whole.length) this.set(barn, whole, `e${x! + by.x},${z! + by.z}`);
    this.fill(barn, wanted);
    this.version += 1;
  }
  private changed(): void {
    this.home.events.emit('changed', undefined);
  }
}

/** Where a piece looks. */
export const frontOf = ({ turn }: { turn: number }): Vec2 => ({
  x: Math.round(Math.sin((turn * Math.PI) / 2)),
  z: Math.round(Math.cos((turn * Math.PI) / 2)),
});
