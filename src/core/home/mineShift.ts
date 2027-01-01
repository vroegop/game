import { distance, type Vec2 } from '../math';
import type { Body } from '../sim/body';
import type { MinerId } from '../data';
import { atMine, CART } from './deepMine';
import type { HomeSim } from './home';
import { Trip } from './trip';
import type { Walker } from './walker';

const SPEED = 2;
/** Seconds down there before someone comes up with a load. */
const BELOW = [12, 26] as const;
/** Paces to the right of the rails, for the first, the second and the third of the crew. */
const LANES = [-1.15, 1.15, -1.75] as const;

/**
 * Someone at work in the Deep Mine, as the player sees it: they walk into the hill, and come up now and then to tip
 * something into the cart. What they really dig up is counted by `DeepMine`, also when nobody looks.
 */
export class MineShift {
  private part: 'go' | 'in' | 'below' | 'up' | 'tip' | 'stand' = 'go';
  private left = 0;
  private readonly home: HomeSim;
  private readonly body: Body;
  private readonly id: MinerId;
  private readonly trip: Trip;

  constructor(home: HomeSim, body: Body, walker: Walker, id: MinerId) {
    this.home = home;
    this.body = body;
    this.id = id;
    this.trip = new Trip(home, body, walker);
  }

  private get lane(): number {
    return LANES[Math.max(0, this.home.mine.crew.indexOf(this.id))] ?? 0;
  }
  private get front(): Vec2 {
    return atMine(this.lane * 1.2, 5.9);
  }
  private get beside(): Vec2 {
    return atMine(this.lane, 4.2);
  }
  private get mouth(): Vec2 {
    return atMine(Math.sign(this.lane) * 0.4, 1.7);
  }
  /** Whether they stand at the mine or are in it. */
  get isThere(): boolean {
    return this.part !== 'go';
  }

  begin(): void {
    this.part = 'go';
    this.trip.begin();
  }
  /** Comes out at once, to go to bed or to do something else. */
  leave(): void {
    const { body } = this;
    if (this.part !== 'go') body.place(this.home.freeSpot(this.front));
    body.hidden = false;
    this.part = 'go';
  }

  step(dt: number): void {
    const { body, home } = this;
    switch (this.part) {
      case 'go':
        if (this.trip.go(this.front, 0.6, dt)) this.part = 'stand';
        return;
      case 'stand':
        // With a full cart there is nothing to do but wait for the player.
        if (!home.mine.isFull) this.part = 'in';
        else if (this.to(this.beside, dt)) {
          body.move('idle');
          body.look(CART);
        }
        return;
      case 'in':
        if (!this.to(this.mouth, dt)) return;
        body.hidden = true;
        this.left = home.rng.range(...BELOW);
        this.part = 'below';
        return;
      case 'below':
        this.left -= dt;
        if (this.left > 0 && !home.mine.isFull) return;
        body.hidden = false;
        this.part = 'up';
        return;
      case 'up':
        if (!this.to(this.beside, dt)) return;
        this.part = 'tip';
        body.move('idle');
        body.look(CART);
        body.perform('use', {
          onImpact: () => home.events.emit('mineTipped', { at: CART }),
        });
        return;
      case 'tip':
        this.part = 'stand';
        return;
    }
  }
  /** Straight on, because the mouth of a mine is no ground that others walk on. */
  private to(at: Vec2, dt: number): boolean {
    const { body } = this;
    const d = distance(at, body.position);
    if (d < 0.08) return true;
    body.look(at);
    body.advance(Math.min(d, SPEED * dt));
    body.move('walk', SPEED / 2);
    return false;
  }
}
