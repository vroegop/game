import {
  ARROW_WOOD,
  arrowCost,
  clientInfo,
  ARROWS,
  FEATHERED,
  entries,
  FORGE_BLOWS,
  FORGE_SHOWN,
  FORGE_SPOTS,
  BAR_IDS,
  GRADE,
  MASTER_NAME_COUNT,
  type Grade,
  HOT,
  forgedFor,
  isJewelSlot,
  isToolSlot,
  itemInfo,
  NAIL_BLOWS,
  NAILS,
  NEEDLE,
  PRACTICE,
  RUNES,
  TIER,
  WEAPON_IDS,
  WEAPONS,
  type ArmourSlot,
  type Goods,
  type ItemId,
  type ItemInfo,
  type NailBarId,
  type Needs,
  type RuneId,
  type SlotId,
  type WeaponId,
  type GeodeId,
} from '../data';
import { angleDelta, damp, distance, headingTo, type Vec2 } from '../math';
import { levelOf } from '../rules/skills';
import type { Copy } from '../rules/items';
import type { Action } from '../sim/body';
import type { HomeSim, Offer } from './home';
import { HotMetal } from './hotMetal';
import { costOfOrder, shapeOf, type Order, type Recipe } from './orders';
import type { Piece } from './pieces';

/** What it takes to make something at the anvil. */
export interface Craft {
  id: ItemId;
  cost: Goods;
  /** What the player has to be good enough at: to make it, and to hold it. */
  needs: readonly Needs[];
  /** Those of them that are still too much. */
  locks: readonly Needs[];
  isOpen: boolean;
}

/** The camera looks from this side. */
const CAMERA = Math.PI / 4;
/** How far from the middle the hero stands to work. */
const BESIDE = 1.2;
/** How far the hero turns to the left of what the hammer has to hit. */
const HAMMER_SIDE = 0.24;
/** An anvil has its own fire, so there are two places to turn to. */
export interface ForgeSpots {
  metal: Vec2;
  fire: Vec2;
  /** How the anvil is turned, as an angle. */
  turn: number;
}
export function spotsOf({ x, z, turn }: Piece): ForgeSpots {
  const angle = (turn * Math.PI) / 2;
  const at = (side: number) => ({ x: x + Math.cos(angle) * side, z: z - Math.sin(angle) * side });
  return { metal: at(FORGE_SPOTS.metal), fire: at(FORGE_SPOTS.fire), turn: angle };
}

/** What the hero makes at the anvil, and what they learn at the practice dummy. */
export class Smithy {
  /** What is on the anvil now, and the blow that belongs to it. */
  private forging: {
    item: ItemInfo;
    anvil: Piece;
    spots: ForgeSpots;
    blow: Action | null;
    /** For somebody in Torben's book. */
    order?: { order: Order; recipe: Recipe };
  } | null = null;
  /** The metal that waits for the right moment, for whoever is good enough to see it. */
  hot: HotMetal | null = null;
  /** Where the hero walks to around the anvil first, and for how long. */
  private goal: number | null = null;
  private walked = 0;
  private told = '';
  /** What the hero is turned to. */
  private place: 'fire' | 'anvil' = 'fire';
  /** Seconds that the player pushes the stick, to walk away from it. */
  private pushed = 0;
  /** The blow of small work, such as nails. */
  private small: Action | null = null;
  /** The lesson came back. */
  private helps = false;
  /** Blows beside the right moment, one after the other. */
  private misses = 0;
  /** Seconds that the finished piece still lies there. */
  private showing = 0;
  private shownAt: Vec2 | null = null;
  private readonly home: HomeSim;

