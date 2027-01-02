import { pops } from '../../app/pops';
import { type Mesh, type MeshLambertMaterial, Vector3 } from 'three';
import {
  ANVIL,
  BOOK_PAGE_IDS,
  BOOK_STAGES,
  CELL,
  MINERAL_IDS,
  SAP_TREE,
  SUIT_IDS,
  PIECE_IDS,
  pieceInfo,
  roleOf,
  STATIONS,
  TROPHIES,
  type PieceId,
  type StyleId,
} from '../../core/data';
import type { Piece } from '../../core/home/pieces';
import { clamp, distance, type Vec2 } from '../../core/math';
import { inRoom, type Room } from '../../core/rules/grid';
import { suitOf } from '../../core/rules/items';
import { styleOf } from '../../core/rules/houses';
import { farmLooks, type FarmLook } from '../craft/farm';
import { penLooks, type PenLook } from '../craft/fences';
import {
  crystalLook,
  exhibitLook,
  gradeLook,
  lookOf,
  pieceLook,
  standLook,
  statueLook,
  syrupLook,
  type LookId,
} from '../craft/pieces';
import { SPIRIT_LIGHT } from '../craft/rare';
import { roof } from '../craft/roof';
import { frame, now, random, smooth } from '../engine/frame';
import type { Assortment } from '../engine/assortment';
import type { Copies } from '../engine/flock';
import type { Part } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { sight } from '../engine/sight';
import { palette } from '../palette';

interface Copy {
  slot: number;
  /** How it looked when it was drawn. A wall can get another style, and a trophy another rim. */
  look: LookId;
  /** Where it was drawn last. A moved piece is drawn again. */
  key: string;
  /** 1 is full height. Walls sink when the hero is behind them. */
  height: number;
  drop: number;
  squash: number;
  /** It stands under a closed roof, where nobody sees it. */
  covered: boolean;
  /** What stands on it, such as the full pages of the book on a cabinet. */
  onIt: readonly { look: LookId; slot: number }[];
  /** Takes away the light that belongs to it. */
  dark: (() => void) | null;
}
interface Roof {
  room: Room;
  style: StyleId;
  mesh: Mesh;
  material: MeshLambertMaterial;
  /** 1 is solid, 0 is gone. */
  seen: number;
  /** Squares of the room where nobody can look in, while the roof is closed. */
  dark: ReadonlySet<number>;
}
/** What shines by itself, how high, and how far to the side. */
const LIGHTS: Partial<Record<PieceId, { y: number; side: number; size: number; color?: string }>> = {
  light: { y: 1.85, side: 0.62, size: 4.6 },
  lamp: { y: 1.6, side: 0, size: 3.4 },
  candles: { y: 1.1, side: 0, size: 2.4 },
  antlerlamp: { y: 1.72, side: 0, size: 2.8 },
  silverstag: { y: 1.1, side: 0, size: 2.2, color: palette.captains.whisper.glow },
  mushroomlamp: { y: 0.85, side: 0, size: 3.2 },
  tuskarch: { y: 2.5, side: 0, size: 3 },
  spiritlamp: { y: SPIRIT_LIGHT, side: 0, size: 6.5, color: palette.captains.whisper.glow },
};
/** From this far the real light goes to a lamp. A spirit lantern reaches further. */
const LAMP_REACH = 9;
const SPIRIT_REACH = 15;
const RANKS = [1, 2, 3] as const;
/** As it is built, and after every upgrade. */
const FURNACES = [0, ...STATIONS.furnace.upgrades.map((_, i) => i + 1)].map((n) => gradeLook('furnace', n));
const ANVILS = [0, ...ANVIL.upgrades.map((_, i) => i + 1)].map((n) => gradeLook('anvil', n));
const STANDS = SUIT_IDS.map(standLook);
const STATUES = BOOK_STAGES.map((_, i) => statueLook(i + 1));
const looking = new Vector3();
const LOW_WALL = 0.28;
/** Sparks at a cabinet or statue are only for who is close to it, in paces. */
const SEEN_FROM = 30;
/** A roof is as good as solid from here on. */
const CLOSED = 0.985;
export const FLOOR_THICKNESS = 0.13;

