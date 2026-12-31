import { BOATS, ISLE_IDS, ISLET_IDS, isleInfo, isletInfo, TREASURE } from '../data';
import { distance, type Vec2 } from '../math';
import { chestLoot } from '../rules/loot';
import type { Offer } from './home';
import { HOME_ISLAND, HOME_RIVER, ISLE_LANDS } from './island';
import { DOCK, inlandAt, ISLET_LANDS } from './sea';
import type { Surprises } from './surprises';

/** Paces around a treasure where nothing stands. */
const OPEN_GROUND = 1.3;
/** Nothing of the player lies on top of it. */
const FROM_HOME = 7;
const TRIES = 400;
/** Between the water of an islet and the rocks on it, which are renewed. */
const ISLET_BEACH = [2, 2.8] as const;

/** One buried chest at a time. A map says where it lies. */
export class Treasure {
  /** Where the cross is, or null without a map. */
  at: Vec2 | null;
  /** How far the hole is, 0 to 1. */
  dug = 0;
  /** The hero digs now. */
  digging = false;
  private readonly surprises: Surprises;

  constructor(surprises: Surprises, at: Vec2 | null) {
    this.surprises = surprises;
    this.at = at && { ...at };
  }

  /** The player got a map. */
  hide(): void {
    if (this.at) return;
    const { home } = this.surprises;
    this.at = this.findSpot();
    this.dug = 0;
    if (!this.at) return;
    home.explorer.reveal(this.at, TREASURE.reveals);
    home.events.emit('mapFound', { at: this.at });
    home.player.reach('treasuremap');
  }

  get isNear(): boolean {
    return !!this.at && distance(this.at, this.surprises.home.hero.position) < TREASURE.reach;
  }
  get offer(): Offer | null {
    if (!this.isNear || this.digging) return null;
    return { id: 'dig', label: 'Dig here', ready: true, run: () => this.dig() };
  }
  stop(): void {
    this.digging = false;
  }
  private dig(): void {
    const { at } = this;
    if (!at) return;
    const { hero, events } = this.surprises.home;
    this.digging = true;
    this.surprises.home.holding = 'shovel';
    hero.look(at);
    hero.perform('dig', {
      speed: 1.25,
      onImpact: () => {
        this.dug = Math.min(1, this.dug + 1 / TREASURE.blows);
        events.emit('dug', { at, part: this.dug });
      },
      onDone: () => {
        if (this.dug < 0.999 && this.digging) return this.dig();
        this.stop();
        if (this.dug >= 0.999) this.open(at);
      },
    });
  }
  private open(at: Vec2): void {
    const { surprises } = this;
    const { home, rng } = surprises;
    this.at = null;
    this.dug = 0;
    const loot = chestLoot('buried', surprises.taste, rng);
    home.hero.perform('cheer', { speed: 1.1 });
    home.events.emit('treasureFound', { at, loot });
    surprises.receive(loot, at);
    home.player.reach('dig');
  }

  /** Somewhere the player can walk to, or sail to with the boat they have. */
  private findSpot(): Vec2 | null {
    const { home, rng } = this.surprises;
    const { hero, boat, plants } = home;
    const lands: (() => Vec2 | null)[] = [];
    if (home.dock.open && boat.built)
      for (const id of ISLET_IDS) {
        const { at, radius } = isletInfo(id);
        lands.push(() => this.trySpot({ x: at[0], z: at[1] }, 0, radius + 3, ISLET_LANDS[id], ISLET_BEACH));
      }
    if (boat.info.reach > BOATS.raft.reach)
      for (const id of ISLE_IDS.filter((isle) => plants.outer[isle].known)) {
        const { at, radius } = isleInfo(id);
        lands.push(() => this.trySpot({ x: at[0], z: at[1] }, 0, radius, ISLE_LANDS[id]));
      }
    const from = HOME_ISLAND.inland(hero.position.x, hero.position.z) > 0 ? hero.position : DOCK;
    const near = () => this.trySpot(from, TREASURE.near, TREASURE.far, HOME_ISLAND);
    const abroad = lands.length > 0 && rng.chance(TREASURE.abroad) ? rng.pick(lands) : null;
    for (const land of [abroad, near, near]) {
      for (let i = 0; land && i < TRIES; i++) {
        const spot = land();
        if (spot) return spot;
      }
    }
    return null;
  }
  private trySpot(
    around: Vec2,
    least: number,
    most: number,
    land: { inland(x: number, z: number): number },
    [from, to]: readonly [number, number] = [5.5, Infinity],
  ): Vec2 | null {
    const { home, rng } = this.surprises;
    const angle = rng.range(0, Math.PI * 2);
    const away = Math.sqrt(rng.range(least ** 2, most ** 2));
    const at = { x: around.x + Math.sin(angle) * away, z: around.z + Math.cos(angle) * away };
    const inland = land.inland(at.x, at.z);
    if (inland < from || inland > to || HOME_RIVER.edge(at.x, at.z) < 2) return null;
    if (home.village.covers(at) || home.isBlocked(at, OPEN_GROUND)) return null;
    if (home.pieces.list.some((p) => distance(p, at) < FROM_HOME)) return null;
    // There is a way out to most sides.
    let open = 0;
    for (let i = 0; i < 8; i++) {
      const [x, z] = [at.x + Math.sin((i * Math.PI) / 4) * 3, at.z + Math.cos((i * Math.PI) / 4) * 3];
      if (inlandAt(x, z) > 1.5 && !home.isBlocked({ x, z }, 0.4)) open += 1;
    }
    return open >= 5 || (to < Infinity && open >= 3) ? at : null;
  }
}
