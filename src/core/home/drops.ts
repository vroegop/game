import {
  FLUXES,
  LANDMARK_IDS,
  regionInfo,
  SAND,
  SEED_FALL,
  type DeedId,
  type GoodId,
  type IsleId,
} from '../data';
import { distance, type Vec2 } from '../math';
import { BUILDABLE, HOME_RIVER, onLand } from './island';
import { LANDMARK_SPOTS } from './layout';
import type { Tree } from './plants';
import { inlandAt, outerAt } from './sea';
import type { HomeSim } from './home';

/** How far from the water flint lies. */
const FLINT_OFF = 0.7;
/** How far behind the fire of a landmark string lies. */
const STRING_OFF = 1.8;

/** What comes to lie in the world by itself: seeds under trees, flint on the river bank, and what the sea brings. */
export class Drops {
  /** Seconds until the next. */
  private readonly cooldown = { seed: 15, flint: 0, sand: 0 };
  private readonly home: HomeSim;

  constructor(home: HomeSim) {
    this.home = home;
  }
  update(dt: number): void {
    this.dropSeeds(dt);
    this.dropFlint(dt);
    this.dropSand(dt);
  }

  private dropSeeds(dt: number): void {
    this.cooldown.seed -= dt;
    if (this.cooldown.seed > 0) return;
    this.cooldown.seed = SEED_FALL.every;
    // Close enough for the player to come across.
    const trees = this.home.plants.near
      .around(this.home.hero.position, SEED_FALL.reach)
      .filter((p): p is Tree => p.type === 'tree');
    const lying = this.home.loose.filter((l) => l.what === 'seed').length;
    if (!trees.length || !this.home.player.quests.reached('pick') || lying >= SEED_FALL.most) return;
    const tree = this.home.rng.pick(trees);
    const angle = this.home.rng.range(0, Math.PI * 2);
    const at = { x: tree.x + Math.cos(angle) * 1.5, z: tree.z + Math.sin(angle) * 1.5 };
    if (this.isOpen(at, 0.3)) this.home.lay('seed', at);
  }
  /** Fine sand comes up on the beach close to the hero, and the sea takes back what they left behind. */
  private dropSand(dt: number): void {
    this.cooldown.sand -= dt;
    if (this.cooldown.sand > 0) return;
    this.cooldown.sand = SAND.every;
    const { player, loose, hero, rng } = this.home;
    for (let i = loose.length - 1; i >= 0; i--) {
      const one = loose[i]!;
      if (one.what === 'sand' && !one.own && !one.taken && distance(one, hero.position) > SAND.gone)
        loose.splice(i, 1);
    }
    if (!player.meets({ skill: 'smelting', level: FLUXES.sand.level })) return;
    if (loose.filter((l) => l.what === 'sand' && !l.own).length >= SAND.most) return;
    for (let tries = 0; tries < 12; tries++) {
      const angle = rng.range(0, Math.PI * 2);
      const away = rng.range(SAND.from, SAND.to);
      const at = { x: hero.position.x + Math.sin(angle) * away, z: hero.position.z + Math.cos(angle) * away };
      const inland = inlandAt(at.x, at.z);
      const isBeach = inland > 0.9 && inland < 2.6 && HOME_RIVER.edge(at.x, at.z) > 1;
      if (!isBeach || this.home.isBlocked(at, 0.4) || loose.some((l) => distance(l, at) < 1.2)) continue;
      return void this.home.lay('sand', at);
    }
  }
  /** While the player still needs flint, there is always some on the river bank. */
  private dropFlint(dt: number): void {
    const { stock, toolsToMake } = this.home.player;
    this.cooldown.flint -= dt;
    if (this.cooldown.flint > 0) return;
    this.cooldown.flint = 3;
    this.layString();
    if (stock.count('flint') < toolsToMake) this.washUp('flint', 1);
  }
  /**
   * A piece of string near every landmark, for whoever has no rod yet. There is only one in the world:
   * as soon as the player has it, the others are gone.
   */
  layString(): void {
    const { player, loose } = this.home;
    if (player.rod || player.stock.count('string')) {
      for (let i = loose.length - 1; i >= 0; i--)
        if (loose[i]!.what === 'string' && loose[i]!.taken === null) loose.splice(i, 1);
      return;
    }
    if (loose.some((l) => l.what === 'string')) return;
    for (const id of LANDMARK_IDS) {
      const { x, z, fire } = LANDMARK_SPOTS[id];
      // On the open side, just behind the fire.
      const away = distance(fire, { x, z });
      const behind = {
        x: fire.x + ((fire.x - x) / away) * STRING_OFF,
        z: fire.z + ((fire.z - z) / away) * STRING_OFF,
      };
      const at = this.home.ground.freeSpot(behind, 4);
      if (at) this.home.lay('string', at);
    }
  }
  /** Whether something wild can come up here: dry, not in the way, and nothing stands there. */
  canGrowAt(at: Vec2): boolean {
    return inlandAt(at.x, at.z) > 3 && HOME_RIVER.edge(at.x, at.z) > 1.2 && !this.home.isBlocked(at, 0.9);
  }
  private isOpen(at: Vec2, bank: number): boolean {
    return onLand(at.x, at.z, BUILDABLE, bank) && !this.home.fixed.around(at, 0.3).length;
  }
  /** Something lies on a bank, not too far from the hero. Returns how many, 0 when there are `most` already. */
  washUp(what: GoodId, most: number): number {
    if (this.home.loose.filter((l) => l.what === what && !l.own).length >= most) return 0;
    const { hero, rng } = this.home;
    const closest = distance(HOME_RIVER.nearest(hero.position), hero.position);
    const banks = HOME_RIVER.points.filter((p) => {
      const away = distance(p, hero.position);
      return away > 3 && away < closest + 12;
    });
    for (let tries = 0; tries < 40 && banks.length; tries++) {
      const point = rng.pick(banks);
      const at = HOME_RIVER.bank(point, rng.chance(0.5) ? 1 : -1, FLINT_OFF);
      const clear =
        onLand(at.x, at.z, BUILDABLE, FLINT_OFF * 0.8) &&
        (closest > 9 || !HOME_RIVER.between(hero.position, at)) &&
        !this.home.plants.near.around(at, 0.6).length &&
        this.home.fixed.around(at, 0.5).every((o) => HOME_RIVER.deep.includes(o)) &&
        this.home.pieces.list.every((p) => distance(p, at) >= 1.2);
      if (!clear) continue;
      this.home.lay(what, at);
      return 1;
    }
    return 0;
  }

