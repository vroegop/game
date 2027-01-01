import {
  DEEP_MINE,
  entries,
  FOLK_IDS,
  HELPER_IDS,
  isStone,
  LARGEST_STONE,
  layerFrom,
  layerInfo,
  LAYERS,
  MINE_UPGRADE_IDS,
  mineUpgrade,
  STONE_IDS,
  stonesIn,
  type GoodId,
  type Goods,
  type HelperId,
  type MinerId,
  type MineUpgradeId,
  type SetStone,
  type StoneId,
  type StoneSize,
} from '../data';
import type { Vec2 } from '../math';
import { Rng } from '../rng';
import type { JewelAt } from '../rules/items';
import type { Helper } from './helpers';
import type { HomeSim, Offer } from './home';
import { LANDMARK_SPOTS } from './layout';

export interface MineState {
  /** Metres below the ground. */
  depth: number;
  /** Layers that are open, and the one where the crew digs. */
  open: number;
  at: number;
  /** Who works there, the first one longest. */
  crew: MinerId[];
  /** What they dug up since the player emptied the cart. */
  cart: Goods;
  /** How far the next piece is, 0 to 1. */
  part: number;
  /** Pieces that ever came up. Each has luck of its own, so closing the game changes nothing. */
  dug: number;
  levels: Record<MineUpgradeId, number>;
  /** Seconds that the food in the basket lasts. */
  lunch: number;
  /** Blows that the wall still takes, once the props are there. */
  wall: number | null;
}
export const newMine = (): MineState => ({
  depth: 0,
  open: 1,
  at: 0,
  crew: [],
  cart: {},
  // The first piece is there before the player is out of sight.
  part: 1 - DEEP_MINE.first,
  dug: 0,
  levels: { picks: 0, cart: 0, lamps: 0, lift: 0 },
  lunch: 0,
  wall: null,
});
/** What the crew did while the game was closed. */
export interface MineReport {
  metres: number;
  pieces: number;
  stones: number;
  /** The cart is full, or a wall is in the way. */
  isFull: boolean;
  atWall: boolean;
}

const { x, z, turn } = LANDMARK_SPOTS.mine;
/** A place at the mine: paces to the right, seen from the front, and out of the mouth. */
export const atMine = (right: number, out: number): Vec2 => ({
  x: x + Math.cos(turn) * right + Math.sin(turn) * out,
  z: z - Math.sin(turn) * right + Math.cos(turn) * out,
});
/** Where the cart stands on the rails. */
export const CART = atMine(0, 4);
const SEED = 7919;
const DONE = 1e-6;

/**
 * The shaft below the lost mine. People who live with the player dig there, also while the game is closed, until the
 * cart is full. Nothing down there can go wrong: it waits for the player, who breaks the walls and chooses what gets better.
 */
export class DeepMine {
  /** Goes up when the cart or the crew changes, for the renderer. */
  version = 0;
  working = false;
  private readonly home: HomeSim;
  private readonly state: MineState;

  constructor(home: HomeSim, state: MineState) {
    this.home = home;
    this.state = copyOf(state);
  }
  save(): MineState {
    return copyOf(this.state);
  }

  // ---------- How it is ----------

  get isOpen(): boolean {
    return this.home.repairs.isDone('mine');
  }
  get depth(): number {
    return this.state.depth;
  }
  /** Layers that the player opened. */
  get open(): number {
    return this.state.open;
  }
  get at(): number {
    return this.state.at;
  }
  get cart(): Readonly<Goods> {
    return this.state.cart;
  }
  get dug(): number {
    return this.state.dug;
  }
  levelOf(id: MineUpgradeId): number {
    return this.state.levels[id];
  }
  private valueOf(id: MineUpgradeId): number {
    return mineUpgrade(id).values[this.state.levels[id]]!;
  }
  /** Pieces that fit in the cart. Precious stones always do. */
  get holds(): number {
    return this.valueOf('cart');
  }
  get places(): number {
    return this.valueOf('lift');
  }
  /** Pieces in the cart, without the stones. */
  get load(): number {
    return entries(this.cart).reduce((sum, [good, n]) => sum + (isStone(good) ? 0 : n), 0);
  }
  get stones(): number {
    return entries(this.cart).reduce((sum, [good, n]) => sum + (isStone(good) ? n : 0), 0);
  }
  get isFull(): boolean {
    return this.load >= this.holds;
  }
  /** The crew stands before the wall to the next layer. They go on with what lies there. */
  get atWall(): boolean {
    return this.depth >= layerInfo(this.open - 1).to - DONE;
  }
  get lunch(): number {
    return this.state.lunch;
  }

