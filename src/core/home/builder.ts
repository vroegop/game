import { entries, GOODS, pieceInfo, PIECES, type PieceId } from '../data';
import { clamp, distance, type Vec2 } from '../math';
import { follow, snap, swing, type Spot } from '../rules/grid';
import { PLAYER, type HomeSim } from './home';
import type { Piece } from './pieces';

/** How far the ghost can go from the player, to each side. */
const FIELD = 27;
/** Building one of these ends build mode, because there is something to do with it now. */
const STATIONS: readonly PieceId[] = ['chest', 'furnace', 'anvil', 'bed'];

/**
 * Build mode: a see-through piece that the player drags into place, turns and confirms.
 * Tapping something that was built picks it up, to move it or take it back.
 */
export class Builder {
  active = false;
  id: PieceId = 'wall';
  /** Where the piece would stand. */
  spot: Spot = snap('edge', 0, 0, 0);
  /** The built piece that is being moved, if any. */
  moving: Piece | null = null;
  /** Why the piece cannot go here, or an empty string. */
  problem = '';
  /** Why the piece cannot be paid, or an empty string. */
  shortage = '';
  /** The finger moves this. The spot is the nearest place on the grid. */
  private readonly loose: Vec2 = { x: 0, z: 0 };
  private turn = 0;
  private last: Spot | null = null;
  private before: PieceId = 'wall';
  private readonly home: HomeSim;

  constructor(home: HomeSim) {
    this.home = home;
  }

  get kind() {
    return pieceInfo(this.id).kind;
  }
  get canTurn(): boolean {
    return this.kind === 'edge' || this.kind === 'thing';
  }
  get canPlace(): boolean {
    return !this.problem && !this.shortage;
  }
  /** Who would live here and how many trees they would have, or null when it is not a bed for a helper. */
  get helperBed(): { name: string; trees: number } | null {
    if (this.id !== 'bed') return null;
    const { pieces, helpers, strangers } = this.home;
    const { moving } = this;
    const owner = moving?.owner;
    const who =
      moving || !pieces.bedOf(PLAYER)
        ? helpers.find((helper) => helper.owner === owner)
        : strangers.promised[0];
    return who ? { name: who.name, trees: this.home.treesNear(this.spot).length } : null;
  }
  /** Chests are for one only. */
  offers(id: PieceId): boolean {
    return id !== 'chest' || !this.home.player.stock.hasChest;
  }

  open(wanted: PieceId | null): void {
    if (this.active) return;
    const { position, heading } = this.home.hero;
    this.active = true;
    this.loose.x = position.x + Math.sin(heading) * 2.4;
    this.loose.z = position.z + Math.cos(heading) * 2.4;
    this.last = null;
    this.turn = 0;
    this.choose([wanted, this.id, 'wall' as const].find((id) => id && this.offers(id))!);
  }
  close(): void {
    if (!this.active) return;
    this.cancel();
    this.active = false;
    this.home.builderClosed();
    this.changed();
  }

  choose(id: PieceId): void {
    this.cancel();
    if (this.kind !== pieceInfo(id).kind) this.last = null;
    this.id = id;
    this.reset();
  }

  /** Drag anywhere: the piece moves along with the finger, wherever the finger is. */
  drag(dx: number, dz: number): void {
    const { x, z } = this.home.hero.position;
    this.loose.x = clamp(this.loose.x + dx, x - FIELD, x + FIELD);
    this.loose.z = clamp(this.loose.z + dz, z - FIELD, z + FIELD);
    this.aim();
  }
  tap(at: Vec2): void {
    const hit = this.pieceAt(at);
    if (hit && hit !== this.moving) return this.grab(hit);
    this.loose.x = at.x;
    this.loose.z = at.z;
    this.aim();
  }
  rotate(): void {
    if (!this.canTurn) return;
    if (this.kind === 'edge') {
      this.spot = swing(
        this.spot,
        this.home.pieces.walls.filter((w) => w !== this.moving),
      );
      this.turn = this.spot.turn;
      this.loose.x = this.spot.x;
      this.loose.z = this.spot.z;
    } else {
      this.turn = (this.turn + 1) % 4;
      this.spot = snap(this.kind, this.loose.x, this.loose.z, this.turn);
    }
    this.check();
  }

