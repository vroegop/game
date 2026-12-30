import { FISHING, SEA_FISHING, XP } from '../data';
import { distance, type Vec2 } from '../math';
import { levelOf } from '../rules/skills';
import type { HomeSim, Offer } from './home';
import { HOME_RIVER } from './island';

export interface FishingSpot extends Vec2 {
  /** From the middle to the bank. */
  half: number;
  /** Fish that are left today. */
  fish: number;
  /** Out at sea fish never run out, and they are larger. */
  sea?: boolean;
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

/** The hero with the rod: casts beside rippling water, waits for a bite, and the player pulls. */
export class Fishing {
  readonly spots: FishingSpot[];
  /** What the line does. Null when it is not in the water. */
  phase: 'cast' | 'wait' | 'bite' | 'reel' | null = null;
  spot: FishingSpot | null = null;
  /** Where the float lies. */
  readonly float: Vec2 = { x: 0, z: 0 };
  private left = 0;
  /** The player chose to fish at sea, until they move. */
  private atSea = false;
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
  /** Casts when there is something to catch here. Returns whether the hero is busy with it. */
  tryHere(): boolean {
    if (this.phase) return true;
    const { player } = this.home;
    const spot = this.near;
    if (!spot?.fish || !player.rod || player.stock.isFull('fish')) return false;
    this.cast(spot);
    return true;
  }
  /** What the button does while the line is out. */
  get offer(): Offer | null {
    if (!this.phase) return null;
    const biting = this.phase === 'bite';
    const label = biting ? 'Pull!' : this.phase === 'reel' ? 'Got it!' : 'Wait for a bite';
    return { id: 'pull', label, ready: biting, run: () => this.pull() };
  }
  /** Fishing at sea starts with the button, because it is possible everywhere. */
  get seaOffer(): Offer {
    const { player } = this.home;
    const able = levelOf(player.xp.fishing).level >= SEA_FISHING.level;
    const label = able ? 'Fish here' : `Fish here at fishing level ${SEA_FISHING.level}`;
    const run = () => {
      this.atSea = true;
    };
    return { id: 'cast', label, ready: able && !player.stock.isFull('fish'), run };
  }
  /** Casts again at sea, for as long as the player stays. */
  tryAgain(): boolean {
    if (this.phase) return true;
    if (!this.atSea || this.home.player.stock.isFull('fish')) return (this.atSea = false);
    const { position, heading } = this.home.hero;
    const [x, z] = [position.x + Math.sin(heading) * CAST, position.z + Math.cos(heading) * CAST];
    this.cast({ x, z, half: 0, fish: 1, sea: true });
    return true;
  }
  /** Walking away takes the line out of the water. */
  stop(): void {
    this.atSea = false;
    this.quit();
  }
  private quit(): void {
    if (!this.phase) return;
    this.phase = null;
    this.spot = null;
    this.home.events.emit('changed', undefined);
  }

  step(dt: number): void {
    this.left -= dt;
    if (this.left > 0) return;
    if (this.phase === 'wait') {
      this.phase = 'bite';
      this.left = FISHING.bite;
      this.home.hero.move('fishStruggle', 1.6);
      this.home.events.emit('fishBites', { at: this.float });
    } else if (this.phase === 'bite') {
      this.home.events.emit('fishGone', { at: this.float });
      this.waitForBite();
    }
  }
  /** The player pulls. Before a bite nothing happens. */
  pull(): void {
    if (this.phase !== 'bite') return;
    const { hero } = this.home;
    this.phase = 'reel';
    hero.perform('reel', {
      speed: 1.7,
      onImpact: () => this.land(),
      onDone: () => {
        if (this.phase === 'reel') this.quit();
      },
    });
  }

  private cast(spot: FishingSpot): void {
    const { hero, rng, events } = this.home;
    this.spot = spot;
    this.phase = 'cast';
    // The hero looks across the water, and the float lands past the middle.
    const away = distance(hero.position, spot) || 1;
    const beyond = spot.half * 0.3;
    this.float.x = spot.x + ((spot.x - hero.position.x) / away) * beyond + rng.range(-0.25, 0.25);
    this.float.z = spot.z + ((spot.z - hero.position.z) / away) * beyond + rng.range(-0.25, 0.25);
    hero.look(this.float);
    hero.perform('cast', {
      speed: 1.5,
      onImpact: () => events.emit('floatLands', { at: this.float }),
      onDone: () => this.waitForBite(),
    });
    events.emit('changed', undefined);
  }
  private waitForBite(): void {
    const { hero, player, rng } = this.home;
    const { level } = levelOf(player.xp.fishing);
    const quicker = Math.max(0.4, 1 - (level - 1) * FISHING.quicker);
    this.phase = 'wait';
    const [least, most] = (this.spot?.sea ? SEA_FISHING : FISHING).wait;
    this.left = rng.range(least, most) * quicker;
    hero.move('fishIdle');
  }
  private land(): void {
    const { player, events, hero } = this.home;
    const { spot, float } = this;
    if (!spot) return;
    const most = spot.sea
      ? SEA_FISHING.catch
      : player.meets({ skill: 'fishing', level: FISHING.pair })
        ? 2
        : 1;
    if (!spot.sea) spot.fish -= 1;
    let n = 0;
    while (n < most && player.stock.pick('fish')) n += 1;
    events.emit('fishCaught', { at: float, to: hero.position, left: spot.fish, atSea: !!spot.sea });
    events.emit('gained', { what: 'fish', n });
    player.gain('fishing', XP.fish * n);
    player.reach('fish');
    if (spot.sea) player.reach('seafish');
  }
}
