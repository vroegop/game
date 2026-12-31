import {
  entries,
  FLOTSAM,
  LANDMARK_IDS,
  PIECE_IDS,
  pieceInfo,
  SURPRISE,
  WRECK,
  type Loot,
  type PieceId,
  type SurpriseId,
  type GoodId,
} from '../data';

import { clamp, distance, type Vec2 } from '../math';
import type { Rng } from '../rng';
import { chestLoot, flotsam, type Taste } from '../rules/loot';
import type { Circle } from '../rules/path';
import type { HomeSim, Offer } from './home';
import { HOME_RIVER } from './island';
import { FIRES, LANDMARK_SPOTS } from './layout';
import { DOCK, inlandAt, isletAt, outerAt } from './sea';
import { Trader, type TraderState } from './trader';
import { Treasure } from './treasure';

export interface WreckState extends Vec2 {
  /** The way to the sea. */
  turn: number;
  /** Crates that are still closed, by their place in `CRATES`. */
  crates: number[];
  chest: 'none' | 'closed' | 'open';
}
export interface SurprisesState {
  /** What the coming night brings. Null until that is made up. */
  next: SurpriseId | 'none' | null;
  last: SurpriseId | null;
  /** Seconds of play at home since the last one. */
  since: number;
  /** The real day of the last one, counted from 1970. */
  day: number;
  /** Nights without a storm since the last one. */
  calm: number;
  wreck: WreckState | null;
  trader: TraderState | null;
  treasure: Vec2 | null;
  /** Furniture that the player has a plan for. */
  plans: PieceId[];
}
export const newSurprises = (): SurprisesState => ({
  next: null,
  last: null,
  since: 0,
  day: 0,
  calm: 0,
  wreck: null,
  trader: null,
  treasure: null,
  plans: [],
});

/** Seen from the middle of the wreckage: to the side, and towards the sea. */
export type Offset = readonly [side: number, out: number];
export const HULL: Offset = [0, 0.7];
export const CRATES: readonly Offset[] = [
  [-2.7, -0.3],
  [2.5, 0.2],
  [1.5, -1.6],
];
export const CHEST: Offset = [-1.1, -1.7];
/** The wreckage keeps away from what is there for a long time. */
const FROM_FIRES = 6.5;
const FROM_LANDMARKS = 11;
const HULL_RADIUS = 1.35;
const CRATE_RADIUS = 0.55;
/** From this close the hero can reach a crate. */
const REACH = 2.1;

/** Things that need a plan before anyone can build them. */
const PLANNED = PIECE_IDS.filter((id) => pieceInfo(id).plan);
const smooth = (from: number, to: number, v: number) => {
  const k = clamp((v - from) / (to - from), 0, 1);
  return k * k * (3 - 2 * k);
};
export const place = ({ x, z, turn }: Vec2 & { turn: number }, [side, out]: Offset): Vec2 => ({
  x: x + Math.cos(turn) * side + Math.sin(turn) * out,
  z: z - Math.sin(turn) * side + Math.cos(turn) * out,
});

/** Storms, the trader and buried treasure: a reason to look around in the morning. */
export class Surprises {
  /** Goes up when something appears or leaves that stands in the way. */
  version = 0;
  /** The real day, counted from 1970. The app sets it, because the simulation knows no clock. */
  today = 0;
  readonly home: HomeSim;
  readonly trader: Trader;
  readonly treasure: Treasure;
  /** Blows on every crate. */
  readonly blows = CRATES.map(() => 0);
  /** The player looked at what the sea brought. */
  sawWreck = false;
  private state: Pick<SurprisesState, 'next' | 'last' | 'since' | 'day' | 'calm'>;
  private wreckage: WreckState | null;
  private readonly known: Set<PieceId>;
  private working = false;
  private untilThunder = 3;

  constructor(home: HomeSim, state: SurprisesState) {
    this.home = home;
    const { next, last, since, day, calm, wreck, plans } = state;
    this.state = { next, last, since, day, calm };
    this.wreckage = wreck && { ...wreck, crates: [...wreck.crates] };
    this.known = new Set(plans);
    this.trader = new Trader(this, state.trader);
    this.treasure = new Treasure(this, state.treasure);
  }
  save(): SurprisesState {
    const { wreckage: wreck } = this;
    return {
      ...this.state,
      since: Math.round(this.state.since),
      wreck: wreck && { ...wreck, crates: [...wreck.crates] },
      trader: this.trader.save(),
      treasure: this.treasure.at && { ...this.treasure.at },
      plans: [...this.known],
    };
  }

