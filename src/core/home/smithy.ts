import {
  ARROW_WOOD,
  arrowCost,
  ARROWS,
  FEATHERED,
  entries,
  FORGE_BLOWS,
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
import type { Vec2 } from '../math';
import { levelOf } from '../rules/skills';
import type { Action } from '../sim/body';
import type { HomeSim } from './home';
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

/** What the hero makes at the anvil, and what they learn at the practice dummy. */
export class Smithy {
  /** What is on the anvil now, and the blow that belongs to it. */
  private forging: { item: ItemInfo; anvil: Vec2; blow: Action | null } | null = null;
  private readonly home: HomeSim;

  constructor(home: HomeSim) {
    this.home = home;
  }
  /** Whoever went on with something else has the item at once. */
  update(): void {
    if (this.forging && this.home.hero.action !== this.forging.blow) this.endForging();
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
    this.endForging();
    const { hero, player, events } = this.home;
    const craft = this.craftOf(id);
    const anvil = this.home.pieces.nearest('anvil', hero.position);
    if (!craft?.isOpen || !anvil || this.forgeProblem(id) || !player.stock.has(craft.cost)) return false;
    hero.look(anvil);
    this.home.holding = 'hammer';
    // Below -2 the stick is off, so the work at the anvil is always finished.
    this.home.still = -9;
    const blow = (n: number): void => {
      hero.perform('hammer', {
        speed: 1.5,
        onImpact: () => events.emit('forgeBlow', { at: anvil }),
        onDone: () => (n < FORGE_BLOWS ? blow(n + 1) : this.endForging(true)),
      });
      this.forging = { item: itemInfo(id), anvil, blow: hero.action };
    };
    blow(1);
    return true;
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
  private hammerOut(cost: Goods, on: boolean, make: (anvil: Piece) => void): boolean {
    this.endForging();
    const { hero, player, events } = this.home;
    const anvil = this.home.pieces.nearest('anvil', hero.position);
    if (!anvil || !player.stock.has(cost)) return false;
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
          this.home.works.saveBars(cost, anvil);
          make(anvil);
          if (on && player.stock.has(cost)) blow(1);
          else this.home.takeTool('axe');
        },
      });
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
  /** The item is done, also when the player went on with something else before the last blow. */
  private endForging(watched = false): void {
    if (!this.forging) return;
    const { item, anvil } = this.forging;
    this.forging = null;
    const { id, slot, tier, make, forge } = item;
    const { player, hero } = this.home;
    if (!forge || this.forgeProblem(id) || !player.stock.pay(forge.cost)) return;
    // A second helmet makes no suit.
    const isMetal = make === 'metal';
    const isNew = isMetal && tier >= TIER.iron && !player.items.hasLike(`${slot as ArmourSlot}4`);
    const isNewLeather = make === 'leather' && !player.items.hasLike(`leather${slot as ArmourSlot}2`);
    const isNewCloth = make === 'cloth' && !player.items.hasLike(`cloth${slot as ArmourSlot}4`);
    const worn = player.items.receive({ id }) === 'worn';
    this.home.still = 0;
    this.home.takeTool(isToolSlot(slot) ? slot : 'axe');
    this.home.events.emit('forged', { item: id, worn });
    this.home.works.saveBars(forge.cost, anvil);
    player.gain(forge.trains, forge.xp);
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
