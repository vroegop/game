import {
  BAIT_IDS,
  BAITS,
  DEEP,
  FIGHT,
  FISH_IDS,
  fishInfo,
  FISHING,
  FISHING_LEVELS,
  FORAGE,
  GRADES,
  ISLE_IDS,
  isLegend,
  LEGENDS,
  NIGHT_FROM,
  RARITIES,
  RODS,
  SEA_LEVEL,
  type BaitId,
  type FishId,
  type FishingIsle,
} from '../data';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import {
  challengeOf,
  chancesOf,
  gemsFished,
  pickFish,
  pullsOf,
  richness,
  sizeOf,
  slackOf,
  type Waters,
} from '../rules/fishing';
import { levelOf } from '../rules/skills';
import type { HomeSim, Offer } from './home';
import { CAMP, HOME_RIVER, ISLE_LANDS } from './island';
import { inlandAt } from './sea';

export interface FishingSpot extends Vec2 {
  /** From the middle to the bank. */
  half: number;
  /** Fish that are left today. */
  fish: number;
}
/** How far the hero casts at sea. */
const CAST = 4.4;
/** From a boat to the side of the camera, in the south-east, because the hull and the sail would hide the float. */
const IN_SIGHT = [0, 0.5, -0.5, 1, -1].map((turn) => Math.PI / 4 + turn);
/** Quiet water, away from the fords. */
const PLACES: readonly Vec2[] = [
  { x: 1.8, z: 7.6 },
  { x: 7.2, z: 3.2 },
  { x: -12.2, z: 16.5 },
  { x: -24, z: 29 },
  { x: 37, z: -31.5 },
  { x: 70, z: -66 },
];
export const newFish = () => PLACES.map(() => FISHING.perSpot);

/**
 * The hero with the rod. The player casts and watches the float. It jiggles when a fish comes, and only a pull
 * while it is under water catches something. Too early or too late, and the fish escapes. A big fish takes
 * several pulls.
 */
export class Fishing {
  readonly spots: FishingSpot[];
  /** What the line does. Null when it is not in the water. */
  phase: 'cast' | 'wait' | 'lost' | 'tug' | 'reel' | null = null;
  /** The kind on the line. The player sees it when it is caught. */
  fish: FishId = 'perch';
  /** Seconds that this fish takes, and seconds at their end in which the float is under water. */
  wait = 1;
  window = 1;
  /** Seconds until a pull is too late, or until something else is over. */
  left = 0;
  /** Where the float lies. */
  readonly float: Vec2 = { x: 0, z: 0 };
  /** Null at sea, where fish never run out. */
  private spot: FishingSpot | null = null;
  private waters: Waters | null = null;
  /** Perfect pulls so far. A fish that takes more of them is on the hook. */
  pulled = 0;
  private misses = 0;
  /** How the last fish got away, since the cast. */
  missed: 'early' | 'late' | null = null;
  /** Perfect catches in a row, since the game was opened. */
  streak = 0;
  /** What the player puts on the hook. */
  private chosen: BaitId | null = null;
  private wasNight = false;
  /**
   * What decides the next fish at every spot, and at sea. It stays until that fish is caught or has
   * escaped, so casting again brings no other one.
   */
  private readonly luck = new Map<number, number>();
  private warned = false;
  private sank = false;
  private readonly home: HomeSim;

  constructor(home: HomeSim, fish: readonly number[]) {
    this.home = home;
    this.spots = PLACES.map((at, i) => {
      const { x, z, half } = HOME_RIVER.nearest(at);
      return { x, z, half, fish: Math.min(FISHING.perSpot, fish[i] ?? FISHING.perSpot) };
    });
  }
  save(): number[] {
    return this.spots.map((s) => s.fish);
  }
  refill(): void {
    for (const spot of this.spots) spot.fish = FISHING.perSpot;
  }

