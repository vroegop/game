import {
  cardOf,
  entries,
  FIRST_PIECES,
  GOODS,
  PART_IDS,
  pieceInfo,
  PIECES,
  RARE_PIECES,
  restyles,
  roleOf,
  STYLED,
  CATCH_TROPHIES,
  TROPHIES,
  type PieceId,
  type SuitId,
} from '../data';
import { clamp, distance, type Vec2 } from '../math';
import { follow, hungOn, inRoom, snap, swing, type Spot } from '../rules/grid';
import { suitOf } from '../rules/items';
import { stateOf } from '../rules/houses';
import { BuildMenu, STATIONS } from './buildMenu';
import { isBarn } from './livestock';
import type { Camp } from './camps';
import type { HomeSim } from './home';
import type { Piece } from './pieces';

/** How far the ghost can go from the player, to each side. A house can be planned from this far. */
export const FIELD = 27;
/** What the ground says to the piece in hand. `taken`: another piece stands there. `outside`: no campfire allows it. */
export type Footing = 'free' | 'taken' | 'blocked' | 'outside';
/** Someone this far from the ground of a camp probably wants to start a new one. */
const IN_THE_WILD = 6;

/** How far the ghost jumps to the next part of a house that gets another style. */
const REPAINT_REACH = 7;

/** How far a piece looks for open ground when build mode opens, in steps of a square. */
const AROUND = [-10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10];

