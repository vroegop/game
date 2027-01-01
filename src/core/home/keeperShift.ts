import { livestockInfo, type FeedId, type GoodId, type KeeperId } from '../data';
import { distance, type Vec2 } from '../math';
import type { Body } from '../sim/body';
import type { HomeSim } from './home';
import { troughOf, type Barn, type Critter } from './livestock';
import { Trip } from './trip';
import type { Walker } from './walker';

/** Paces from the middle of a chest to where they reach it. */
const AT_CHEST = 1.5;
const AT_TROUGH = 1.1;
/** Seconds that they stand still between two things. */
const PAUSE = [1.5, 5] as const;
/** Seconds after which they give up on something that they cannot reach. */
const PATIENCE = 14;

type Part = 'go' | 'pause' | 'toAnimal' | 'toFeed' | 'toTrough' | 'toChest' | 'toFriend';

/**
 * Somebody who looks after animals, as the player sees it: with a basket from one to the next and to the chest, with
 * crops to the trough, and a brush for who wants one. What nobody sees is counted by `Keepers`.
 */
export class KeeperShift {
  private part: Part = 'go';
  private wait = 0;
  private tries = 0;
  private barn: Barn | null = null;
  private critter: Critter | null = null;
  private crop: FeedId | null = null;
  /** What they gathered on this round. It counts as in the chest already. */
  private basket: { good: GoodId; n: number } | null = null;
  private readonly home: HomeSim;
  private readonly body: Body;
  private readonly walker: Walker;
  private readonly id: KeeperId;
  private readonly trip: Trip;

  constructor(home: HomeSim, body: Body, walker: Walker, id: KeeperId) {
    this.home = home;
    this.body = body;
    this.walker = walker;
    this.id = id;
    this.trip = new Trip(home, body, walker);
  }
  /** For the renderer: what lies in their basket. */
  get carrying(): GoodId | null {
    return this.basket?.good ?? (this.part === 'toTrough' ? this.crop : null);
  }

  begin(): void {
    this.start('go');
    this.barn = null;
    this.trip.begin();
  }
  leave(): void {
    this.barn = this.critter = this.crop = this.basket = null;
    this.start('go');
  }

  step(dt: number): void {
    const { body, home } = this;
    const { keepers } = home.livestock;
    const mine = keepers.of(this.id);
    if (!this.barn || !mine.includes(this.barn)) {
      this.leave();
      this.barn = mine.find((barn) => keepers.hasWork(barn)) ?? mine[0] ?? null;
      this.trip.begin();
    }
    const { barn } = this;
    if (!barn) return body.move('idle');
    this.tries += dt;
    if (this.part !== 'go' && this.part !== 'pause' && this.tries > PATIENCE) this.pause();
    switch (this.part) {
      case 'go':
        if (this.trip.go(troughOf(barn), 1.8, dt)) this.pause(0.4);
        return;
      case 'pause':
        body.move('idle');
        this.wait -= dt;
        if (this.wait <= 0) this.choose(barn, mine);
        return;
      case 'toAnimal':
        return this.toAnimal(dt);
      case 'toFeed':
        if (this.toChest(barn, dt)) body.perform('use', { onDone: () => this.start('toTrough') });
        return;
      case 'toTrough':
        return this.toTrough(barn, dt);
      case 'toChest':
        if (this.toChest(barn, dt)) this.unload();
        return;
      case 'toFriend':
        return this.toFriend(dt);
    }
  }