  get atSea(): boolean {
    return this.phase !== null && !this.spot;
  }
  /** The float jiggles: in a moment it goes under. */
  get warning(): boolean {
    return this.phase === 'wait' && this.left <= this.window + FISHING.warning;
  }
  /** The float is under water. A pull right now would catch the fish. */
  get perfect(): boolean {
    return this.phase === 'wait' && this.left <= this.window;
  }
  /** The spot whose bank the hero stands on. */
  get near(): FishingSpot | null {
    const { position } = this.home.hero;
    return this.spots.find((s) => distance(s, position) < s.half + FISHING.reach) ?? null;
  }
  /** The closest spot with fish in it. */
  get next(): FishingSpot | null {
    const { position } = this.home.hero;
    const full = this.spots.filter((s) => s.fish > 0);
    return full.sort((a, b) => distance(a, position) - distance(b, position))[0] ?? null;
  }
  private get level(): number {
    return levelOf(this.home.player.xp.fishing).level;
  }
  /** Until the first catch the game explains the float, and a fish waits longer. */
  get isLearning(): boolean {
    return !this.home.player.quests.did('float');
  }
  /** The time for this fish, with the rod and the meal of the player. */
  private challenge(fish: FishId, waters: Waters): { wait: number; window: number } {
    const { rod, energy } = this.home.player;
    const grade = this.home.player.items.worn.rod?.grade;
    const { wait, window: plain } = challengeOf(fish, waters, rod, this.pulled);
    const window = plain + (grade ? GRADES[grade].window : 0);
    if (this.isLearning) return { wait, window: Math.max(window, FISHING.first) };
    if (!energy.has('pull')) return { wait, window };
    return { wait, window: Math.max(window, Math.min(FISHING.most, window * energy.perk('pull'))) };
  }

  /** What the button does while the line is out. It does not tell when to pull: the float does. */
  get offer(): Offer | null {
    if (!this.phase) return null;
    const fight = `Pull! ${this.pulled} of ${this.pulls}`;
    const label = {
      cast: 'Wait…',
      wait: this.pulled ? fight : 'Pull!',
      lost: this.pulled ? 'Hold on…' : 'It got away',
      tug: 'It fights!',
      reel: 'Got it!',
    }[this.phase];
    return { id: 'pull', label, ready: this.phase === 'wait', run: () => this.pull() };
  }
  private get pulls(): number {
    return pullsOf(this.fish, this.home.player.rod);
  }

  // ---------- Bait ----------

  /** What the player can put on the hook, once they have had any of it. */
  get baits(): BaitId[] {
    const { stock } = this.home.player;
    return BAIT_IDS.filter((id) => this.level >= BAITS[id].level && stock.count(BAITS[id].good) > 0);
  }
  baitShut = false;
  /** On the hook now. Null when it is gone. */
  get bait(): BaitId | null {
    return this.chosen && this.baits.includes(this.chosen) ? this.chosen : null;
  }
  /** The player wants bait on the hook, but the last one is gone. */
  get isOutOfBait(): boolean {
    return this.chosen !== null && !this.bait;
  }
  /** Not while the line is out. */
  putOn(bait: BaitId | null): void {
    if (this.phase) return;
    this.chosen = bait;
    this.home.events.emit('changed', undefined);
  }
  /** Puts the choice of bait away until the hero leaves the water, or brings it back. */
  shutBait(shut: boolean): void {
    this.baitShut = shut;
    this.home.events.emit('changed', undefined);
  }
  /** Worms come up with the roots of a tree. */
  turnUp(at: Vec2): void {
    const { player, rng } = this.home;
    if (player.rod && !player.stock.isFull('worm') && rng.chance(FORAGE.worm)) this.home.lay('worm', at, 1);
  }
  /** Glowcaps grow under trees around the hero when it gets dark. */
  private growGlowcaps(): void {
    const { home } = this;
    const { player, hero, rng, plants } = home;
    if (!player.rod || this.level < BAITS.glowcap.level || player.stock.isFull('glowcap')) return;
    const trees = plants.near.around(hero.position, FORAGE.far).filter((p) => {
      const away = distance(p, hero.position);
      return p.type === 'tree' && away > FORAGE.near && away < FORAGE.far;
    });
    const lying = home.loose.filter((l) => l.what === 'glowcap').length;
    for (const tree of rng.shuffle(trees)) {
      if (home.loose.filter((l) => l.what === 'glowcap').length >= Math.max(lying, FORAGE.glowcaps)) return;
      const angle = rng.range(0, Math.PI * 2);
      const at = { x: tree.x + Math.sin(angle) * 1.1, z: tree.z + Math.cos(angle) * 1.1 };
      if (!home.isBlocked(at, 0.4) && inlandAt(at.x, at.z) > 1) home.lay('glowcap', at);
    }
  }
  private get isNight(): boolean {
    return this.home.player.energy.hour >= NIGHT_FROM;
  }
  /** Looks for the moment that it gets dark. */
  watch(): void {
    if (this.baitShut && !this.phase && !this.near && !this.home.onDock) this.shutBait(false);
    const { isNight } = this;
    if (isNight && !this.wasNight && !this.home.night.now) this.growGlowcaps();
    this.wasNight = isNight;
  }

  // ---------- What swims here ----------