  constructor(home: HomeSim) {
    this.home = home;
  }
  /** Whoever went on with something else has the item at once, or finds hot metal as it was before. */
  update(dt: number): void {
    const { home, forging, hot } = this;
    const { hero } = home;
    this.showing = Math.max(0, this.showing - dt);
    if (!hot) {
      if (forging && hero.action !== forging.blow) this.endForging();
      return;
    }
    if (home.isPlanning || home.night.now) return this.leave();
    // Nothing else begins while the metal waits.
    home.still = -9;
    if (this.goal !== null) return this.stepAside(dt);
    if (hero.action !== forging?.blow) return this.leave();
    if (home.sheetOpen) return;
    this.pushed = home.input.amount > 0.5 && !hot.struck ? this.pushed + dt : 0;
    if (this.pushed > HOT.leaves) return this.leave();
    hot.pass(dt);
    const place = hot.inFire ? 'fire' : 'anvil';
    if (!hot.struck && place !== this.place) this.turnTo(place);
    if (hot.missed >= HOT.idle) this.helps = true;
    this.tellLesson(hot);
  }
  /** What the lesson says changes with the metal. */
  private tellLesson({ inFire, isGold, last, struck }: HotMetal): void {
    const now = this.teaches ? `${inFire}${isGold}${last}${struck}` : '';
    if (now === this.told) return;
    this.told = now;
    this.home.events.emit('changed', undefined);
  }
  /** Everything that it takes is still there, because it is paid for once it is done. */
  leave(): void {
    if (!this.hot) return;
    this.forging = this.hot = this.goal = null;
    this.home.hero.stop();
    this.home.still = -0.3;
    this.home.takeTool('axe');
    this.home.events.emit('forgingLeft', undefined);
  }
  /** Before something else is made. */
  private putDown(): void {
    if (this.hot) this.leave();
    else this.endForging();
  }
  /** Whether the game explains when to strike: the first time, and again for whoever waits or keeps missing. */
  get teaches(): boolean {
    return this.hot !== null && (this.helps || this.isLearning);
  }
  private get isLearning(): boolean {
    return !this.home.player.quests.did('fine') && this.home.player.quests.times('goodblow') < FORGE_BLOWS;
  }
  /** Whether the hero wears the gloves of a smith. */
  get isWorking(): boolean {
    const { action } = this.home.hero;
    return !!this.forging || this.showing > 0 || (action !== null && action === this.small);
  }
  get isWalking(): boolean {
    return this.goal !== null;
  }
  /** The anvil that the player looks at: while the metal is hot, and until they have seen what it became. */
  get watched(): Vec2 | null {
    if (this.hot) return this.forging?.anvil ?? null;
    return this.showing ? this.shownAt : null;
  }
  /** What it takes to forge something, or null when nobody can. */
  craftOf(id: ItemId): Craft | null {
    const { forge } = itemInfo(id);
    if (!forge) return null;
    const { cost, needs } = forge;
    const locks = needs.filter((need) => !this.home.player.meets(need));
    return { id, cost, needs, locks, isOpen: !locks.length };
  }
  /** The next metal after what the player wears or works with. Null when it is the best there is. */
  nextFor(slot: SlotId): Craft | null {
    const next = forgedFor(slot).find((item) => this.home.player.items.tierOf(slot) < item.tier);
    return next ? this.craftOf(next.id) : null;
  }
  /** Why something cannot be forged, apart from its price and levels, or an empty string. */
  forgeProblem(id: ItemId): string {
    const { items } = this.home.player;
    const { forge } = itemInfo(id);
    if (forge?.needle && !this.hasNeedle) return 'Make a needle first';
    return items.hasRoomFor(id) ? '' : 'Your gear bag is full';
  }
  /** Something is paid for once it is done, so nothing is lost when the game closes halfway. */
  forge(id: ItemId): boolean {
    this.putDown();
    const { hero, player, events } = this.home;
    const craft = this.craftOf(id);
    const anvil = this.home.pieces.nearest('anvil', hero.position);
    if (!craft?.isOpen || !anvil || this.forgeProblem(id) || !player.stock.has(craft.cost)) return false;
    const spots = this.begin(anvil);
    if (this.glows(id)) {
      this.forging = { item: itemInfo(id), anvil, spots, blow: null };
      this.heatUp();
      return true;
    }
    const blow = (n: number): void => {
      hero.perform('hammer', {
        speed: 1.5,
        onImpact: () => events.emit('forgeBlow', { at: spots.metal }),
        onDone: () => (n < FORGE_BLOWS ? blow(n + 1) : this.endForging(true)),
      });
      this.forging = { item: itemInfo(id), anvil, spots, blow: hero.action };
    };
    blow(1);
    return true;
  }
  /** The same for somebody in Torben's book. It is paid for once it is done, too. */
  forgeOrder(order: Order, recipe: Recipe): boolean {
    this.putDown();
    const { player, pieces, hero, orders } = this.home;
    const { thing } = clientInfo(order.client);
    const anvil = pieces.nearest('anvil', hero.position);
    if (!anvil || !orders.open.includes(order) || orders.problem(recipe)) return false;
    if (!player.stock.has(costOfOrder(thing, recipe))) return false;
    const item = itemInfo(shapeOf(thing, recipe.bar));
    this.forging = { item, anvil, spots: this.begin(anvil), blow: null, order: { order, recipe } };
    this.heatUp();
    return true;
  }
  private begin(anvil: Piece): ForgeSpots {
    const spots = spotsOf(anvil);
    this.home.hero.look(spots.metal);
    this.home.holding = 'hammer';
    // Below -2 the stick is off, so the work at the anvil is always finished.
    this.home.still = -9;
    return spots;
  }
  /** The metal goes in the coals, and the hero to where nobody hides it. */
  private heatUp(): void {
    const { forging, home } = this;
    if (!forging) return;
    this.helps = this.misses >= HOT.misses;
    this.pushed = 0;
    const { level } = levelOf(home.player.xp.smithing);
    this.hot = new HotMetal(home.rng, level, this.isLearning || this.helps);
    const { item, spots, order, anvil } = forging;
    const look = order ? { wood: order.recipe.wood, finish: order.recipe.finish } : null;
    home.events.emit('metalLaid', { item: item.id, ...spots, look });
    this.goal = this.sideOf(anvil);
    this.walked = 0;
    if (this.goal === null) this.turnTo('fire');
  }
  /** Whether there is metal in it, which the player strikes. Plain leather and cloth never glow. */
  private glows(id: ItemId): boolean {
    return BAR_IDS.some((bar) => itemInfo(id).forge?.cost[bar]);
  }
  /**
   * Where the hero stands between the fire and the anvil without hiding either, as an angle around the middle.
   * That is behind them, or else in front. Null when they stay where they are.
   */
  private sideOf(anvil: Piece): number | null {
    const now = headingTo(anvil, this.home.hero.position);
    const behind = (angle: number) => Math.abs(angleDelta(CAMERA, angle));
    const best = [0, Math.PI]
      .map((side) => (anvil.turn * Math.PI) / 2 + side)
      .sort((a, b) => behind(b) - behind(a))
      .find((angle) => {
        const at = { x: anvil.x + Math.sin(angle) * BESIDE, z: anvil.z + Math.cos(angle) * BESIDE };
        const pushed = { ...at };
        this.home.keepOut(pushed, 0.35, 0.35);
        return distance(at, pushed) < 0.08;
      });
    return best === undefined || Math.abs(angleDelta(now, best)) < 0.15 ? null : best;
  }
  /** A few steps around the anvil. */
  private stepAside(dt: number): void {
    const { forging, goal, home } = this;
    if (!forging || goal === null) return;
    const { hero } = home;
    const now = headingTo(forging.anvil, hero.position);
    const left = angleDelta(now, goal);
    this.walked += dt;
    const next = now + Math.sign(left) * Math.min(Math.abs(left), dt * 3.6);
    const { x, z } = forging.anvil;
    const far = damp(distance(forging.anvil, hero.position), BESIDE, 12, dt);
    const at = { x: x + Math.sin(next) * far, z: z + Math.cos(next) * far };
    // Something in between ends it too.
    if (Math.abs(left) > 0.04 && this.walked < 1.4) {
      hero.heading = headingTo(hero.position, at);
      Object.assign(hero.position, at);
      return hero.move('walk', 1.5);
    }
    this.goal = null;
    hero.move('idle');
    this.turnTo('fire');
  }
  /** To the fire with the metal, or to the anvil with the hammer up. */
  private turnTo(place: 'fire' | 'anvil'): void {
    const { forging } = this;
    const { hero } = this.home;
    if (!forging) return;
    this.place = place;
    if (place === 'fire') {
      hero.look(forging.spots.fire);
      hero.perform('heat', { hold: true });
    } else {
      this.faceMetal(forging.spots.metal);
      hero.perform('liftHammer', { speed: 1.5, hold: true });
    }
    forging.blow = hero.action;
  }
  /** The hammer is in the right hand, so the hero turns a bit further for it to land on the metal. */
  private faceMetal(metal: Vec2): void {
    const { hero } = this.home;
    hero.look(metal);
    hero.heading += HAMMER_SIDE;
  }
  /** The player says when. Returns whether the tap was for the anvil. */
  tap(): boolean {
    if (!this.hot || !this.forging) return false;
    if (this.goal === null && this.hot.listens) this.strike();
    return true;
  }
  get offer(): Offer | null {
    const { hot } = this;
    return (
      hot && {
        id: 'strike',
        label: 'Strike!',
        ready: this.goal === null && !hot.struck,
        run: () => void this.tap(),
      }
    );
  }
  private strike(): void {
    const { hot, forging, home } = this;
    if (!hot || !forging) return;
    const { hero, events } = home;
    const good = hot.strike();
    const { metal } = forging.spots;
    // Whoever does not wait takes it out of the fire too early.
    this.place = 'anvil';
    this.faceMetal(metal);
    hero.perform('strikeHammer', {
      speed: 1.6,
      onImpact: () => {
        hot.blows += 1;
        this.misses = good ? 0 : this.misses + 1;
        if (good) home.player.reach('goodblow');
        if (this.misses >= HOT.misses) this.helps = true;
        events.emit('hotBlow', { at: metal, good, late: hot.last === 'late', n: hot.good, blows: hot.blows });
      },
      onDone: () => {
        if (hot.isDone) return this.endForging(true);
        hot.glowAgain();
        this.turnTo('fire');
      },
    });
    forging.blow = hero.action;
  }
  /**
   * The hero makes nails of one bar after the other, until the bars run out or the player walks on. A bar is only
   * used when its nails are done.
   */
  forgeNails(bar: NailBarId): boolean {
    const { player, events } = this.home;
    const { gives, xp, level } = NAILS[bar];
    if (!player.meets({ skill: 'smithing', level })) return false;
    return this.hammerOut({ [bar]: 1 }, true, (anvil) => {
      for (let i = 0; i < gives; i++) player.stock.receive('nails');
      events.emit('nailsMade', { at: anvil, n: gives, left: player.stock.count(bar) });
      player.gain('smithing', xp);
      player.reach('nails', gives);
    });
  }
  /** The same for arrows, which take wood too. They go in the backpack, wherever the anvil stands. */
  makeArrows(bar: NailBarId): boolean {
    const { player, events } = this.home;
    const { gives, xp, level } = ARROWS[bar];
    if (!player.meets({ skill: 'crafting', level })) return false;
    const cost = arrowCost(bar);
    return this.hammerOut(cost, true, (anvil) => {
      for (let i = 0; i < gives; i++) player.stock.pick('arrow');
      const { stock } = player;
      const left = Math.min(stock.count(bar), Math.floor(stock.count('wood') / ARROW_WOOD));
      events.emit('arrowsMade', { at: anvil, n: gives, left });
      player.gain('crafting', xp);
      player.reach('arrows', gives);
    });
  }
  /** Feathers on arrows that are there already. */
  featherArrows(): boolean {
    const { player, events } = this.home;
    const { cost, gives, xp, level } = FEATHERED;
    if (!player.meets({ skill: 'crafting', level })) return false;
    return this.hammerOut(cost, true, (anvil) => {
      const { stock } = player;
      for (let i = 0; i < gives; i++) stock.pick('featherarrow');
      const left = Math.min(...entries(cost).map(([good, n]) => Math.floor(stock.count(good) / n)));
      events.emit('arrowsFeathered', { at: anvil, n: gives, left });
      player.gain('crafting', xp);
      player.reach('feathered', gives);
    });
  }
  makeRunes(id: RuneId): boolean {
    const { player, events } = this.home;
    const { cost, gives, xp, level } = RUNES[id];
    if (!player.meets({ skill: 'crafting', level })) return false;
    return this.hammerOut(cost, true, (anvil) => {
      const { stock } = player;
      for (let i = 0; i < gives; i++) stock.pick('rune');
      const left = Math.min(...entries(cost).map(([good, n]) => Math.floor(stock.count(good) / n)));
      events.emit('runesMade', { at: anvil, n: gives, left });
      player.gain('crafting', xp);
      player.reach('runes', gives);
    });
  }
  /** One after the other, until there are none left or the player walks on. */
  openGeode(id: GeodeId): boolean {
    return this.hammerOut({ [id]: 1 }, true, (anvil) => void this.home.finds.crack(id, anvil));
  }
  get hasNeedle(): boolean {
    return this.home.player.quests.did('needle');
  }
  makeNeedle(): boolean {
    const { player, events } = this.home;
    const { cost, level, xp } = NEEDLE;
    if (this.hasNeedle || !player.meets({ skill: 'smithing', level })) return false;
    return this.hammerOut(cost, false, () => {
      events.emit('needleMade', undefined);
      player.gain('crafting', xp);
      player.reach('needle');
      this.home.hero.perform('cheer', { speed: 1.2 });
    });
  }
  /** Small work at the anvil. The material is used when the work is done, and with `on` it starts again. */
  private hammerOut(cost: Goods, on: boolean, make: (anvil: Vec2) => void): boolean {
    this.putDown();
    const { hero, player, events } = this.home;
    const piece = this.home.pieces.nearest('anvil', hero.position);
    if (!piece || !player.stock.has(cost)) return false;
    const anvil = spotsOf(piece).metal;
    hero.look(anvil);
    this.home.holding = 'hammer';
    const blow = (n: number): void => {
      hero.perform('hammer', {
        speed: 1.7,
        onImpact: () => events.emit('forgeBlow', { at: anvil }),
        onDone: () => {
          if (n < NAIL_BLOWS) return blow(n + 1);
          if (!player.stock.pay(cost)) return this.home.takeTool('axe');
          // First, because what is made tells how much is left.
          this.home.works.saveBars(cost, piece);
          make(anvil);
          if (on && player.stock.has(cost)) blow(1);
          else this.home.takeTool('axe');
        },
      });
      this.small = hero.action;
    };
    blow(1);
    return true;
  }