  get rng(): Rng {
    return this.home.rng;
  }
  get wreck(): Readonly<WreckState> | null {
    return this.wreckage;
  }
  hasPlan(id: PieceId): boolean {
    return this.known.has(id);
  }
  get taste(): Taste {
    const { stock, quests } = this.home.player;
    const plans = PLANNED.filter((id) => !this.known.has(id));
    return { stock, quests, plans, hasMap: this.treasure.at !== null };
  }

  // ---------- The weather ----------

  /** How hard it storms, 0 to 1. Clouds come in the evening, and the morning is always clear. */
  get storm(): number {
    if (this.state.next !== 'storm') return 0;
    const { night, player } = this.home;
    const { hour } = player.energy;
    const evening = hour < 0.9 ? 0.75 * smooth(SURPRISE.decided, STORMS, hour) : 0;
    if (night.now !== 'bed') return evening;
    const { part } = night;
    const start = 0.75 * smooth(SURPRISE.decided, STORMS, night.began);
    return (start + (1 - start) * smooth(0, 0.22, part)) * (1 - smooth(0.74, 0.95, part));
  }
  get isStormy(): boolean {
    return this.state.next === 'storm';
  }

  /** Whether the player has a home, tools, and time for something else. */
  private get isReady(): boolean {
    const { player, isHoused } = this.home;
    return isHoused && !player.quests.learning;
  }
  private get isNewDay(): boolean {
    return this.today !== this.state.day || !this.state.last;
  }
  /** Makes up what the night brings. */
  private decide(): void {
    const { state } = this;
    state.next = this.isStormDue ? 'storm' : this.isTraderDue ? 'trader' : 'none';
    if (state.next === 'storm') this.home.events.emit('stormGathers', undefined);
  }
  private get isStormDue(): boolean {
    const { calm, last } = this.state;
    const { storms } = SURPRISE;
    // The very first surprise is a storm, because it needs nothing.
    if (!last || calm >= storms.most) return true;
    return calm >= storms.calm && this.rng.chance(storms.chance);
  }
  private get isTraderDue(): boolean {
    const { since } = this.state;
    const { apart, chance } = SURPRISE;
    if (!this.canMoor) return false;
    return this.isNewDay || (since >= apart && this.rng.chance(Math.max(chance, since / (2 * apart))));
  }
  /** The trader needs the dock, and a player who wakes up near it. */
  private get canMoor(): boolean {
    const { dock, hero } = this.home;
    return dock.open && !outerAt(hero.position);
  }

  step(dt: number): void {
    const { home, state } = this;
    this.trader.step(dt);
    if (!home.playing) return;
    if (!home.night.now) state.since += dt;
    const { hour } = home.player.energy;
    if (!state.next && this.isReady && hour >= SURPRISE.decided && hour < 0.85) this.decide();
    if (this.wreck && distance(this.wreck, home.hero.position) < 6) this.sawWreck = true;
    this.thunder(dt);
  }
  private thunder(dt: number): void {
    const { storm } = this;
    if (storm < 0.6) return;
    this.untilThunder -= dt;
    if (this.untilThunder > 0) return;
    this.untilThunder = this.rng.range(2.2, 5) / storm;
    this.home.events.emit('lightning', { near: this.rng.next() });
  }

  // ---------- Evening and morning ----------

  /** The player goes to bed. */
  nightFalls(): void {
    const { state, trader } = this;
    if (trader.today) {
      trader.leave();
      this.version += 1;
    }
    if (this.isReady && !state.next) this.decide();
    // Midnight may have passed since the evening.
    if (this.isReady && state.next === 'none' && this.isNewDay && this.canMoor) state.next = 'trader';
    // Nobody is there to trade with when the player sleeps on a far island.
    if (state.next === 'trader' && !this.canMoor) state.next = 'none';
    if (state.next === 'storm') this.untilThunder = 1.2;
  }
  /** The player wakes up. Returns what came in the night. */
  dawn(): { id: SurpriseId; lucky: boolean; chest: boolean; damaged: boolean } | null {
    const { state, home } = this;
    const { next } = state;
    const lucky = this.isNewDay;
    state.next = null;
    state.calm = next === 'storm' ? 0 : state.calm + 1;
    // The tide takes what is empty.
    if (this.wreckage && !this.hasSalvage) {
      this.wreckage = null;
      this.version += 1;
    }
    if (!next || next === 'none') return null;
    if (next === 'storm' && !this.washAshore(lucky)) return null;
    if (next === 'trader') this.trader.arrive(lucky);
    Object.assign(state, { last: next, since: 0, day: this.today });
    this.version += 1;
    home.player.reach(next);
    const damaged = next === 'storm' && home.boat.weather();
    return { id: next, lucky, damaged, chest: next === 'storm' && this.wreck?.chest === 'closed' };
  }