const looksOf = (id: PieceId): readonly LookId[] => {
  if (id === 'furnace') return FURNACES;
  if (id === 'anvil') return ANVILS;
  if (id === 'armorstand') return STANDS;
  if (id === 'statue') return STATUES;
  if (id === 'showcase') return [id, ...BOOK_PAGE_IDS.map(exhibitLook)];
  if (id === 'crystalcase') return [id, ...MINERAL_IDS.map(crystalLook)];
  if (id === 'saptree')
    return [id, ...Array.from({ length: SAP_TREE.holds }, (_, i) => syrupLook(i + 1))];
  return TROPHIES.includes(id) ? RANKS.map((rank) => lookOf(id, rank)) : [id];
};

/** What the player built, with a roof on every closed room. */
export class PiecesView implements View {
  private readonly stage: Stage;
  private readonly copies = new Map<Piece, Copy>();
  private readonly flocks = new Map<LookId, Copies>();
  /** Many kinds with a few of each. All walls are painted the same way, so houses in every style cost one draw call. */
  readonly things: Assortment<LookId | FarmLook | PenLook>;
  private readonly roofs = new Map<string, Roof>();
  private readonly lowWalls = new Set<string>();
  /** Squares under a closed roof, away from the doorways. */
  private readonly covered = new Set<number>();
  private version = -1;

  constructor(stage: Stage) {
    this.stage = stage;
    this.things = stage.assortment(
      new Map<LookId | FarmLook | PenLook, readonly Part[]>([
        ...PIECE_IDS.flatMap((id) => looksOf(id)).map(
          (look) => [look, pieceLook(stage.models, look).parts] as const,
        ),
        // What grows in the fields and the fences around animals cost no draw call this way.
        ...farmLooks(stage.models),
        ...penLooks(),
      ]),
    );
    this.sync();
    sight.underRoof = ({ x, z }) => this.covered.size > 0 && this.covered.has(squareOf(x, z));
    stage.on('built', ({ piece }) => this.drop(piece));
    stage.on('pieceMoved', ({ piece }) => this.drop(piece));
    stage.on('pieceTaken', ({ piece: { x, z } }) => stage.dust({ x, y: 0.3, z }, 10));
    stage.on('storageGrown', () => {
      const { pieces, hero } = stage.game.home;
      const chest = pieces.nearest('chest', hero.position);
      if (!chest) return;
      this.wobble(chest, 0.4, (k) => 1 + 0.25 * Math.sin(k * Math.PI));
      stage.sparks.burst({ x: chest.x, y: 1.2, z: chest.z }, [palette.gold, palette.goldLight], 20);
    });
    stage.on('roomClosed', ({ room }) => {
      const [x, z] = room.squares[0]!;
      stage.sparks.burst({ x, y: 3, z }, [palette.gold, palette.goldLight], 26, { speed: 6, up: 5 });
    });
    stage.on('stationGrown', ({ station: { piece } }) => this.grow(piece));
    stage.on('anvilGrown', ({ piece }) => {
      this.grow(piece);
      const { x, z } = piece;
      stage.sparks.burst({ x, y: 1.2, z }, [palette.gold, palette.goldLight], 26, { speed: 4, up: 5 });
      stage.dust({ x, y: 0.2, z }, 10, 0.22);
    });
    stage.on('pageFull', () => this.glory('showcase'));
    stage.on('bookGrew', () => this.glory('statue'));
    stage.on('barsSaved', ({ at: { x, z }, good }) => {
      stage.sparks.burst({ x, y: 1.1, z }, [palette.gold, palette.goldLight], 16, { speed: 4, up: 4 });
      const at = stage.toScreen(x, 1.4, z);
      if (at) pops.emit('fly', { ...at, picture: good });
    });
    stage.on('gemsSpent', ({ at }) =>
      stage.sparks.burst({ x: at.x, y: 1.4, z: at.z }, [palette.gem, palette.gemLight], 20),
    );
    stage.on('forgeBlow', ({ at }) => {
      stage.shake(0.08);
      stage.sparks.burst({ x: at.x, y: 1, z: at.z }, palette.forge, 18, { speed: 5, up: 5 });
    });
  }

