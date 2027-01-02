import { FIND_LEVELS, POWDER } from '../data';
import { distance, headingTo, type Vec2 } from '../math';
import type { HomeSim, Offer } from './home';
import type { Rock } from './plants';

/** How close to the edge of a deposit the hero has to be. */
const CLOSE = 1.3;

/** Kegs of powder for large deposits, a few every day. */
export class Powder {
  /** Kegs that were used since the player slept. */
  used: number;
  /** The keg that burns. */
  lit: { rock: Rock; at: Vec2; left: number } | null = null;
  private readonly home: HomeSim;

  constructor(home: HomeSim, used: number) {
    this.home = home;
    this.used = used;
  }

  get left(): number {
    return Math.max(0, POWDER.aDay - this.used);
  }
  private get rock(): Rock | null {
    const { home } = this;
    const { position } = home.hero;
    const near = home.plants.near.around(position, CLOSE);
    const fits = (p: (typeof near)[number]): p is Rock =>
      p.type === 'rock' && p.whole >= POWDER.from && p.loads > 1 && home.masters(p);
    return near.find(fits) ?? null;
  }
  get offer(): Offer | null {
    const { player, hero } = this.home;
    if (this.lit || !this.left || !player.meets(FIND_LEVELS.powder)) return null;
    const { rock } = this;
    if (!rock || (hero.busy && hero.action?.move !== 'mine')) return null;
    const label = this.left === 1 ? 'Blast, last keg today' : `Blast (${this.left} kegs)`;
    return { id: 'powder', label, ready: true, run: () => this.light(rock) };
  }
  private light(rock: Rock): void {
    const { home } = this;
    const { hero, events } = home;
    home.restFor(POWDER.fuse + 0.5);
    hero.look(rock);
    home.holding = null;
    const way = headingTo(rock, hero.position);
    const d = Math.min(distance(rock, hero.position), rock.r) * 0.35;
    const at = { x: rock.x + Math.sin(way) * d, z: rock.z + Math.cos(way) * d };
    this.used += 1;
    this.lit = { rock, at, left: POWDER.fuse };
    hero.perform('use', { speed: 1.4 });
    events.emit('kegLit', { at, seconds: POWDER.fuse });
  }
  step(dt: number): void {
    const { lit, home } = this;
    if (!lit || (lit.left -= dt) > 0) return;
    this.lit = null;
    const { rock, at } = lit;
    if (!home.plants.has(rock)) return;
    home.events.emit('kegBursts', { at });
    home.breakLoads(rock, POWDER.breaks);
    home.takeTool('pick');
    home.player.reach('blast');
  }
}