  /** The sea leaves something of a far island on its beach, on the side closest to the hero. Returns how many. */
  washAshore(isle: IsleId): number {
    const { tide } = regionInfo(isle);
    if (!tide || !this.home.player.quests.did(tide.good as DeedId)) return 0;
    const { hero, rng } = this.home;
    const beaches: (Vec2 & { away: number })[] = [];
    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * Math.PI * 2;
      for (let away = 3; away < 320; away += 0.8) {
        const at = {
          x: hero.position.x + Math.sin(angle) * away,
          z: hero.position.z + Math.cos(angle) * away,
        };
        if (inlandAt(at.x, at.z) > 3) continue;
        beaches.push({ ...at, away });
        break;
      }
    }
    const closest = Math.min(...beaches.map(({ away }) => away));
    const free = beaches.filter(
      (at) =>
        at.away < closest + 12 &&
        outerAt(at) === isle &&
        !this.home.isBlocked(at, 0.4) &&
        this.home.loose.every((l) => distance(l, at) > 0.8),
    );
    const lying = this.home.loose.filter((l) => l.what === tide.good && outerAt(l) === isle).length;
    const spots = rng.shuffle(free).slice(0, Math.max(0, Math.min(tide.n, tide.n * 2 - lying)));
    for (const at of spots) this.home.lay(tide.good, at);
    return spots.length;
  }
}