  /** The water at a spot in the river, or around the boat or the dock. */
  private watersAt(spot: FishingSpot | null): Waters {
    const { player, hero, surprises } = this.home;
    const at = spot ?? hero.position;
    const isDeep =
      !spot &&
      this.level >= FISHING_LEVELS.deep &&
      player.rod >= RODS.strong.from &&
      inlandAt(at.x, at.z) < -DEEP.from;
    return {
      kind: spot ? 'river' : isDeep ? 'deep' : 'sea',
      rich: richness(distance(at, CAMP)),
      charm: player.items.bonus('fish'),
      isle: spot ? 'home' : isleNear(at),
      night: this.isNight,
      storm: surprises.storm > 0,
      level: this.level,
      bait: this.bait,
      gone: FISH_IDS.filter((id) => isLegend(id) && player.fish[id]),
    };
  }
  /** On the bank of a spot with fish in it. */
  get riverOffer(): Offer | null {
    const { player } = this.home;
    const spot = this.near;
    if (!spot?.fish || !player.rod || player.stock.isFull('fish')) return null;
    return this.castOffer(spot);
  }
  /** At sea it is possible everywhere. */
  get seaOffer(): Offer {
    if (this.level >= SEA_LEVEL) return this.castOffer(null);
    const label = `Fish here at fishing level ${SEA_LEVEL}`;
    return { id: 'cast', label, ready: false, run: () => undefined };
  }
  /** Shows what may bite here. Which one it is stays a surprise. */
  private castOffer(spot: FishingSpot | null): Offer {
    return {
      id: 'cast',
      label: 'Cast',
      fishes: chancesOf(this.watersAt(spot)),
      ready: !this.home.player.stock.isFull('fish'),
      run: () => this.cast(spot),
    };
  }

  /** Walking away takes the line out of the water. */
  stop(): void {
    if (!this.phase) return;
    // Whoever walks away from a fight loses the fish.
    if (this.pulled && this.phase !== 'reel') this.tellBait(this.nextFish(true), false);
    this.phase = null;
    this.home.events.emit('changed', undefined);
  }

  step(dt: number): void {
    if (this.phase !== 'wait' && this.phase !== 'lost' && this.phase !== 'tug') return;
    this.left -= dt;
    if (this.phase !== 'wait') {
      if (this.left <= 0) this.startWait();
      return;
    }
    if (this.warning && !this.warned) {
      this.warned = true;
      this.home.hero.move('fishStruggle', 1.6);
      this.home.events.emit('fishBites', { at: this.float });
    }
    if (this.perfect && !this.sank) {
      this.sank = true;
      this.home.hero.move('fishStruggle', 2.4);
      this.home.events.emit('floatSinks', { at: this.float });
    }
    if (this.left <= 0) this.lose(false);
  }
  /** The player pulls. Only a perfect pull catches something. */
  pull(): void {
    if (this.phase !== 'wait') return;
    if (!this.perfect) return this.lose(true);
    const { hero, events } = this.home;
    this.pulled += 1;
    if (this.pulled < this.pulls) {
      this.phase = 'tug';
      this.left = FIGHT.rest;
      hero.move('fishStruggle', 1.9);
      events.emit('fishFights', { at: this.float, first: this.pulled === 1 });
      events.emit('changed', undefined);
      return;
    }
    this.phase = 'reel';
    events.emit('changed', undefined);
    hero.perform('reel', {
      speed: 1.7,
      onImpact: () => this.land(),
      onDone: () => {
        if (this.phase === 'reel') this.stop();
      },
    });
  }
  private lose(early: boolean): void {
    const { hero, events, player } = this.home;
    this.phase = 'lost';
    this.left = FISHING.again;
    this.streak = 0;
    this.misses += 1;
    this.missed = early ? 'early' : 'late';
    const wasHooked = this.pulled > 0;
    if (wasHooked && this.misses <= slackOf(player.rod)) {
      // Some line runs out, but the fish stays on the hook.
      this.pulled = Math.max(1, this.pulled - 1);
      events.emit('fishGone', { at: this.float, early, fight: 'slips' });
      return;
    }
    // Who pulls too late finds the bait eaten. After an early pull it is still on the hook.
    const eaten = this.nextFish(wasHooked || !early);
    hero.move('fishIdle');
    events.emit('fishGone', { at: this.float, early, fight: wasHooked ? 'lost' : null });
    this.tellBait(eaten, false);
  }