  // ---------- The crew ----------

  /** Who can go down: everyone who lives on this island. */
  get people(): MinerId[] {
    const { helpers, folk } = this.home;
    return [
      ...HELPER_IDS.filter((id) => helpers.some((h) => h.id === id && h.land === 'home')),
      ...FOLK_IDS.filter((id) => folk.neighbor(id)),
    ];
  }
  /** Whoever moved away is not there, and comes back with their bed. */
  get crew(): MinerId[] {
    if (!this.state.crew.length || !this.isOpen) return [];
    const { people } = this;
    return this.state.crew.filter((id) => people.includes(id));
  }
  has(id: MinerId): boolean {
    return this.state.crew.includes(id) && this.crew.includes(id);
  }
  /** Sends someone down, or back up. Without a free place they take over from who is there longest. */
  send(id: MinerId): void {
    const { state, home } = this;
    if (!this.isOpen || !this.people.includes(id)) return;
    const isIn = state.crew.includes(id);
    state.crew = isIn ? state.crew.filter((other) => other !== id) : [...this.crew, id].slice(-this.places);
    this.version += 1;
    if (!isIn) home.player.reach('miners');
    home.events.emit('minerSent', { id, down: !isIn });
  }
  /** Pieces in a minute for this many people. */
  private pace(hands: number): number {
    return hands * this.valueOf('picks') * this.home.player.perk('helpers');
  }
  /** Pieces that come up in an hour when everybody is there. */
  get perHour(): number {
    return (this.pace(this.crew.length) * this.lunchPace * 3600) / DEEP_MINE.piece;
  }
  private get lunchPace(): number {
    return this.lunch > 0 ? DEEP_MINE.lunch.pace : 1;
  }
  /** Seconds until the cart is full, with everybody there and lunch as it is now. */
  get untilFull(): number {
    const { perHour } = this;
    if (!perHour || this.isFull) return 0;
    const stones = 1 / (1 - this.valueOf('lamps'));
    return ((this.holds - this.load - this.state.part) * stones * 3600) / perHour;
  }
  /** Goes on in another layer that is open already. */
  digAt(layer: number): void {
    if (layer < 0 || layer >= this.open || layer === this.at) return;
    this.state.at = layer;
    this.home.events.emit('changed', undefined);
  }

  /** Lets time pass, a step or a whole night. `busy` is how long helpers built something else. */
  pass(seconds: number, busy: ReadonlyMap<Helper, number>, quiet = false): MineReport {
    const { state, home } = this;
    const report: MineReport = { metres: 0, pieces: 0, stones: 0, isFull: false, atWall: false };
    const { crew } = this;
    if (!crew.length || seconds <= 0) return report;
    const away = (id: MinerId) => {
      const helper = home.helpers.find((h) => h.id === id);
      return (helper && busy.get(helper)) ?? 0;
    };
    const hands = crew.reduce((sum, id) => sum + Math.max(0, 1 - away(id) / seconds), 0);
    const from = state.depth;
    const walled = this.atWall;
    let left = seconds;
    while (left > DONE && hands > DONE && !this.isFull) {
      const pace = this.pace(hands) * this.lunchPace;
      const toPiece = ((1 - state.part) * DEEP_MINE.piece) / pace;
      const time = Math.min(left, toPiece, state.lunch > 0 ? state.lunch : Infinity);
      left -= time;
      state.lunch = Math.max(0, state.lunch - time);
      state.part += (time * pace) / DEEP_MINE.piece;
      this.deepen(time * pace, quiet, report);
      if (state.part < 1 - DONE) continue;
      state.part = 0;
      report.pieces += 1;
      if (isStone(this.digUp(quiet))) report.stones += 1;
    }
    report.metres = state.depth - from;
    report.isFull = this.isFull;
    report.atWall = this.atWall;
    if (quiet) return report;
    if (this.isFull && report.pieces) home.events.emit('mineFull', undefined);
    if (this.atWall && !walled) home.events.emit('mineWall', { layer: this.open });
    return report;
  }
  /** Seconds of work bring the crew down, as long as they dig where it goes on. */
  private deepen(work: number, quiet: boolean, report: MineReport): void {
    const { state, home } = this;
    const { to, tough } = layerInfo(state.at);
    if (state.at < this.open - 1 || state.depth >= to) return;
    const { chest, metre, tougher } = DEEP_MINE;
    const start = layerFrom(state.at);
    const harder = to === Infinity ? 1 + (state.depth - start) / tougher : 1;
    const before = state.depth;
    state.depth = Math.min(to, before + work / (metre * tough * harder));
    if (to !== Infinity) return;
    const chests = (depth: number) => Math.floor((depth - start) / chest.every);
    for (let i = chests(before); i < chests(state.depth); i++) {
      const { stone } = layerInfo(state.at);
      state.cart[stone] = (state.cart[stone] ?? 0) + chest.stones;
      report.stones += chest.stones;
      this.version += 1;
      if (!quiet) home.events.emit('mineChest', { depth: (i + 1) * chest.every + start, stone });
    }
  }
  private digUp(quiet: boolean): GoodId {
    const { state, home } = this;
    const isFirst = state.dug === 0;
    const rng = new Rng(Math.imul(SEED + state.dug, 2654435761));
    state.dug += 1;
    const good = isFirst || rng.chance(this.valueOf('lamps')) ? this.someStone(rng) : this.someGood(rng);
    state.cart[good] = (state.cart[good] ?? 0) + 1;
    this.version += 1;
    if (!quiet) home.events.emit('mineDug', { good, isFirst });
    return good;
  }
  /** Mostly what belongs to the layer, and sometimes one from higher up. */
  private someStone(rng: Rng): StoneId {
    const above = LAYERS.slice(0, this.at).map(({ stone }) => stone);
    return !above.length || rng.chance(DEEP_MINE.own) ? layerInfo(this.at).stone : rng.pick(above);
  }
  /** What comes out of a layer for this player, with how likely each is. */
  goodsIn(layer: number): { good: GoodId; share: number }[] {
    const { quests } = this.home.player;
    const known = layerInfo(layer).goods.filter(({ after }) => !after || quests.did(after));
    return known.length ? [...known] : [{ good: 'stone', share: 1 }];
  }
  private someGood(rng: Rng): GoodId {
    const goods = this.goodsIn(this.at);
    let at = rng.next() * goods.reduce((sum, { share }) => sum + share, 0);
    return (goods.find(({ share }) => (at -= share) < 0) ?? goods[0]!).good;
  }

