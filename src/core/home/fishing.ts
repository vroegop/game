import { fishInfo, FISHING, RARITIES, SEA_LEVEL, type FishId } from '../data';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import { challengeOf, chancesOf, gemsFished, pickFish, richness, sizeOf } from '../rules/fishing';
import { levelOf } from '../rules/skills';
import type { HomeSim, Offer } from './home';
import { CAMP, HOME_RIVER } from './island';

export interface FishingSpot extends Vec2 {
  /** From the middle to the bank. */
  half: number;
  /** Fish that are left today. */
  fish: number;
}
/** How far the hero casts at sea. */
const CAST = 4.4;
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
 * The hero with the rod. The player casts, a ring closes slowly around the float, and only a pull at the
 * right moment catches the fish. Too early or too late, and the ring starts again.
 */
export class Fishing {
  readonly spots: FishingSpot[];
  /** What the line does. Null when it is not in the water. */
  phase: 'cast' | 'ring' | 'lost' | 'reel' | null = null;
  /** The kind on the line. The player sees it when it is caught. */
  fish: FishId = 'perch';
  /** Seconds that the ring takes, and seconds at its end in which a pull is perfect. */
  ring = 1;
  window = 1;
  /** Seconds until the ring is closed, or until something else is over. */
  left = 0;
  /** Where the float lies. */
  readonly float: Vec2 = { x: 0, z: 0 };
  /** Null at sea, where fish never run out. */
  private spot: FishingSpot | null = null;
  private rich = 0;
  /**
   * What decides the next fish at every spot, and at sea. It stays until that fish is caught or has eaten the
   * bait, so pulling early or casting again is no way to skip the common ones.
   */
  private readonly luck = new Map<number, number>();
  private warned = false;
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
  /** The float dips: in a moment a pull is perfect. */
  get warning(): boolean {
    return this.phase === 'ring' && this.left <= this.window + FISHING.warning;
  }
  /** A pull right now would catch the fish. */
  get perfect(): boolean {
    return this.phase === 'ring' && this.left <= this.window;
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
  private challenge(fish: FishId, rich: number): { ring: number; window: number } {
    const { ring, window } = challengeOf(fish, rich, this.level);
    return { ring, window: Math.min(FISHING.most, window * this.home.player.energy.perk('pull')) };
  }

  /** What the button does while the line is out. It does not tell when to pull: the ring does. */
  get offer(): Offer | null {
    if (!this.phase) return null;
    const label = { cast: 'Wait…', ring: 'Pull!', lost: 'It got away', reel: 'Got it!' }[this.phase];
    return { id: 'pull', label, ready: this.phase === 'ring', run: () => this.pull() };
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
    const { player, hero } = this.home;
    const rich = richness(distance(spot ?? hero.position, CAMP));
    return {
      id: 'cast',
      label: 'Cast',
      fishes: chancesOf(spot ? 'river' : 'sea', rich),
      ready: !player.stock.isFull('fish'),
      run: () => this.cast(spot, rich),
    };
  }

  /** Walking away takes the line out of the water. */
  stop(): void {
    if (!this.phase) return;
    this.phase = null;
    this.home.events.emit('changed', undefined);
  }

  step(dt: number): void {
    if (this.phase !== 'ring' && this.phase !== 'lost') return;
    this.left -= dt;
    if (this.phase === 'lost') {
      if (this.left <= 0) this.startRing();
      return;
    }
    if (this.warning && !this.warned) {
      this.warned = true;
      this.home.hero.move('fishStruggle', 1.6);
      this.home.events.emit('fishBites', { at: this.float });
    }
    if (this.left > 0) return;
    this.nextFish();
    this.lose(false);
  }
  /** The player pulls. Only a perfect pull catches something. */
  pull(): void {
    if (this.phase !== 'ring') return;
    if (!this.perfect) return this.lose(true);
    this.phase = 'reel';
    this.home.events.emit('changed', undefined);
    this.home.hero.perform('reel', {
      speed: 1.7,
      onImpact: () => this.land(),
      onDone: () => {
        if (this.phase === 'reel') this.stop();
      },
    });
  }
  private lose(early: boolean): void {
    const { hero, events } = this.home;
    this.phase = 'lost';
    this.left = FISHING.again;
    hero.move('fishIdle');
    events.emit('fishGone', { at: this.float, early });
  }

  private cast(spot: FishingSpot | null, rich: number): void {
    const { hero, rng, events } = this.home;
    Object.assign(this, { spot, rich, phase: 'cast' });
    this.home.holding = 'rod';
    const { position, heading } = hero;
    if (spot) {
      // The hero looks across the water, and the float lands past the middle.
      const away = distance(position, spot) || 1;
      const beyond = spot.half * 0.3;
      this.float.x = spot.x + ((spot.x - position.x) / away) * beyond + rng.range(-0.25, 0.25);
      this.float.z = spot.z + ((spot.z - position.z) / away) * beyond + rng.range(-0.25, 0.25);
    } else {
      this.float.x = position.x + Math.sin(heading) * CAST;
      this.float.z = position.z + Math.cos(heading) * CAST;
    }
    hero.look(this.float);
    hero.perform('cast', {
      speed: 1.5,
      onImpact: () => events.emit('floatLands', { at: this.float }),
      onDone: () => this.startRing(),
    });
    events.emit('changed', undefined);
  }
  /** Where the hero fishes: a spot, or the sea after the last one. */
  private get place(): number {
    return this.spot ? this.spots.indexOf(this.spot) : this.spots.length;
  }
  /** Another fish comes to the bait. */
  private nextFish(): void {
    this.luck.delete(this.place);
  }
  private startRing(): void {
    const luck = this.luck.get(this.place) ?? this.home.rng.int(0, 0xffffffff);
    this.luck.set(this.place, luck);
    this.fish = pickFish(this.spot ? 'river' : 'sea', this.rich, new Rng(luck));
    const { ring, window } = this.challenge(this.fish, this.rich);
    Object.assign(this, { phase: 'ring', ring, window, left: ring, warned: false });
    this.home.hero.move('fishIdle');
    this.home.events.emit('changed', undefined);
  }
  private land(): void {
    const { player, events, hero, rng } = this.home;
    const { spot, fish, rich, float: at } = this;
    if (spot) spot.fish -= 1;
    this.nextFish();
    const { gives, xp } = RARITIES[fishInfo(fish).rarity];
    const left = spot?.fish ?? Infinity;
    const gems = gemsFished(rich, rng);
    if (gems) {
      player.stock.gems += gems;
      events.emit('gemsFished', { at, to: hero.position, n: gems, left });
      player.gain('fishing', xp);
      return;
    }
    const most = gives + (player.meets({ skill: 'fishing', level: FISHING.more }) ? 1 : 0);
    let n = 0;
    while (n < most && player.stock.pick('fish')) n += 1;
    const size = sizeOf(fish, rich, rng);
    const news = player.noteFish(fish, size);
    events.emit('fishCaught', { at, to: hero.position, fish, size, news, left });
    events.emit('gained', { what: 'fish', n });
    player.gain('fishing', xp);
    player.reach('fish');
    if (!spot) player.reach('seafish');
  }
}