  update(): void {
    const { home } = this.stage.game;
    if (home.pieces.version !== this.version) this.sync();
    const { builder } = home;
    // The ghost stands in the place of what it will replace.
    const moving = builder.moving ?? (builder.active ? home.replaces(builder.id, builder.spot) : null);
    this.updateRoofs(home.hero.position, home.isPlanning);
    for (const [piece, copy] of this.copies) {
      if (piece === moving) {
        this.hide(copy);
        copy.key = '';
        continue;
      }
      if (piece.furnace) this.runFurnace(piece, copy);
      if (piece.id === 'saptree' || piece.id === 'crystalcase') this.refill(piece, copy);
      this.lowerWall(piece, copy);
      this.cover(piece, copy);
      if (piece.id === 'spiritlamp') this.shine(piece);
      if (copy.key !== piece.key) this.place(piece, copy);
    }
  }
  dispose(): void {
    for (const { mesh, material } of this.roofs.values()) {
      mesh.geometry.dispose();
      material.dispose();
    }
  }

  /** How high a wall stands now, 0 while it is being moved or falls into place. */
  heightOf(piece: Piece): number {
    const copy = this.copies.get(piece);
    return copy?.key && !copy.drop ? copy.height * copy.squash : 0;
  }
  /** The lamp that is nearest to a place, for the one real light. */
  lampNear(from: Vec2): { at: Vec2; spirit: boolean } | null {
    let best: Piece | null = null;
    for (const piece of this.copies.keys())
      if (LIGHTS[piece.id] && distance(piece, from) < (best ? distance(best, from) : reachOf(piece)))
        best = piece;
    return best && { at: lightOf(best), spirit: best.id === 'spiritlamp' };
  }

  // ---------- Keeping up with the simulation ----------