  confirm(): void {
    if (!this.active || !this.canPlace) return;
    const { home, spot, kind, moving } = this;
    if (moving) {
      this.moving = null;
      home.movePiece(moving, spot);
      this.id = this.before;
      this.reset();
      return;
    }
    if (!home.build(this.id, spot)) return;
    if (STATIONS.includes(this.id)) return this.close();
    if (kind === 'seed') {
      this.loose.x = spot.x + 1.5;
      this.loose.z = spot.z;
      this.spot = snap(kind, this.loose.x, this.loose.z, 0);
    } else {
      this.spot = follow(kind, spot, this.last, home.pieces.keys);
      this.turn = this.spot.turn;
      this.loose.x = this.spot.x;
      this.loose.z = this.spot.z;
    }
    this.last = spot;
    this.check();
  }

  /** Puts a piece that was picked up back where it stood. */
  cancel(): void {
    if (!this.moving) return;
    this.moving = null;
    this.id = this.before;
    this.reset();
  }
  /** Takes the picked-up piece apart. Returns why that is not possible, or an empty string. */
  takeBack(): string {
    if (!this.moving) return '';
    const problem = this.home.takePiece(this.moving);
    if (!problem) this.cancel();
    return problem;
  }

  /** The stock changed or something was built: look again whether this piece can go here. */
  check(): void {
    const { stock } = this.home.player;
    this.problem = this.home.problemWith(this.id, this.spot, this.moving);
    this.shortage = '';
    if (!this.moving) {
      const [short] = entries(stock.missing(pieceInfo(this.id).cost));
      if (short) this.shortage = `Needs ${short[1]} more ${GOODS[short[0]].name.toLowerCase()}`;
      if (this.id === 'seed' && !stock.seeds) this.shortage = 'No seeds left. Trees drop them now and then';
    }
    this.changed();
  }

  private grab(piece: Piece): void {
    this.cancel();
    this.before = this.id;
    this.id = piece.id;
    this.moving = piece;
    this.turn = piece.turn;
    this.loose.x = piece.x;
    this.loose.z = piece.z;
    this.reset();
  }
  private reset(): void {
    if (this.kind === 'edge') this.turn %= 2;
    this.spot = snap(this.kind, this.loose.x, this.loose.z, this.turn);
    this.check();
  }
  private aim(): void {
    const spot = snap(this.kind, this.loose.x, this.loose.z, this.turn);
    if (spot.key === this.spot.key) return;
    this.spot = spot;
    this.home.events.emit('ghostMoved', undefined);
    this.check();
  }

  /** What was built under a finger. Furniture goes before walls, and walls before floors. */
  private pieceAt(at: Vec2): Piece | null {
    let best: Piece | null = null;
    let lowest = Infinity;
    for (const p of this.home.pieces.list) {
      const dx = Math.abs(at.x - p.x);
      const dz = Math.abs(at.z - p.z);
      const off = Math.max(dx, dz);
      const { kind } = PIECES[p.id];
      let score = Infinity;
      if (kind === 'thing' && off < 0.85) score = off;
      if (kind === 'edge' && (p.turn ? dz : dx) < 0.95 && (p.turn ? dx : dz) < 0.42)
        score = 1 + (p.turn ? dx : dz);
      // Floors lie under everything, so they only answer while the player is laying floors.
      if (kind === 'floor' && off < 0.75 && this.kind === 'floor') score = 3 + distance(at, p);
      if (score >= lowest) continue;
      lowest = score;
      best = p;
    }
    return best;
  }
  private changed(): void {
    this.home.events.emit('changed', undefined);
  }
}