  // ---------- What the player does ----------

  /** Everything that fits goes to the chest, and stones to the backpack. Returns what that was. */
  empty(): Goods {
    const { state, home } = this;
    const { player, events } = home;
    const { stock } = player;
    const got: Goods = {};
    for (const [good, n] of entries(state.cart)) {
      let taken = 0;
      if (isStone(good)) {
        taken = n;
        stock.keep(good, n);
      } else while (taken < n && stock.receive(good, 'home')) taken += 1;
      if (taken) got[good] = taken;
      if (taken < n) state.cart[good] = n - taken;
      else delete state.cart[good];
    }
    if (!entries(got).length) return got;
    this.version += 1;
    events.emit('mineEmptied', { goods: got });
    player.reach('cart');
    return got;
  }
  /** What nobody has room for. The stones stay. */
  tipOut(): void {
    const { state } = this;
    for (const [good] of entries(state.cart)) if (!isStone(good)) delete state.cart[good];
    this.version += 1;
    this.home.events.emit('mineTippedOut', undefined);
  }
  /** One more meal in the basket fits only when all of it is of use. */
  get canPack(): boolean {
    const { meal, lasts, most } = DEEP_MINE.lunch;
    return this.lunch <= lasts * (most - 1) && this.home.player.stock.count(meal) > 0;
  }
  packLunch(): boolean {
    const { player, events } = this.home;
    const { meal, lasts } = DEEP_MINE.lunch;
    if (!this.canPack || !player.stock.pay({ [meal]: 1 })) return false;
    this.state.lunch += lasts;
    events.emit('lunchPacked', undefined);
    return true;
  }
  /** What the next step of an upgrade costs, or null after the last one. */
  nextOf(id: MineUpgradeId): Goods | null {
    return mineUpgrade(id).costs[this.levelOf(id)] ?? null;
  }
  improve(id: MineUpgradeId): boolean {
    const { player, events } = this.home;
    const cost = this.nextOf(id);
    if (!cost || !player.stock.pay(cost)) return false;
    this.state.levels[id] += 1;
    this.version += 1;
    events.emit('mineImproved', { id, level: this.levelOf(id) });
    return true;
  }
  /** Whether nothing is left to improve. */
  get isBest(): boolean {
    return MINE_UPGRADE_IDS.every((id) => !this.nextOf(id));
  }

  // ---------- The wall ----------

