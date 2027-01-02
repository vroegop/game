import { pieceInfo, worksAs, type PieceId } from '../data';
import { distance, type Vec2 } from '../math';
import type { Soil } from '../rules/fields';
import type { Copy } from '../rules/items';
import type { BarnState } from '../rules/livestock';
import { copyQueue, type WorkQueue } from '../rules/workQueue';
import { stateOf } from '../rules/houses';
import { findRooms, inRoom, type Placed, type Room, type Spot } from '../rules/grid';

/** The owner of the first bed at every campfire. Helpers come after. */
export const PLAYER = 0;

/** Something the player built. */
export interface Piece extends Placed {
  furnace?: WorkQueue;
  loom?: WorkQueue;
  /** Of a field bed. */
  soil?: Soil;
  /** What fills up by itself: how many are in it, and the seconds until the next. */
  pot?: { n: number; left: number };
  /** Animals, and what is in their trough. */
  barn?: BarnState;
  /** The suit on an armour stand. */
  suit?: Copy[];
  /** Whose bed it is: 0 is the player, 1 the first helper. */
  owner?: number;
}

/** Everything that was built, and the closed rooms it forms. */
export class Pieces {
  readonly list: Piece[];
  /** Goes up with every change. */
  version = 0;
  rooms: Room[] = [];
  walls: Piece[] = [];
  private byKey = new Map<string, Piece>();

  constructor(list: readonly Piece[]) {
    this.list = list.map((p) => ({
      ...p,
      ...(p.soil && { soil: { ...p.soil } }),
      ...(p.barn && { barn: copyBarn(p.barn) }),
    }));
    this.refresh();
  }

  save(): Piece[] {
    return this.list.map((p) => {
      const copy = { ...p };
      if (p.furnace) copy.furnace = copyQueue(p.furnace);
      if (p.loom) copy.loom = copyQueue(p.loom);
      if (p.pot) copy.pot = { ...p.pot };
      if (p.soil) copy.soil = { ...p.soil };
      if (p.barn) copy.barn = copyBarn(p.barn);
      if (p.suit) copy.suit = p.suit.map((item) => ({ ...item }));
      return copy;
    });
  }

  get furnaces(): (Piece & { furnace: WorkQueue })[] {
    return this.list.filter((p): p is Piece & { furnace: WorkQueue } => p.furnace !== undefined);
  }
  get barns(): (Piece & { barn: BarnState })[] {
    return this.list.filter((p): p is Piece & { barn: BarnState } => p.barn !== undefined);
  }
  get looms(): Piece[] {
    return this.list.filter((p) => p.loom);
  }
  get pots(): (Piece & { pot: NonNullable<Piece['pot']> })[] {
    return this.list.filter((p): p is Piece & { pot: NonNullable<Piece['pot']> } => p.pot !== undefined);
  }
  get keys(): Set<string> {
    return new Set(this.list.map((p) => p.key));
  }
  /** Beds in a house where someone can live. */
  get homes(): Piece[] {
    return this.rooms
      .filter((room) => stateOf(room, this.list) === 'house')
      .map((room) => this.list.find((p) => p.id === 'bed' && inRoom(room, p))!);
  }
  /** The player's own beds, at most one for each campfire. */
  get ownBeds(): Piece[] {
    return this.list.filter((p) => p.id === 'bed' && p.owner === PLAYER);
  }
  /** Someone got a bed, so camps have to look again. */
  bedsShared(): void {
    this.version += 1;
  }
  bedOf(owner: number): Piece | undefined {
    return this.list.find((p) => p.id === 'bed' && p.owner === owner);
  }
  at(key: string): Piece | undefined {
    return this.byKey.get(key);
  }
  /** Whether there is one of these, or something better that does the same. */
  has(id: PieceId): boolean {
    return this.list.some((p) => worksAs(p.id, id));
  }
  /** What hangs on a wall. */
  hungOn(wall: Piece): Piece | undefined {
    return this.at(`w${wall.x},${wall.z}`);
  }
  /** The nearest one, or something better that does the same. */
  nearest(id: PieceId, from: Vec2): Piece | null {
    let best: Piece | null = null;
    for (const p of this.list)
      if (worksAs(p.id, id) && (!best || distance(p, from) < distance(best, from))) best = p;
    return best;
  }

  /** Returns the rooms that this closed. */
  add(piece: Piece): Room[] {
    this.list.push(piece);
    return this.refresh();
  }
  move(piece: Piece, to: Spot): Room[] {
    Object.assign(piece, { x: to.x, z: to.z, turn: to.turn, key: to.key });
    return this.refresh();
  }
  /** The same part of the house, made of something else. */
  restyle(piece: Piece, id: PieceId): void {
    piece.id = id;
    this.refresh();
  }
  remove(piece: Piece): void {
    this.list.splice(this.list.indexOf(piece), 1);
    this.refresh();
  }

  private refresh(): Room[] {
    const before = new Set(this.rooms.map((r) => r.key));
    this.version += 1;
    this.byKey = new Map(this.list.map((p) => [p.key, p]));
    this.walls = this.list.filter((p) => pieceInfo(p.id).kind === 'edge');
    this.rooms = findRooms(this.list);
    return this.rooms.filter((r) => !before.has(r.key));
  }
}

const copyBarn = ({ feed, treat, animals, care, pen, hatch }: BarnState): BarnState => ({
  feed,
  treat,
  animals: animals.map((animal) => ({ ...animal })),
  ...(pen && { pen: { squares: [...pen.squares], gate: pen.gate } }),
  ...(hatch !== undefined && { hatch }),
  ...(care && {
    care: { by: care.by, not: [...care.not], brought: { ...care.brought }, used: { ...care.used } },
  }),
});