  // ---------- The beach ----------

  get hasSalvage(): boolean {
    const { wreck } = this;
    return !!wreck && (wreck.crates.length > 0 || wreck.chest === 'closed');
  }
  get obstacles(): Circle[] {
    const { wreck } = this;
    const list: Circle[] = this.trader.obstacles;
    if (!wreck) return list;
    list.push({ ...place(wreck, HULL), r: HULL_RADIUS });
    for (const i of wreck.crates) list.push({ ...place(wreck, CRATES[i]!), r: CRATE_RADIUS });
    if (wreck.chest !== 'none') list.push({ ...place(wreck, CHEST), r: 0.65 });
    return list;
  }

  private washAshore(lucky: boolean): boolean {
    const spot = this.findBeach();
    if (!spot) return false;
    const { rng, wreckage: old } = this;
    // A chest that nobody opened comes back with the next storm.
    const chest = lucky || old?.chest === 'closed' || rng.chance(WRECK.chest);
    const crates = Array.from({ length: WRECK.crates }, (_, i) => i);
    this.wreckage = { ...spot, crates, chest: chest ? 'closed' : 'none' };
    this.blows.fill(0);
    this.sawWreck = false;
    this.version += 1;
    this.scatterFlotsam(this.wreckage);
    return true;
  }
  /** The beach that is closest to the bed, with room for everything. */
  private findBeach(): (Vec2 & { turn: number }) | null {
    const { home, rng } = this;
    const from = home.hero.position;
    const beaches: (Vec2 & { turn: number; away: number })[] = [];
    for (let i = 0; i < 72; i++) {
      const angle = (i / 72) * Math.PI * 2;
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      for (let away = 4; away < 260; away += 0.8) {
        const at = { x: from.x + sin * away, z: from.z + cos * away };
        if (inlandAt(at.x, at.z) > 3.3) continue;
        const slope = (dx: number, dz: number) =>
          inlandAt(at.x - dx, at.z - dz) - inlandAt(at.x + dx, at.z + dz);
        beaches.push({ ...at, turn: Math.atan2(slope(1.5, 0), slope(0, 1.5)), away });
        break;
      }
    }
    beaches.sort((a, b) => a.away - b.away);
    const free = beaches.filter((spot) => this.hasRoom(spot));
    const [closest] = free;
    if (!closest) return null;
    const { x, z, turn } = rng.pick(free.filter(({ away }) => away < closest.away + 9));
    return { x, z, turn };
  }
  private hasRoom(spot: Vec2 & { turn: number }): boolean {
    const { home } = this;
    if (distance(spot, DOCK) < 12 || isletAt(spot)) return false;
    if (FIRES.some((fire) => distance(spot, fire) < FROM_FIRES)) return false;
    if (LANDMARK_IDS.some((id) => distance(spot, LANDMARK_SPOTS[id]) < FROM_LANDMARKS)) return false;
    return [HULL, CHEST, ...CRATES].every((offset) => {
      const at = place(spot, offset);
      const inland = inlandAt(at.x, at.z);
      return (
        inland > 1.7 &&
        inland < 5.4 &&
        HOME_RIVER.edge(at.x, at.z) > 1.5 &&
        !home.isFixedIn(at, offset === HULL ? HULL_RADIUS + 0.3 : 0.9) &&
        home.pieces.list.every((p) => distance(p, at) > 2)
      );
    });
  }
  /** Loose things around the wreckage, to pick up by walking over them. */
  private scatterFlotsam(wreck: WreckState): void {
    const { home, rng } = this;
    if (home.loose.filter((l) => distance(l, wreck) < 14).length >= WRECK.most) return;
    const { quests } = home.player;
    const ores = (['ore', 'tin', 'iron', 'gold', 'crystal'] as const).filter((good) => {
      const { after } = FLOTSAM[good]!;
      return !after || quests.did(after);
    });
    const finds: GoodId[] = [
      ...Array.from({ length: WRECK.driftwood }, () => 'wood' as const),
      ...Array.from({ length: WRECK.nuggets }, () => rng.pick(ores)),
    ];
    for (const good of finds)
      for (let tries = 0; tries < 12; tries++) {
        const at = place(wreck, [rng.range(-6, 6), rng.range(-1.8, 0.8)]);
        const inland = inlandAt(at.x, at.z);
        if (inland < 2 || home.isBlocked(at, 0.4) || HOME_RIVER.edge(at.x, at.z) < 0.6) continue;
        home.lay(good, at);
        break;
      }
  }