  /** What the hero can still learn from it: the weapon that they know least. */
  get practiceWeapon(): WeaponId | null {
    const { gear, xp } = this.home.player;
    const left = WEAPON_IDS.filter(
      (id) => gear[id] > 0 && levelOf(xp[WEAPONS[id].skill]).level < PRACTICE.upTo,
    );
    return left.sort((a, b) => xp[WEAPONS[a].skill] - xp[WEAPONS[b].skill])[0] ?? null;
  }
  /** One blow after the other, until there is nothing left to learn or the player walks on. */
  practise(dummy: Piece, last?: WeaponId): void {
    const { hero, player } = this.home;
    // The same weapon until it is learned: changing it with every blow would only look nervous.
    const knows = !last || levelOf(player.xp[WEAPONS[last].skill]).level >= PRACTICE.upTo;
    const weapon = knows ? this.practiceWeapon : last;
    if (!weapon) return this.home.takeTool('axe');
    hero.look(dummy);
    this.home.holding = weapon;
    const hit = () => {
      this.home.events.emit('practised', { at: dummy, weapon });
      player.gain(WEAPONS[weapon].skill, PRACTICE.xp);
    };
    const again = () => this.practise(dummy, weapon);
    if (weapon === 'sword') hero.perform('slash', { speed: 1.5, onImpact: hit, onDone: again });
    else if (weapon === 'staff') hero.perform('spell', { speed: 1.1, onImpact: hit, onDone: again });
    else
      hero.perform('draw', {
        speed: 1.5,
        onDone: () => {
          hit();
          hero.perform('loose', { onDone: again });
        },
      });
  }
  private fineness(): Grade {
    return this.home.rng.chance(HOT.masterpiece) ? GRADE.master : GRADE.fine;
  }
  /** Torben sends it on, and the coins come right away. */
  private handOver(
    { order, recipe }: { order: Order; recipe: Recipe },
    good: number,
    anvil: Piece,
    watched: boolean,
  ): void {
    const { home } = this;
    const cost = costOfOrder(clientInfo(order.client).thing, recipe);
    home.still = 0;
    home.takeTool('axe');
    if (!home.player.stock.pay(cost)) return;
    const delivery = home.orders.deliver(order, recipe, good);
    if (!delivery) return;
    home.events.emit('orderDone', { ...delivery, at: spotsOf(anvil).metal });
    home.works.saveBars(cost, anvil);
    if (good >= FORGE_BLOWS) home.player.reach('fine');
    if (watched) home.hero.perform('cheer', { speed: 1.2 });
  }
  /** The item is done, also when the player went on with something else before the last blow. */
  private endForging(watched = false): void {
    if (!this.forging) return;
    const { item, anvil, order } = this.forging;
    const good = this.hot?.good ?? 0;
    const grade = this.hot?.isFine && !order ? this.fineness() : undefined;
    if (this.hot && watched) {
      this.showing = FORGE_SHOWN;
      this.shownAt = anvil;
    }
    this.forging = this.hot = this.goal = null;
    if (order) return this.handOver(order, good, anvil, watched);
    const { id, slot, tier, make, forge } = item;
    const { player, hero } = this.home;
    if (!forge || this.forgeProblem(id) || !player.stock.pay(forge.cost)) return;
    // A second helmet makes no suit.
    const isMetal = make === 'metal';
    const isNew = isMetal && tier >= TIER.iron && !player.items.hasLike(`${slot as ArmourSlot}4`);
    const isNewLeather = make === 'leather' && !player.items.hasLike(`leather${slot as ArmourSlot}2`);
    const isNewCloth = make === 'cloth' && !player.items.hasLike(`cloth${slot as ArmourSlot}4`);
    const copy: Copy = {
      id,
      ...(grade && { grade }),
      ...(grade === GRADE.master && { title: this.home.rng.int(0, MASTER_NAME_COUNT - 1) }),
    };
    const worn = player.items.receive(copy) === 'worn';
    this.home.still = 0;
    this.home.takeTool(isToolSlot(slot) ? slot : 'axe');
    this.home.events.emit('forged', { item: id, worn, copy });
    this.home.works.saveBars(forge.cost, anvil);
    player.gain(forge.trains, forge.xp);
    if (grade) player.reach('fine');
    if (grade === GRADE.master) player.reach('masterpiece');
    // Leather and cloth are no work for a smith.
    if (make !== 'leather' && make !== 'cloth') player.reach('forge');
    if (isNewCloth) player.reach('robe');
    if (isNewLeather) player.reach('leather');
    if (slot === 'bow' || slot === 'staff') player.reach(slot);
    if (slot === 'hoe') {
      player.reach('hoe');
      this.home.fields.can = this.home.fields.canHolds;
    }
    if (tier === TIER.bronze) player.reach('forge:bronze');
    if (tier === TIER.steel) player.reach('forge:steel');
    if (tier === TIER.froststeel) player.reach('forge:froststeel');
    if (tier === TIER.embersteel) player.reach('forge:embersteel');
    if (tier === TIER.starmetal) player.reach('forge:starmetal');
    if (isNew) player.reach('armor');
    if (isJewelSlot(slot) && item.perk) player.reach('jewel');
    if (watched) hero.perform('cheer', { speed: 1.2 });
  }
}