  private cast(spot: FishingSpot | null): void {
    const { hero, rng, events } = this.home;
    Object.assign(this, {
      spot,
      waters: this.watersAt(spot),
      phase: 'cast',
      pulled: 0,
      misses: 0,
      missed: null,
    });
    this.home.holding = 'rod';
    const { position, heading } = hero;
    if (spot) {
      // The hero looks across the water, and the float lands past the middle.
      const away = distance(position, spot) || 1;
      const beyond = spot.half * 0.3;
      this.float.x = spot.x + ((spot.x - position.x) / away) * beyond + rng.range(-0.25, 0.25);
      this.float.z = spot.z + ((spot.z - position.z) / away) * beyond + rng.range(-0.25, 0.25);
    } else {
      const reach = (angle: number) => ({
        x: position.x + Math.sin(angle) * CAST,
        z: position.z + Math.cos(angle) * CAST,
      });
      const isWater = (angle: number) => inlandAt(reach(angle).x, reach(angle).z) < -0.5;
      const side = this.home.boat.aboard ? IN_SIGHT.find(isWater) : undefined;
      Object.assign(this.float, reach(side ?? heading));
    }
    hero.look(this.float);
    hero.perform('cast', {
      speed: 1.5,
      onImpact: () => events.emit('floatLands', { at: this.float }),
      onDone: () => this.startWait(),
    });
    events.emit('changed', undefined);
  }
  /** Where the hero fishes: a spot, or the sea after the last one. */
  private get place(): number {
    return this.spot ? this.spots.indexOf(this.spot) : this.spots.length;
  }
  /** Another fish comes. Gives the bait that is gone, when this one took it. */
  private nextFish(eats: boolean): BaitId | null {
    const bait = eats ? this.bait : null;
    if (bait) this.home.player.stock.use(BAITS[bait].good);
    this.luck.delete(this.place);
    Object.assign(this, { pulled: 0, misses: 0, waters: this.watersAt(this.spot) });
    return bait;
  }
  private tellBait(bait: BaitId | null, caught: boolean): void {
    if (!bait) return;
    const left = this.home.player.stock.count(BAITS[bait].good);
    this.home.events.emit('baitUsed', { at: this.float, bait, left, caught });
  }
  private startWait(): void {
    const luck = this.luck.get(this.place) ?? this.home.rng.int(0, 0xffffffff);
    this.luck.set(this.place, luck);
    const waters = (this.waters ??= this.watersAt(this.spot));
    // A fish on the hook stays the same, whatever changes around it.
    if (!this.pulled) this.fish = pickFish(waters, new Rng(luck));
    const { wait, window } = this.challenge(this.fish, waters);
    Object.assign(this, { phase: 'wait', wait, window, left: wait, warned: false, sank: false });
    this.home.hero.move('fishIdle');
    this.home.events.emit('changed', undefined);
  }
  private land(): void {
    const { player, events, hero, rng } = this.home;
    const { spot, fish, float: at } = this;
    const { rich } = this.waters!;
    if (spot) spot.fish -= 1;
    const eaten = this.nextFish(true);
    this.streak += 1;
    const { streak } = this;
    player.reach('streak', streak);
    player.reach('float');
    const { gives, xp } = RARITIES[fishInfo(fish).rarity];
    const left = spot?.fish ?? Infinity;
    // Nobody should lose a legend to a gem.
    const gems = isLegend(fish) ? 0 : gemsFished(rich, rng, streak - 1);
    if (gems) {
      player.stock.gems += gems;
      events.emit('gemsFished', { at, to: hero.position, n: gems, left, streak });
      player.gain('fishing', xp);
      this.tellBait(eaten, true);
      return;
    }
    const more = [FISHING.more, FISHING_LEVELS.most].filter((level) =>
      player.meets({ skill: 'fishing', level }),
    );
    const most = gives + more.length;
    let n = 0;
    while (n < most && player.stock.pick('fish')) n += 1;
    const size = sizeOf(fish, rich, rng);
    const news = player.noteFish(fish, size);
    events.emit('fishCaught', { at, to: hero.position, fish, size, news, left, streak });
    events.emit('gained', { what: 'fish', n });
    this.tellBait(eaten, true);
    player.gain('fishing', xp);
    player.reach('fish');
    if (!spot) player.reach('seafish');
    if (isLegend(fish)) player.reach('legend');
  }
}

/** The island whose fish swim here. */
function isleNear({ x, z }: Vec2): FishingIsle | null {
  const far = ISLE_IDS.find((id) => ISLE_LANDS[id].inland(x, z) > -LEGENDS.reach);
  return far ?? (inlandAt(x, z) > -LEGENDS.reach ? 'home' : null);
}