  // ---------- The button ----------

  get offer(): Offer | null {
    return this.trader.offer ?? this.salvage ?? this.treasure.offer;
  }
  /** The closest thing on the beach that is still closed. */
  private get salvage(): Offer | null {
    const { wreck, home } = this;
    if (!wreck || this.working) return null;
    const gap = (offset: Offset) => distance(place(wreck, offset), home.hero.position);
    const chest = wreck.chest === 'closed' ? gap(CHEST) : Infinity;
    const [crate] = [...wreck.crates].sort((a, b) => gap(CRATES[a]!) - gap(CRATES[b]!));
    const toCrate = crate === undefined ? Infinity : gap(CRATES[crate]!);
    if (Math.min(chest, toCrate) > REACH) return null;
    if (chest <= toCrate)
      return { id: 'salvage', label: 'Open the chest', ready: true, run: () => this.openChest() };
    return { id: 'salvage', label: 'Break it open', ready: true, run: () => this.breakCrate(crate!) };
  }
  /** The player walked away. */
  stop(): void {
    this.working = false;
    this.treasure.stop();
  }

  private breakCrate(index: number): void {
    const { wreckage: wreck, home } = this;
    if (!wreck?.crates.includes(index)) return;
    const { hero, events, player } = home;
    const at = place(wreck, CRATES[index]!);
    this.working = true;
    home.holdFor('chop');
    hero.look(at);
    hero.perform('chop', {
      speed: 1.7 * player.energy.pace,
      onImpact: () => {
        this.blows[index]! += 1;
        const breaks = this.blows[index]! >= WRECK.blows;
        events.emit('crateHit', { at, index, breaks });
        if (!breaks) return;
        wreck.crates = wreck.crates.filter((i) => i !== index);
        this.version += 1;
        const goods = entries(flotsam(this.taste, this.rng));
        for (const [good, n] of goods) home.scatter(good, n, at);
        // The storage is full of everything. That deserves something as well.
        if (!goods.length) {
          this.receive({ gems: 1 }, at);
          events.emit('gemsWashed', { at, n: 1 });
        }
        player.reach('salvage');
      },
      onDone: () => {
        if (this.working && wreck.crates.includes(index)) return this.breakCrate(index);
        this.working = false;
      },
    });
  }
  private openChest(): void {
    const { wreckage: wreck, home } = this;
    if (wreck?.chest !== 'closed') return;
    const { hero, events, player } = home;
    const at = place(wreck, CHEST);
    this.working = true;
    home.holdFor('use');
    hero.look(at);
    hero.perform('use', {
      onImpact: () => {
        wreck.chest = 'open';
        const loot = chestLoot('washed', this.taste, this.rng);
        events.emit('chestOpened', { at, loot });
        this.receive(loot, at);
        player.reach('salvage');
      },
      onDone: () => (this.working = false),
    });
  }

  /** The player gets all of it. Goods without room lie on the ground. */
  receive({ goods = {}, seeds = 0, gems = 0, plan, map }: Loot, at: Vec2): void {
    const { home } = this;
    const { stock } = home.player;
    for (const [good, n] of entries(goods))
      for (let i = 0; i < n; i++)
        if (!stock.receive(good)) home.lay(good, { x: at.x + home.rng.range(-0.8, 0.8), z: at.z + 0.6 }, 0.8);
    for (let i = 0; i < seeds; i++) stock.addSeed();
    if (seeds) home.player.reach('seed');
    if (gems) stock.addGems(gems);
    if (plan) this.known.add(plan);
    if (map) this.treasure.hide();
  }

  /** Where today's surprise is, until the player has been there. */
  get calling(): { id: SurpriseId | 'treasure'; at: Vec2 } | null {
    const { wreck, trader, treasure, home } = this;
    if (wreck && !this.sawWreck && this.hasSalvage) return { id: 'storm', at: wreck };
    if (trader.today && !trader.met) return { id: 'trader', at: trader.body.position };
    const { at } = treasure;
    return at && distance(at, home.hero.position) < CALLS ? { id: 'treasure', at } : null;
  }
}
/** The hour of the evening in which it storms as hard as it can before the night. */
const STORMS = 0.62;
/** From this far a buried treasure shows the way. Until then there is the map. */
const CALLS = 45;
