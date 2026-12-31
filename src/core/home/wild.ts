import {
  CROP_IDS,
  FIRST_WILD,
  OUTER_IDS,
  seedOf,
  WILD,
  WILD_XP,
  type CropId,
  type OuterId,
  isIslet,
  isleInfo,
  isletInfo,
} from '../data';
import { distance, type Vec2 } from '../math';
import type { HomeSim } from './home';
import { outerAt } from './sea';

export interface WildPlant extends Vec2 {
  crop: CropId;
}
export interface WildState {
  plants: WildPlant[];
  /** Crops whose first seeds came up on Homestead Isle. */
  first: CropId[];
}
export const newWild = (): WildState => ({ plants: [], first: [] });

/** From here the hero pulls one out while they walk. */
const REACH = 0.95;
/** Paces between two of them, and how far apart the first ones stand. */
const APART = 1.9;
const PATCH = 5;
/** Seconds between two looks at what opened. */
const EVERY = 1;

/** Wild crops, which give seeds. The first ones grow at home, and more of them across the water. */
export class Wild {
  /** Goes up when one comes or goes. */
  version = 0;
  readonly plants: WildPlant[];
  private readonly first: Set<CropId>;
  private untilLook = 0;
  private readonly home: HomeSim;

  constructor(home: HomeSim, { plants, first }: WildState) {
    this.home = home;
    this.plants = plants.map((plant) => ({ ...plant }));
    this.first = new Set(first);
  }
  save(): WildState {
    return { plants: this.plants.map((plant) => ({ ...plant })), first: [...this.first] };
  }

  step(dt: number): void {
    this.untilLook -= dt;
    if (this.untilLook > 0) return;
    this.untilLook = EVERY;
    const { player, fields, events } = this.home;
    // Nobody misses them before they can sow.
    if (!player.gear.hoe) return;
    if (!this.first.size) for (const id of OUTER_IDS) this.growOn(id, WILD[id].plants);
    for (const crop of CROP_IDS) {
      if (this.first.has(crop) || !fields.knows(crop)) continue;
      this.first.add(crop);
      const at = this.growFirst(crop);
      if (at) events.emit('wildCame', { crop, at });
    }
  }
  /** A new morning. Returns the crops that came back because the player had nothing left of them. */
  dawn(): CropId[] {
    if (!this.first.size) return [];
    for (const id of OUTER_IDS) this.growOn(id, WILD[id].back);
    const lost = [...this.first].filter((crop) => this.isGone(crop));
    for (const crop of lost) this.growFirst(crop);
    return lost;
  }
  /** Whether the player can never sow this again without help. */
  private isGone(crop: CropId): boolean {
    const { player, fields, loose } = this.home;
    const seed = seedOf(crop);
    return (
      !player.stock.everywhere(seed) &&
      !player.stock.everywhere(crop) &&
      !fields.beds.some(({ soil }) => soil.crop === crop) &&
      !loose.some(({ what }) => what === seed || what === crop) &&
      !this.plants.some((plant) => plant.crop === crop && !outerAt(plant))
    );
  }

  private growFirst(crop: CropId): Vec2 | null {
    const [x, z] = FIRST_WILD.at[crop];
    let middle: Vec2 | null = null;
    for (let i = 0; i < FIRST_WILD.plants; i++) {
      const at = this.placeNear(middle ?? { x, z }, null);
      if (!at) break;
      middle ??= at;
      this.add(crop, at);
    }
    return middle;
  }
  /** Up to so many new ones, as long as there is room for them. */
  private growOn(id: OuterId, most: number): void {
    const { crops, plants } = WILD[id];
    const { rng } = this.home;
    const standing = this.plants.filter((plant) => outerAt(plant) === id).length;
    const {
      at: [x, z],
      radius,
    } = isIslet(id) ? isletInfo(id) : isleInfo(id);
    for (let i = 0; i < Math.min(most, plants - standing); i++) {
      for (let tries = 0; tries < 30; tries++) {
        const angle = rng.range(0, Math.PI * 2);
        const away = Math.sqrt(rng.next()) * radius * 0.85;
        const at = { x: x + Math.cos(angle) * away, z: z + Math.sin(angle) * away };
        if (outerAt(at) !== id || !this.isFree(at)) continue;
        this.add(rng.pick(crops), at);
        break;
      }
    }
  }
  /** Looks further and further away from a place. */
  private placeNear(from: Vec2, land: OuterId | null): Vec2 | null {
    const { rng } = this.home;
    for (let tries = 0; tries < 160; tries++) {
      const far = PATCH * (0.4 + tries / 20);
      const at = { x: from.x + rng.range(-far, far), z: from.z + rng.range(-far, far) };
      if (outerAt(at) === land && this.isFree(at)) return at;
    }
    return null;
  }
  private isFree(at: Vec2): boolean {
    return this.home.canGrowAt(at) && this.plants.every((plant) => distance(plant, at) > APART);
  }
  private add(crop: CropId, { x, z }: Vec2): void {
    this.plants.push({ crop, x, z });
    this.version += 1;
  }

  /** The hero walks past, and pulls out what is ripe. */
  walkOver(): void {
    const { hero, player, rng, events } = this.home;
    const i = this.plants.findIndex((plant) => distance(plant, hero.position) < REACH);
    if (i < 0) return;
    const { crop, x, z } = this.plants[i]!;
    const seed = seedOf(crop);
    if (player.stock.isFull(seed)) return this.home.refuse(seed);
    this.plants.splice(i, 1);
    this.version += 1;
    const outer = outerAt({ x, z });
    const n = outer ? rng.int(...WILD[outer].gives) : FIRST_WILD.gives;
    const first = !player.quests.did('wild');
    this.home.scatter(seed, n, { x, z });
    events.emit('wildPicked', { at: { x, z }, crop, n, first });
    player.gain('farming', WILD_XP);
    player.reach('wild');
  }

  /** The closest one of a crop that the player can walk to, or else sail to. */
  nearest(crop: CropId): WildPlant | null {
    const { position } = this.home.hero;
    const here = outerAt(position);
    const all = this.plants.filter((plant) => plant.crop === crop);
    const close = all.filter((plant) => outerAt(plant) === here);
    let best: WildPlant | null = null;
    for (const plant of close.length ? close : all)
      if (!best || distance(plant, position) < distance(best, position)) best = plant;
    return best;
  }
}