/** How far behind a wall the ground lies that a trophy covers on the screen. */
const BEHIND = 0.6;
/** From this close a trophy jumps to a wall. */
const HOOK_REACH = 3;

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
  /** What the player chose for the next armour stand. */
  private chosenSuit: SuitId | null = null;
  /** What there is to choose from, and in what order. */
  readonly menu: BuildMenu;
  private readonly home: HomeSim;

  constructor(home: HomeSim, known: readonly PieceId[] | null) {
    this.home = home;
    this.menu = new BuildMenu(home, this, known);
  }

  get kind() {
    return pieceInfo(this.id).kind;
  }
  get canTurn(): boolean {
    return this.kind === 'edge' || this.kind === 'thing' || this.kind === 'plan';
  }
  get canPlace(): boolean {
    return !this.problem && !this.shortage;
  }
  /** Whether there is something in hand that stands already, and that can go away again. */
  get canTakeBack(): boolean {
    return !!this.moving || (this.id === 'house' && !!this.home.plan.at);
  }
  /** Who would live here and how many trees they would have, or null when it is not a bed for a helper. */
  get helperBed(): { name: string; trees: number } | null {
    if (this.id !== 'bed') return null;
    const { helpers, strangers, camps } = this.home;
    const { moving } = this;
    const who = moving
      ? helpers.find((helper) => helper.owner === moving.owner)
      : camps.at(this.spot)?.bed && strangers.promised[0];
    return who ? { name: who.name, trees: this.home.treesNear(this.spot).length } : null;
  }
  /** The suit on the stand in hand: the one that was chosen, or the best in the gear chest. */
  get suit(): SuitId | null {
    if (this.moving?.suit) return suitOf(this.moving.suit);
    const { suits } = this.home.player.items;
    return this.chosenSuit && suits.includes(this.chosenSuit) ? this.chosenSuit : (suits[0] ?? null);
  }
  /** Opens build mode with a stand for a suit in the gear chest. */
  showSuit(suit: SuitId): void {
    this.chosenSuit = suit;
    this.open('armorstand');
    this.choose('armorstand');
    this.startInHouse();
  }
  /** The camp whose ground is closest to the hero. */
  get camp(): Camp {
    return this.home.camps.nearest(this.home.hero.position);
  }
  /**
   * On the first day only a house shows, then what is useful, and after the first night all the rest.
   * What is in hand always shows, such as a campfire far from every camp.
   */
  private isForLater(id: PieceId): boolean {
    if (!this.home.player.quests.firstDay || id === this.id) return false;
    if (this.home.ownBed) return !!pieceInfo(id).comfort || STYLED.includes(id);
    return !FIRST_PIECES.includes(id);
  }
  /** One chest, furnace and anvil are enough for a camp, and what comes from the Wildlands shows once the player has been there. */
  offers(id: PieceId): boolean {
    if (this.isForLater(id)) return false;
    const { hunts, stock } = this.home.player;
    const { wonFrom, caught, cost, giftOf, outdoors } = pieceInfo(id);
    if (caught) return !!this.home.player.fish[caught] && !this.home.pieces.has(id);
    if (outdoors && !this.home.player.gear.hoe) return false;
    if (wonFrom) return !!hunts.rankOf(wonFrom) && !this.home.pieces.has(id);
    // Neighbours who live here show what they could teach.
    if (giftOf && !this.home.folk.neighbor(giftOf)) return false;
    if (id === 'greatchest' && stock.great) return false;
    // Its armour comes out of the gear chest.
    if (id === 'armorstand') return this.suit !== null;
    if (id === 'gearchest') return this.home.player.quests.did('forge');
    if (RARE_PIECES.includes(id))
      return hunts.known.length > 0 || PART_IDS.some((part) => cost[part] && stock.count(part));
    const { camps, hero } = this.home;
    return !camps.isFull(this.camp, id) || !camps.at(hero.position);
  }
  /**
   * Whether the piece in hand could stand at a point of the grid. Squares lie at odd numbers, and
   * the sides of squares between them, where one number is even.
   */
  footing(x: number, z: number): Footing {
    const { kind, home, id, moving } = this;
    // What hangs on walls says nothing about the ground.
    if (kind === 'hung') return 'free';
    const [oddX, oddZ] = [x % 2 !== 0, z % 2 !== 0];
    // A house only fits where all of its walls do.
    const onSides = kind === 'edge' || kind === 'plan';
    const fits = kind === 'seed' || (onSides ? oddX !== oddZ : oddX && oddZ);
    if (!fits) return 'free';
    const at = snap(onSides ? 'edge' : kind, x, z, onSides && oddZ ? 1 : 0);
    const same = home.pieces.at(at.key);
    if (same) return same === moving || (!moving && restyles(id, same.id)) ? 'free' : 'taken';
    if (!home.camps.allows(id, at)) return 'outside';
    const problem = kind === 'plan' ? home.problemOnSite('wall', at) : home.problemWith(id, at, moving);
    return problem ? 'blocked' : 'free';
  }

  open(wanted: PieceId | null): void {
    if (this.active) return;
    const { position, heading } = this.home.hero;
    this.active = true;
    this.loose.x = position.x + Math.sin(heading) * 2.4;
    this.loose.z = position.z + Math.cos(heading) * 2.4;
    this.last = null;
    this.turn = 0;
    this.menu.arrange(wanted);
    const first = this.firstChoice(wanted);
    this.inStyle(first === wanted ? first : this.menu.pieceOf(cardOf(first)));
    this.startWhereItFits();
  }
  /** A bed starts in the house that needs one, and the rest on the nearest open ground. */
  private startWhereItFits(): void {
    const { home, id, kind, loose } = this;
    if (kind === 'hung') return this.startOnWall();
    if (kind !== 'thing' || id === 'campfire') return;
    const { rooms, list } = home.pieces;
    const { wantedRoom } = home.guide;
    // What a neighbour wants belongs in the house that is meant for them.
    const forThem = wantedRoom && home.guide.wantedPiece() === id ? [wantedRoom] : [];
    const empty = id === 'bed' ? rooms.filter((room) => stateOf(room, list) === 'empty') : [];
    const inside = (forThem.length ? forThem : empty)
      .flatMap(({ squares }) => squares.map(([x, z]) => ({ x, z })))
      .filter((at) => distance(at, home.hero.position) < FIELD);
    if (!inside.length && !this.problem) return;
    const around = AROUND.flatMap((dx) => AROUND.map((dz) => ({ x: loose.x + dx, z: loose.z + dz })));
    const byDistance = (a: Vec2, b: Vec2) => distance(a, loose) - distance(b, loose);
    const at = [...inside.sort(byDistance), ...around.sort(byDistance)].find(
      ({ x, z }) => !home.problemWith(id, snap(kind, x, z, this.turn)),
    );
    if (!at) return;
    loose.x = at.x;
    loose.z = at.z;
    this.aim();
  }
  /** A trophy starts on a free wall in the player's own house. */
  private startOnWall(): void {
    const { home, loose, id } = this;
    const bed = home.ownBed;
    const room = bed && home.pieces.rooms.find((r) => inRoom(r, bed));
    const free = home.pieces.walls
      .map(hungOn)
      .filter((at) => !home.problemWith(id, at, this.moving))
      .sort((a, b) => distance(a, loose) - distance(b, loose));
    const at = free.find((spot) => room && inRoom(room, spot)) ?? free[0];
    if (!at) return;
    loose.x = at.x;
    loose.z = at.z;
    this.reset();
  }
  private firstChoice(wanted: PieceId | null): PieceId {
    const { camp, home } = this;
    if (wanted === 'house' && distance(camp, home.hero.position) < FIELD) return wanted;
    if (distance(camp, home.hero.position) > camp.radius + IN_THE_WILD)
      return wanted === 'seed' ? wanted : 'campfire';
    const fits = (id: PieceId) => this.offers(id) && home.camps.allows(id, camp);
    return [wanted, this.id].find((id) => id && id !== 'campfire' && fits(id)) ?? 'wall';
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
    this.menu.chosen(id);
    if (id === 'house') this.startPlan();
    this.reset();
    if (this.kind === 'hung') this.startOnWall();
    this.startOnOld();
  }
  /** Takes the piece of a card in the menu. A part of a house comes in the style that is in use. */
  pick(card: PieceId): void {
    this.inStyle(this.menu.pieceOf(card));
    this.startInHouse();
  }
  /** Chooses what the menu suggests. Only the player changes the style. */
  private inStyle(id: PieceId): void {
    const { style } = this.menu;
    this.choose(id);
    this.menu.style = style;
  }
  /** Furniture goes to where it gives comfort, until the house has one of its kind. */
  private startInHouse(): void {
    const { home, id, kind, loose } = this;
    const { room, furniture } = home.night;
    if (kind !== 'thing' || !pieceInfo(id).comfort || !room || furniture.includes(id)) return;
    if (inRoom(room, this.spot) && !this.problem) return;
    const [at] = room.squares
      .map(([x, z]) => ({ x, z }))
      .filter(
        (p) =>
          distance(p, home.hero.position) < FIELD && !home.problemWith(id, snap(kind, p.x, p.z, this.turn)),
      )
      .sort((a, b) => distance(a, loose) - distance(b, loose));
    if (!at) return;
    loose.x = at.x;
    loose.z = at.z;
    this.reset();
  }
  /** Whether another one like the piece that was picked up can be built. */
  get canCopy(): boolean {
    const { moving, home, kind } = this;
    return !!moving && kind !== 'hung' && this.offers(moving.id) && !home.lockOn(moving.id);
  }
  /** Puts the piece that was picked up back, and starts another one like it on the next free place. */
  copy(): void {
    const { moving } = this;
    if (!moving || !this.canCopy) return;
    const { id, x, z, turn, key } = moving;
    this.choose(id);
    const next = follow(this.kind, { x, z, turn, key }, null, this.home.pieces.keys);
    this.turn = next.turn;
    this.loose.x = next.x;
    this.loose.z = next.z;
    this.reset();
  }
  /** Something better starts over the old piece that it can take the place of. */
  private startOnOld(): void {
    const { loose, home } = this;
    if (!pieceInfo(this.id).betterThan) return;
    const [old] = home.pieces.list
      .filter((p) => restyles(this.id, p.id) && distance(p, home.hero.position) < FIELD)
      .sort((a, b) => distance(a, loose) - distance(b, loose));
    if (!old) return;
    loose.x = old.x;
    loose.z = old.z;
    this.turn = old.turn;
    this.reset();
  }
  /** The house starts where it was planned before, or on the nearest open ground. */
  private startPlan(): void {
    const { plan } = this.home;
    const at = plan.at ?? plan.findSpot(this.loose);
    if (!at) return;
    this.loose.x = at.x;
    this.loose.z = at.z;
    this.turn = at.turn;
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
    if (hit && !this.moving && restyles(this.id, hit.id)) this.turn = hit.turn;
    else if (hit && this.kind === 'hung' && roleOf(hit.id) === 'wall') return this.hangOn(hit);
    else if (hit && hit !== this.moving) return this.grab(hit);
    this.loose.x = at.x;
    this.loose.z = at.z;
    this.aim();
  }
  private hangOn(wall: Piece): void {
    const at = hungOn(wall);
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
    if (this.id === 'house') {
      home.plan.place(spot);
      this.id = 'wall';
      return this.close();
    }
    const old = home.replaces(this.id, spot);
    if (!home.build(this.id, spot)) return;
    if (old && roleOf(this.id) && this.aimAtOld(spot)) return;
    if (STATIONS.includes(this.id)) return this.close();
    const built = home.pieces.at(spot.key);
    if (built && isBarn(built)) {
      // Their fence stands already, and now the player gives it its shape.
      this.close();
      return home.pens.open(built);
    }
    if (kind === 'hung') return this.hangNext();
    // A house comes next.
    if (this.id === 'campfire') return this.choose('wall');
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
    if (this.id === 'house') {
      this.home.plan.remove();
      this.check();
    }
    if (!this.moving) return '';
    const problem = this.home.takePiece(this.moving);
    if (!problem) this.cancel();
    return problem;
  }

  /** The stock changed or something was built: look again whether this piece can go here. */
  check(): void {
    const { stock } = this.home.player;
    this.problem =
      (!this.moving && this.home.lockOn(this.id)) ||
      this.home.problemWith(this.id, this.spot, this.moving) ||
      this.home.pens.problemForHome(this.id, this.spot, this.moving);
    this.shortage = '';
    if (!this.moving) {
      const [short] = entries(stock.missing(this.home.saleOf(this.id).cost));
      // Wood for a house comes later, a load at a time.
      if (short && this.id !== 'house')
        this.shortage = `Needs ${short[1]} more ${GOODS[short[0]].name.toLowerCase()}`;
      if (this.kind === 'seed' && !stock.seeds) this.shortage = 'No seeds left. Trees drop them now and then';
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
    this.spot = this.snapped();
    this.check();
  }
  private snapped(): Spot {
    const { loose, kind } = this;
    if (kind === 'hung') {
      const near = this.home.pieces.walls
        .filter((wall) => roleOf(wall.id) === 'wall' && distance(wall, loose) < HOOK_REACH)
        .sort((a, b) => distance(a, loose) - distance(b, loose))[0];
      if (near) return hungOn(near);
    }
    return snap(kind, loose.x, loose.z, this.turn);
  }
  private aim(): void {
    const spot = this.snapped();
    if (spot.key === this.spot.key) return;
    this.spot = spot;
    this.home.events.emit('ghostMoved', undefined);
    this.check();
  }

  /** After a trophy comes the next one, if there is any. */
  private hangNext(): void {
    const next = [...TROPHIES, ...CATCH_TROPHIES].find((id) => id !== this.id && this.offers(id));
    if (next) this.choose(next);
    else this.close();
  }
  /** After one part of a house in a new style comes the next one that is still in another. */
  private aimAtOld(from: Vec2): boolean {
    let next: Piece | null = null;
    for (const p of this.home.pieces.list) {
      if (!restyles(this.id, p.id) || distance(p, from) > REPAINT_REACH) continue;
      if (!next || distance(p, from) < distance(next, from)) next = p;
    }
    if (!next) return false;
    this.turn = next.turn;
    this.loose.x = next.x;
    this.loose.z = next.z;
    this.reset();
    return true;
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
      // On the screen a trophy is above the ground behind its wall.
      if (kind === 'hung' && distance(at, { x: p.x - BEHIND, z: p.z - BEHIND }) < 0.75) score = 0;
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