  /** How a piece looks now. */
  private lookOf({ id, suit }: Piece): LookId {
    if (suit) return standLook(suitOf(suit));
    if (id === 'statue') return statueLook(this.stage.game.player.book.stage);
    if (id === 'furnace' || id === 'anvil') return gradeLook(id, this.stage.game.home.works.levels[id]);
    const { wonFrom } = pieceInfo(id);
    return lookOf(id, wonFrom ? this.stage.game.player.hunts.rankOf(wonFrom) : 0);
  }
  /** What stands on it or in it now. */
  private onIt({ id, pot }: Piece): LookId[] {
    const { book, finds } = this.stage.game.player;
    if (id === 'showcase') return book.fullPages.map(exhibitLook);
    if (id === 'crystalcase') return MINERAL_IDS.filter((stone) => finds.minerals[stone]).map(crystalLook);
    return id === 'saptree' && pot?.n ? [syrupLook(pot.n)] : [];
  }
  /** Shows what came to lie in it or was taken out. */
  private refill(piece: Piece, copy: Copy): void {
    const looks = this.onIt(piece);
    if (looks.length === copy.onIt.length && looks.every((look, i) => look === copy.onIt[i]!.look)) return;
    for (const { look, slot } of copy.onIt) this.flock(look).remove(slot);
    copy.onIt = looks.map((look) => ({ look, slot: this.flock(look).add(0, 0, 0) }));
    copy.key = '';
  }
  private flock(id: LookId): Copies {
    let flock = this.flocks.get(id);
    if (!flock) {
      flock = this.things.of(id);
      this.flocks.set(id, flock);
    }
    return flock;
  }
  private hide(copy: Copy): void {
    for (const { look, slot } of [copy, ...copy.onIt]) this.flock(look).hide(slot);
  }
  private sync(): void {
    const { pieces } = this.stage.game.home;
    const opening = this.version < 0;
    this.version = pieces.version;
    const standing = new Set(pieces.list);
    for (const [piece, copy] of this.copies) {
      // Everything is placed again, because a floor may have come or gone under it.
      copy.key = '';
      if (standing.has(piece) && copy.look === this.lookOf(piece)) continue;
      for (const { look, slot } of [copy, ...copy.onIt]) this.flock(look).remove(slot);
      copy.dark?.();
      this.copies.delete(piece);
    }
    for (const piece of pieces.list) {
      if (this.copies.has(piece)) continue;
      const look = this.lookOf(piece);
      const slot = this.flock(look).add(0, 0, 0);
      this.copies.set(piece, {
        slot,
        look,
        key: '',
        height: 1,
        drop: 0,
        squash: 1,
        covered: false,
        onIt: this.onIt(piece).map((on) => ({ look: on, slot: this.flock(on).add(0, 0, 0) })),
        dark: null,
      });
    }
    const rooms = new Map(pieces.rooms.map((r) => [r.key, styleOf(r, pieces.list)]));
    const seen = new Map<string, number>();
    for (const [key, { mesh, material, style, seen: before }] of this.roofs) {
      if (rooms.get(key) === style) continue;
      // The same house with other tiles.
      if (rooms.has(key)) seen.set(key, before);
      this.stage.root.remove(mesh);
      mesh.geometry.dispose();
      material.dispose();
      this.roofs.delete(key);
    }
    for (const room of pieces.rooms)
      if (!this.roofs.has(room.key))
        this.addRoof(room, rooms.get(room.key)!, opening ? 1 : (seen.get(room.key) ?? null));
    // A wall may have become a doorway.
    for (const r of this.roofs.values()) r.dark = this.darkIn(r.room);
  }
  private place(piece: Piece, copy: Copy): void {
    const { stage } = this;
    const { size } = pieceLook(stage.models, copy.look);
    const onFloor =
      pieceInfo(piece.id).kind === 'thing' && stage.game.home.pieces.at(`f${piece.x},${piece.z}`);
    const y = (onFloor ? FLOOR_THICKNESS : 0) + copy.drop;
    const turn = (piece.turn * Math.PI) / 2;
    const height = size * copy.height * copy.squash;
    // Fields are drawn as a whole, see `FieldsView`.
    if (piece.id === 'field' || copy.covered) this.hide(copy);
    else
      for (const { look, slot } of [copy, ...copy.onIt])
        this.flock(look).set(slot, piece.x, y, piece.z, turn, size, height);
    if (copy.key === piece.key) return;
    copy.key = piece.key;
    const light = LIGHTS[piece.id];
    if (!light) return;
    copy.dark?.();
    copy.dark = stage.halo({ ...lightOf(piece), y: light.y }, light.color ?? palette.lamp, light.size);
  }

  /** A full page puts something on every cabinet, and a quarter of the book makes the statue better. */
  private glory(id: PieceId): void {
    const { player, home } = this.stage.game;
    for (const [piece, copy] of [...this.copies]) {
      if (piece.id !== id) continue;
      if (id === 'showcase' && copy.onIt.length === player.book.fullPages.length) continue;
      for (const { look, slot } of [copy, ...copy.onIt]) this.flock(look).remove(slot);
      this.copies.delete(piece);
      this.grow(piece);
      if (distance(piece, home.hero.position) > SEEN_FROM) continue;
      const { x, z } = piece;
      this.stage.sparks.burst({ x, y: 1.8, z }, [palette.gold, palette.goldLight], 26, { speed: 4, up: 5 });
    }
  }

  // ---------- Movement ----------