  /** What it takes to go deeper, once the crew stands before the wall. */
  get next(): { cost: Goods; hasPick: boolean } | null {
    const opens = this.atWall ? LAYERS[this.open] && layerInfo(this.open).opens : null;
    return opens ? { cost: opens.cost, hasPick: this.home.player.gear.pick >= opens.pick } : null;
  }
  /** Blows that the wall still takes, or null before the props stand. */
  get wall(): number | null {
    return this.state.wall;
  }
  /** Brings what holds the roof up. The rest is for the pickaxe of the player. */
  propUp(): boolean {
    const { next, state, home } = this;
    if (!next?.hasPick || state.wall !== null || !home.player.stock.pay(next.cost)) return false;
    state.wall = DEEP_MINE.blows;
    home.events.emit('mineProps', undefined);
    return true;
  }
  get offer(): Offer | null {
    const { home } = this;
    if (this.working || !this.isOpen || !home.repairs.isBeside('mine')) return null;
    if (this.wall !== null)
      return { id: 'repair', label: 'Break the wall', ready: true, run: () => this.work() };
    const run = () => home.events.emit('mineOpened', undefined);
    return { id: 'mine', label: 'Look down the mine', ready: true, run };
  }
  private work(): void {
    const { hero, events, player } = this.home;
    const { state } = this;
    if (state.wall === null) return;
    this.working = true;
    const at = this.home.repairs.edgeOf('mine');
    this.home.holdFor('mine');
    hero.look(at);
    hero.perform('mine', {
      speed: player.speed('mining') * 1.7,
      onImpact: () => {
        if (state.wall === null) return;
        state.wall -= 1;
        events.emit('wallBlow', { at, left: state.wall });
        if (!state.wall) this.breakThrough();
      },
      onDone: () => {
        if (this.working && state.wall) return this.work();
        this.stop();
      },
    });
  }
  stop(): void {
    this.working = false;
  }
  private breakThrough(): void {
    const { state, home } = this;
    const { player, events } = home;
    const layer = state.open;
    state.wall = null;
    state.open += 1;
    state.at = layer;
    this.version += 1;
    const { stone } = layerInfo(layer);
    const gems = DEEP_MINE.gems * layer;
    player.stock.keep(stone, 1);
    player.stock.addGems(gems);
    events.emit('layerOpened', { layer, stone, gems });
    player.gain('mining', DEEP_MINE.xp * layer);
    player.reach('layer', state.open);
  }

  // ---------- Stones in jewelry ----------

  /** What the next size of a stone takes, with the same stone in it already or not. Null at the largest. */
  sizeFor(at: JewelAt, id: StoneId): { size: StoneSize; cost: number } | null {
    const stone = this.home.player.items.jewelAt(at)?.stone;
    const now = stone?.id === id ? stone.size : 0;
    if (now === LARGEST_STONE) return null;
    const size = (now + 1) as StoneSize;
    return { size, cost: stonesIn(size) - (now ? stonesIn(now) : 0) };
  }
  /** Sets a stone, or makes the one of the same kind a size larger. Another one comes back whole. */
  setStone(at: JewelAt, id: StoneId): boolean {
    const { player, events } = this.home;
    const copy = player.items.jewelAt(at);
    const next = this.sizeFor(at, id);
    if (!copy || !next || !player.stock.pay({ [id]: next.cost })) return false;
    if (copy.stone && copy.stone.id !== id) this.giveBack(copy.stone);
    const stone: SetStone = { id, size: next.size };
    player.items.set(at, stone);
    events.emit('stoneSet', { item: copy.id, stone });
    player.reach('setstone');
    return true;
  }
  takeStone(at: JewelAt): void {
    const { player } = this.home;
    const stone = player.items.jewelAt(at)?.stone;
    if (!stone) return;
    player.items.set(at, null);
    this.giveBack(stone);
  }
  private giveBack({ id, size }: SetStone): void {
    this.home.player.stock.keep(id, stonesIn(size));
  }
  /** Stones that the player ever had in hand, in a ring or loose. */
  get knownStones(): StoneId[] {
    const { stock, items } = this.home.player;
    const set = [...Object.values(items.worn), ...items.bag, ...items.chest].map(({ stone }) => stone?.id);
    return STONE_IDS.filter(
      (id, i) => i < this.open && (this.open > 1 || stock.count(id) || set.includes(id)),
    );
  }
}

const copyOf = (state: MineState): MineState => ({
  ...state,
  crew: [...state.crew],
  cart: { ...state.cart },
  levels: { ...state.levels },
});
export const isHelper = (id: MinerId): id is HelperId => (HELPER_IDS as readonly MinerId[]).includes(id);
