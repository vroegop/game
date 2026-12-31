import { FIRE, FUEL, FUEL_IDS, type GoodId } from '../data';
import { distance, type Vec2 } from '../math';
import type { Camp } from './camps';
import type { HomeSim } from './home';

/** A campfire that the player keeps burning, by its place. */
export interface HearthState extends Vec2 {
  /** 0 when it is out. */
  wood: number;
}

/** From this close the hero can put wood on a fire. Cooking works from a little further. */
const REACH = 2.3;
const isAt = (a: Vec2, b: Vec2) => a.x === b.x && a.z === b.z;

/** The wood on every campfire where the player has a home. All other fires burn by themselves. */
export class Hearths {
  private readonly home: HomeSim;
  private kept: HearthState[];
  private seen = -1;

  constructor(home: HomeSim, state: readonly HearthState[]) {
    this.home = home;
    this.kept = state.map((h) => ({ ...h }));
  }
  save(): HearthState[] {
    return this.kept.map((h) => ({ ...h }));
  }

  get list(): readonly HearthState[] {
    return this.kept;
  }
  /** The wood on a fire. Null when it burns by itself. */
  at(fire: Vec2): HearthState | null {
    return this.kept.find((h) => isAt(h, fire)) ?? null;
  }
  isLit(fire: Vec2): boolean {
    return this.at(fire)?.wood !== 0;
  }
  /** The fire beside the player's nearest bed. */
  get own(): HearthState | null {
    const { camps, ownBed } = this.home;
    const camp = ownBed && camps.of(ownBed);
    return camp && this.at(camp);
  }
  /** Whether the player cannot sleep, because their own fire is out. */
  get isCold(): boolean {
    return this.own?.wood === 0;
  }
  nights({ wood }: HearthState): number {
    return Math.ceil(wood / FIRE.perDay);
  }
  isLow(hearth: HearthState): boolean {
    return this.nights(hearth) <= FIRE.low;
  }

  /** The campfire that the hero stands at. The Great Fire is not one. */
  get near(): Camp | null {
    const { camps, hero, kitchen } = this.home;
    const camp = camps.nearest(hero.position);
    return isAt(kitchen.fire, camp) && distance(camp, hero.position) < REACH ? camp : null;
  }

  /** The player got a home somewhere, or a campfire is gone. */
  update(): void {
    const { pieces, camps } = this.home;
    if (pieces.version === this.seen) return;
    this.seen = pieces.version;
    this.kept = this.kept.filter((h) => camps.list.some((camp) => isAt(camp, h)));
    for (const camp of camps.list)
      if (camp.open && !this.at(camp)) this.kept.push({ x: camp.x, z: camp.z, wood: FIRE.first });
  }

  /** What the player has that burns. Plain wood always shows. */
  get fuels(): GoodId[] {
    const { stock } = this.home.player;
    return FUEL_IDS.filter((good) => good === 'wood' || stock.count(good) > 0);
  }
  hasRoom(good: GoodId): boolean {
    const hearth = this.near && this.at(this.near);
    return !!hearth && hearth.wood > 0 && hearth.wood + FUEL[good]! <= FIRE.holds;
  }
  canAdd(good: GoodId): boolean {
    return this.hasRoom(good) && this.home.player.stock.count(good) > 0;
  }
  /** One piece on the fire where the hero stands. Returns false when that is not possible. */
  add(good: GoodId, delay = 0): boolean {
    const { home, near } = this;
    if (!near || !this.hasRoom(good) || !home.player.stock.use(good)) return false;
    this.at(near)!.wood += FUEL[good]!;
    home.toss(good, near, 0.5, 1.1, delay);
    home.events.emit('woodAdded', { at: { x: near.x, z: near.z }, good, delay });
    return true;
  }
  /** As much plain wood as fits. Better wood burns longer, but nobody should lose it by accident. */
  fill(): boolean {
    let n = 0;
    while (this.add('wood', n * 0.07)) n += 1;
    return n > 0;
  }
  /** Makes a new fire. It takes a moment, and walking away stops it. */
  light(): void {
    const { home, near } = this;
    if (!near || this.isLit(near) || !home.player.stock.has(FIRE.light)) return;
    const { hero, player, events } = home;
    const hearth = this.at(near)!;
    home.holding = null;
    hero.look(hearth);
    hero.perform('stir', {
      speed: 1.1,
      onDone: () => {
        if (hearth.wood || !player.stock.pay(FIRE.light)) return;
        hearth.wood = FIRE.light.wood;
        events.emit('campfireLit', { at: { x: hearth.x, z: hearth.z } });
      },
    });
  }

  /** A night passed. Tells how the fire is beside the bed where the player woke up. */
  burnDown(): void {
    for (const hearth of this.kept) hearth.wood = Math.max(0, hearth.wood - FIRE.perDay);
    const { own } = this;
    if (own && this.isLow(own)) this.home.events.emit('campfireLow', { nights: this.nights(own) });
  }
}