  /** Every one of its kind grows with it. */
  private grow(piece: Piece | null): void {
    this.sync();
    if (piece) this.wobble(piece, 0.5, (k) => 1 + 0.22 * Math.sin(k * Math.PI));
  }
  /** Falls into place and bounces a little. */
  private drop(piece: Piece): void {
    this.sync();
    if (piece.id === 'field') return this.dig(piece);
    this.wobble(piece, 0.42, (k, copy) => {
      copy.drop = k < 0.45 ? 2.2 * (1 - (k / 0.45) ** 2) : 0;
      return k > 0.45 ? 1 - Math.sin(((k - 0.45) / 0.55) * Math.PI * 2) * (1 - k) * 0.35 : 1;
    });
    this.stage.after(0.17, () => {
      this.stage.shake(0.07);
      this.stage.dust({ x: piece.x, y: 0.2, z: piece.z }, 10, 0.22);
    });
  }
  /** Earth comes up from the ground. */
  private dig(piece: Piece): void {
    this.wobble(piece, 0.42, (k) => 0.45 + 0.55 * k + Math.sin(k * Math.PI) * 0.4);
    this.stage.dust({ x: piece.x, y: 0.2, z: piece.z }, 10, 0.22);
  }
  private wobble(piece: Piece, length: number, squash: (k: number, copy: Copy) => number): void {
    this.stage.tween(length, (k) => {
      const copy = this.copies.get(piece);
      if (!copy) return;
      copy.squash = squash(k, copy);
      this.place(piece, copy);
    });
  }
  /** Furniture under a closed roof is not drawn. The floor stays, because it shows in the doorway. */
  private cover(piece: Piece, copy: Copy): void {
    if (pieceInfo(piece.id).kind !== 'thing') return;
    const covered = this.covered.size > 0 && this.covered.has(squareOf(piece.x, piece.z));
    if (covered === copy.covered) return;
    copy.covered = covered;
    this.place(piece, copy);
  }
  private lowerWall(piece: Piece, copy: Copy): void {
    const { kind } = pieceInfo(piece.id);
    if (kind !== 'edge' && kind !== 'hung') return;
    // What hangs on a wall sinks with it.
    const goal = this.lowWalls.has(kind === 'hung' ? `e${piece.key.slice(1)}` : piece.key) ? LOW_WALL : 1;
    if (copy.height === goal) return;
    copy.height += (goal - copy.height) * smooth(9);
    if (Math.abs(copy.height - goal) < 0.004) copy.height = goal;
    this.place(piece, copy);
  }

  /** Sparks of spirit light rise around its lantern. */
  private shine({ x, z }: Piece): void {
    if (!now(5 * this.stage.glow)) return;
    this.stage.sparks.add(
      { x: x + random(-0.5, 0.5), y: 1.6 + random(0, 1), z: z + random(-0.5, 0.5) },
      palette.captains.whisper.glow,
      {
        velocity: [random(-0.2, 0.2), random(0.3, 0.8), random(-0.2, 0.2)],
        size: 0.1,
        life: 1.4,
      },
    );
  }
  private runFurnace(piece: Piece, copy: Copy): void {
    const { stage } = this;
    const { queue } = piece.furnace!;
    const { x, z } = piece;
    const burning = queue.length > 0;
    if (burning !== (copy.dark !== null)) {
      copy.dark?.();
      copy.dark = burning ? stage.halo({ x: x + 0.3, y: 0.8, z: z + 0.3 }, palette.furnace, 4, true) : null;
    }
    if (!burning) return;
    copy.squash = 1 + Math.sin(frame.time * 11) * 0.012;
    this.place(piece, copy);
    if (now(9))
      stage.chips.burst({ x, y: 2.7, z }, palette.smoke, 1, {
        speed: 0.5,
        up: 2.2,
        size: 0.24,
        gravity: -1,
        life: 1.2,
      });
    if (now(10))
      stage.sparks.add({ x, y: 2.7, z }, palette.fire, {
        velocity: [random(-0.5, 0.5), random(1, 2.4), random(-0.5, 0.5)],
        size: 0.16,
        life: 0.9,
      });
  }