  /** What to do next: first what the animals have, then their food, and then somebody else's. */
  private choose(barn: Barn, mine: readonly Barn[]): void {
    const { livestock, rng } = this.home;
    const { keepers } = livestock;
    this.critter = this.nearest(livestock.of(barn).filter((critter) => keepers.canTake(critter)));
    if (this.critter) return this.start('toAnimal');
    if (this.basket) return this.start('toChest');
    this.crop = keepers.isLow(barn) ? keepers.cropFor(barn) : null;
    if (this.crop) return this.start('toFeed');
    const other = mine.find((one) => one !== barn && keepers.hasWork(one));
    // Without work they go by all of their homes, and stay a little with each.
    if (other || (mine.length > 1 && rng.chance(0.15))) {
      this.barn = other ?? mine[(mine.indexOf(barn) + 1) % mine.length]!;
      this.start('go');
      return this.trip.begin();
    }
    const friends = livestock.of(barn);
    if (!friends.length || rng.chance(0.35)) return this.pause();
    this.critter = rng.pick(friends);
    this.start('toFriend');
  }
  private nearest(critters: readonly Critter[]): Critter | null {
    const away = ({ body }: Critter) => distance(body.position, this.body.position);
    return [...critters].sort((a, b) => away(a) - away(b))[0] ?? null;
  }
  /** Walks up to an animal, which waits for them. */
  private reach(critter: Critter, dt: number): boolean {
    const { livestock } = this.home;
    if (!livestock.list.includes(critter)) {
      this.pause();
      return false;
    }
    if (livestock.tended !== critter) livestock.calm(critter);
    const { position } = critter.body;
    if (!this.walker.walk(position, livestockInfo(critter.who).reach + 0.15, dt)) return false;
    this.stand(position);
    return true;
  }
  private toAnimal(dt: number): void {
    const { critter, home, body } = this;
    const { keepers } = home.livestock;
    // The hero was faster.
    if (!critter || !keepers.canTake(critter)) return this.pause(0.2);
    if (!this.reach(critter, dt)) return;
    body.perform('pickUp', {
      speed: 1.3,
      onImpact: () => {
        const n = keepers.take(critter);
        if (!n) return;
        critter.petted += 1;
        this.basket = { good: livestockInfo(critter.who).gives, n: (this.basket?.n ?? 0) + n };
      },
      onDone: () => this.pause(0.1),
    });
  }
  private toFriend(dt: number): void {
    const { critter, body, home } = this;
    if (!critter || !this.reach(critter, dt)) return;
    const { who } = critter;
    body.perform(who === 'hen' ? 'sow' : 'use', {
      onImpact: () => {
        if (who !== 'hen') critter.petted += 1;
        home.events.emit('keeperFusses', { at: { ...critter.body.position }, who });
      },
      onDone: () => this.pause(),
    });
  }
  private toTrough(barn: Barn, dt: number): void {
    const { body, crop, home } = this;
    const trough = troughOf(barn);
    if (!crop) return this.pause();
    if (!this.walker.walk(trough, AT_TROUGH, dt)) return;
    this.stand(trough);
    body.perform('sow', {
      onImpact: () => home.livestock.keepers.feed(barn, crop, body.position),
      onDone: () => {
        this.crop = null;
        this.pause(0.6);
      },
    });
  }
  /** To the nearest chest. Far away from every one they only go through the moves. */
  private toChest(barn: Barn, dt: number): boolean {
    const chest = this.home.pieces.nearest('chest', barn);
    if (!chest || distance(chest, barn) > PATIENCE) return true;
    if (!this.walker.walk(chest, AT_CHEST, dt)) return false;
    this.stand(chest);
    return true;
  }
  private unload(): void {
    const { body, home } = this;
    body.perform('use', {
      onImpact: () => {
        const { basket } = this;
        if (!basket) return;
        this.basket = null;
        home.events.emit('keeperBrought', { at: { ...body.position }, goods: { [basket.good]: basket.n } });
      },
      onDone: () => this.pause(),
    });
  }
  private stand(at: Vec2): void {
    this.body.move('idle');
    if (distance(at, this.body.position) > 0.1) this.body.look(at);
  }
  private pause(seconds = this.home.rng.range(...PAUSE)): void {
    this.wait = seconds;
    this.start('pause');
  }
  private start(part: Part): void {
    this.part = part;
    this.tries = 0;
    this.walker.forget();
  }
}
