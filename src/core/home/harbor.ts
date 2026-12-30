import { HARBOR, XP } from '../data';
import type { HomeSim } from './home';
import { BREAKWATER, type Stone } from './sea';

/** The dock with its breakwater. The further it is built, the fewer boats a storm damages. */
export class Harbor {
  /** How far it is built. */
  level: number;
  /** The stones that lie in the sea now. */
  stones: readonly Stone[] = [];
  private readonly home: HomeSim;

  constructor(home: HomeSim, level: number) {
    this.home = home;
    this.level = Math.min(level, HARBOR.length - 1);
    this.lay();
  }

  get info() {
    return HARBOR[this.level]!;
  }
  /** The next step, or null when it is finished. */
  get next() {
    return HARBOR[this.level + 1] ?? null;
  }
  upgrade(): boolean {
    const { home, next } = this;
    const { player } = home;
    if (!next || !home.dock.open || player.stock.land !== 'home' || !player.stock.pay(next.cost))
      return false;
    this.level += 1;
    this.lay();
    home.events.emit('harborGrown', { level: this.level });
    player.gain('building', XP.harbor);
    player.reach('harbor', this.level);
    return true;
  }
  private lay(): void {
    this.stones = BREAKWATER.filter(({ step }) => step <= this.level);
  }
}
