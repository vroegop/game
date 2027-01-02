import { ELDER, ELDERS, SWING, TIMBER, TOOL_POWER, WOOD_IDS, type WoodId } from '../data';
import { distance, headingTo, type Vec2 } from '../math';
import type { Round } from '../rules/near';
import type { HomeSim, Offer } from './home';
import { edgeOf, firstFree } from './oldPlaces';

export interface ElderState {
  /** Which of its places it stands on. */
  spot: number;
  /** Pieces of heartwood in it. */
  left: number;
  /** The player was there. */
  found: boolean;
}
export type EldersState = Partial<Record<WoodId, ElderState>>;

/** The oldest tree of a wood. Nobody can fell it, and its heart grows back. */
export class Elder implements Round {
  readonly id: WoodId;
  readonly info: (typeof ELDERS)[WoodId];
  readonly x: number;
  readonly z: number;
  readonly r = ELDER.radius;
  readonly spot: number;
  left: number;
  found: boolean;
  /** Blows on the piece that comes out next. */
  blows = 0;
  working = false;
  private readonly home: HomeSim;

  constructor(home: HomeSim, id: WoodId, state: ElderState | undefined) {
    this.home = home;
    this.id = id;
    this.info = ELDERS[id];
    const { spots } = this.info;
    this.spot = state?.spot ?? firstFree(home, spots, ELDER.clear);
    const [x, z] = spots[this.spot] ?? spots[0];
    this.x = x;
    this.z = z;
    this.left = state?.left ?? ELDER.holds;
    this.found = state?.found ?? false;
  }

  get isNear(): boolean {
    return distance(this, this.home.hero.position) < this.r + ELDER.reach;
  }
  /** Why the hero cannot cut it, or an empty string. */
  private get problem(): string {
    const { player } = this.home;
    const { needs } = this.info;
    if (!player.meets(needs)) return `Opens at woodcutting ${needs.level}`;
    if (player.gear.axe < Math.max(1, TIMBER[this.id].tier)) return 'Your axe is not sharp enough';
    return this.left ? '' : 'Its heart grows back at night';
  }
  get offer(): Offer | null {
    if (!this.isNear || this.working) return null;
    const { problem } = this;
    if (problem) return { id: 'heartwood', label: problem, ready: false, run: () => undefined };
    return { id: 'heartwood', label: 'Cut heartwood', ready: true, run: () => this.cut() };
  }

  /** Blow after blow, until it is empty or the player walks away. */
  private cut(): void {
    const { home } = this;
    const { player, hero } = home;
    if (this.problem) return;
    if (player.stock.isFull('heartwood')) return home.refuse('heartwood');
    this.working = true;
    home.takeTool('axe');
    hero.look(this);
    const at = edgeOf(this, this.r, hero.position);
    hero.perform('chop', {
      speed: player.speed('woodcutting') * SWING.chop,
      onImpact: () => {
        // A better axe than the one it takes saves blows, as with every tree.
        const { tier } = TIMBER[this.id];
        this.blows += TOOL_POWER[player.gear.axe] / TOOL_POWER[Math.max(1, tier) as 1];
        home.events.emit('elderHit', { elder: this.id, at, part: Math.min(1, this.blows / ELDER.blows) });
        if (this.blows >= ELDER.blows - 0.01) this.give(at);
      },
      onDone: () => {
        if (this.working && this.left > 0) return this.cut();
        this.stop();
      },
    });
  }
  private give(at: Vec2): void {
    const { home, id } = this;
    const { player, rng, events } = home;
    this.blows = 0;
    this.left -= 1;
    const heading = headingTo(this, at);
    const out = { x: at.x + Math.sin(heading) * 0.5, z: at.z + Math.cos(heading) * 0.5 };
    const first = !player.quests.did('heartwood');
    events.emit('heartwoodCut', { elder: id, at, left: this.left, first });
    home.scatter('heartwood', 1, out);
    home.scatter(id, ELDER.logs, out);
    if (rng.chance(ELDER.mushroom)) home.scatter('mushroom', 1, out);
    player.labour('woodcutting', Math.max(ELDER.leastXp, TIMBER[id].xp * ELDER.xp));
    player.reach('heartwood');
  }
  stop(): void {
    this.working = false;
  }
}

/** One for every wood. */
export class Elders {
  readonly list: readonly Elder[];
  private readonly home: HomeSim;

  constructor(home: HomeSim, state: EldersState) {
    this.home = home;
    this.list = WOOD_IDS.map((id) => new Elder(home, id, state[id]));
  }
  /** Those where nothing happened choose their place again, so the player can build there until then. */
  save(): EldersState {
    const known = this.list.filter(({ found, left }) => found || left < ELDER.holds);
    return Object.fromEntries(known.map(({ id, spot, left, found }) => [id, { spot, left, found }]));
  }

  get found(): readonly Elder[] {
    return this.list.filter(({ found }) => found);
  }
  get offer(): Offer | null {
    return this.list.find(({ isNear }) => isNear)?.offer ?? null;
  }
  /** Nobody builds here. */
  covers(at: Vec2): boolean {
    return this.list.some((elder) => distance(elder, at) < ELDER.clear);
  }
  update(): void {
    const { hero, player, events } = this.home;
    for (const elder of this.list) {
      if (elder.found || distance(elder, hero.position) > ELDER.finds) continue;
      elder.found = true;
      const found = this.found.length;
      events.emit('elderFound', { elder: elder.id, found });
      player.reach('elders', found);
    }
  }
  stop(): void {
    for (const elder of this.list) elder.stop();
  }
  /** A piece grows back in the night. */
  dawn(): void {
    for (const elder of this.list) elder.left = Math.min(ELDER.holds, elder.left + ELDER.grows);
  }
}