  // ---------- Roofs ----------

  /** `seen` is how solid it is. A new one is null, and comes down from above. */
  private addRoof(room: Room, style: StyleId, seen: number | null): void {
    const mesh = roof(room.squares, style);
    this.roofs.set(room.key, {
      room,
      style,
      mesh,
      material: mesh.material,
      seen: seen ?? 0,
      dark: new Set(),
    });
    const [x, z] = room.squares[0]!;
    this.stage.standAt({ x, z }, mesh);
    if (seen !== null) return;
    this.stage.tween(0.7, (k) => (mesh.position.y = 5 * (1 - k) ** 3));
  }
  /**
   * The camera looks into a house only through the doorways on its two near sides. It looks down steeply and from the
   * corner, so it sees the floor behind the doorway and a bit of the square next to it. The rest of the room is dark.
   */
  private darkIn({ squares }: Room): ReadonlySet<number> {
    const { pieces } = this.stage.game.home;
    const dark = new Set(squares.map(([x, z]) => squareOf(x, z)));
    for (const [x, z] of squares)
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
      ] as const) {
        const edge = pieces.at(`e${x + dx},${z + dz}`);
        if (edge && roleOf(edge.id) !== 'door') continue;
        dark.delete(squareOf(x, z));
        dark.delete(squareOf(x - CELL * dz, z - CELL * dx));
      }
    return dark;
  }
  /** Roofs lift and the near walls sink when the hero is inside, and roofs vanish while building. */
  private updateRoofs(hero: Vec2, building: boolean): void {
    this.lowWalls.clear();
    this.covered.clear();
    // The title screen and scenes look at a house from other sides.
    const { x: toX, z: toZ } = this.stage.camera.getWorldDirection(looking);
    const fromCorner = toX < 0 && Math.abs(toX - toZ) < 0.02;
    for (const r of this.roofs.values()) {
      const inside = inRoom(r.room, hero);
      const goal = building || inside ? 0 : hidesBehind(r.room, hero) ? 0.3 : 1;
      r.seen += (goal - r.seen) * smooth(9);
      r.material.opacity = clamp(r.seen, 0, 1);
      r.material.depthWrite = r.seen > 0.9;
      r.mesh.visible = r.seen > 0.02;
      r.mesh.castShadow = r.seen > 0.5;
      if (fromCorner && r.seen > CLOSED) for (const at of r.dark) this.covered.add(at);
      if (!inside) continue;
      for (const [x, z] of r.room.squares) {
        this.lowWalls.add(`e${x + 1},${z}`);
        this.lowWalls.add(`e${x},${z + 1}`);
      }
    }
  }
}

/** The number of the square of the building grid around a place. */
const squareOf = (x: number, z: number) => (Math.floor(x / CELL) + 4096) * 8192 + Math.floor(z / CELL) + 4096;
const reachOf = ({ id }: Piece) => (id === 'spiritlamp' ? SPIRIT_REACH : LAMP_REACH);
/** A lantern hangs beside its post. */
function lightOf({ id, x, z, turn }: Piece): Vec2 {
  const angle = (turn * Math.PI) / 2;
  const { side } = LIGHTS[id]!;
  return { x: x + Math.sin(angle) * side, z: z + Math.cos(angle) * side };
}
/** Whether a house stands between the camera and the hero. */
const hidesBehind = (room: Room, hero: Vec2) =>
  room.squares.some(([x, z]) => {
    const dx = x - hero.x;
    const dz = z - hero.z;
    const inFront = (dx + dz) * Math.SQRT1_2;
    return inFront > 0.4 && inFront < 5 && Math.abs(dx - dz) * Math.SQRT1_2 < 2;
  });
