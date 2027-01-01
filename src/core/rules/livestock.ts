import {
  ANIMAL_NAMES,
  BOND,
  feedOf,
  livestockInfo,
  YOUNG,
  type FeedId,
  type GoodId,
  type Goods,
  type KeeperId,
  type LivestockId,
} from '../data';
import type { Rng } from '../rng';

/** One animal that lives with the player. */
export interface AnimalState {
  name: string;
  /** Its colors, by number. The last one is rare. */
  coat: number;
  /** Days on which the player petted it, up to all hearts. */
  pets: number;
  petted: boolean;
  /** Seconds until it has something. 0 when it did not eat for it. */
  left: number;
  /** How many times it has something for the player. */
  ready: number;
  /** Seconds until it is grown up. */
  grows: number;
  /** Born here, so the village pays for it. */
  born: boolean;
}
/** A home for animals, with what is in its trough. */
export interface BarnState {
  feed: number;
  animals: AnimalState[];
  /** Once somebody else looked after them. */
  care?: Care;
}
/** What a keeper does at a home for animals. */
export interface Care {
  /** Who it is, or null when the player does it alone again. */
  by: KeeperId | null;
  /** Crops that they may not take from the chest. */
  not: FeedId[];
  /** What they brought to the chest since the last morning, and what they took from it. */
  brought: Goods;
  used: Goods;
}
export const newCare = (by: KeeperId): Care => ({ by, not: [], brought: {}, used: {} });

export const heartsOf = ({ pets }: AnimalState) => Math.min(BOND.hearts, Math.floor(pets / BOND.perHeart));
export const isGrown = ({ grows }: AnimalState) => grows <= 0;
export const isRare = ({ coat }: AnimalState) => coat === YOUNG.coats - 1;

export function newAnimal(
  who: LivestockId,
  coat: number,
  others: readonly AnimalState[],
  rng: Rng,
): AnimalState {
  const names = ANIMAL_NAMES[who];
  const free = names.filter((name) => !others.some((other) => other.name === name));
  const name = rng.pick(free.length ? free : names);
  return { name, coat, pets: 0, petted: false, left: 0, ready: 0, grows: 0, born: false };
}
/** One of the coats that are not rare. */
export const plainCoat = (rng: Rng) => rng.int(0, YOUNG.coats - 2);

/** How many of them fit in a home. */
export function placesAt(who: LivestockId, farming: number, opens: number): number {
  const { first, levels, most } = livestockInfo(who).places;
  return Math.min(most, first + Math.floor(Math.max(0, farming - opens) / levels));
}

/** Who would eat now: an empty belly, and room for more of what they give. */
const wantsFood = (who: LivestockId, animal: AnimalState) =>
  isGrown(animal) && animal.left <= 0 && animal.ready < livestockInfo(who).holds;
/** Somebody waits for food. An empty trough alone is fine: they may have eaten all of it a moment ago. */
export const isHungry = (who: LivestockId, { feed, animals }: BarnState) =>
  feed < livestockInfo(who).eats && animals.some((animal) => wantsFood(who, animal));
/** Whoever has an empty belly and room for more eats. */
function eat(who: LivestockId, barn: BarnState): void {
  const { every, eats } = livestockInfo(who);
  for (const animal of barn.animals) {
    if (!wantsFood(who, animal) || barn.feed < eats) continue;
    barn.feed -= eats;
    animal.left = every;
  }
}
/** Lets time pass, a step or a whole night. Returns how many times there was something new, and who grew up. */
export function passBarn(
  who: LivestockId,
  barn: BarnState,
  seconds: number,
): { ready: number; grown: AnimalState[] } {
  let ready = 0;
  const grown: AnimalState[] = [];
  eat(who, barn);
  while (seconds > 0) {
    let next = seconds;
    for (const { grows, left } of barn.animals) {
      if (grows > 0) next = Math.min(next, grows);
      else if (left > 0) next = Math.min(next, left);
    }
    seconds -= next;
    let changed = false;
    for (const animal of barn.animals) {
      if (animal.grows > 0) {
        animal.grows -= next;
        // What is left after so many steps is only rounding.
        if (animal.grows > 1e-6) continue;
        animal.grows = 0;
        grown.push(animal);
      } else if (animal.left > 0) {
        animal.left -= next;
        if (animal.left > 1e-6) continue;
        animal.left = 0;
        animal.ready += 1;
        ready += 1;
      } else continue;
      changed = true;
    }
    if (changed) eat(who, barn);
    else if (!barn.animals.some(({ grows, left }) => grows > 0 || left > 0)) break;
  }
  return { ready, grown };
}

/** Whether another piece of this crop still fits. What is too much of it is lost only when the trough is nearly full. */
export const hasRoomFor = (who: LivestockId, { feed }: BarnState) => feed < livestockInfo(who).trough;
export function fillTrough(who: LivestockId, barn: BarnState, crop: FeedId): void {
  barn.feed = Math.min(livestockInfo(who).trough, barn.feed + feedOf(crop, who));
}
/** Seconds until the trough is empty, when everybody goes on eating. */
export function feedLasts(who: LivestockId, { feed, animals }: BarnState): number {
  const { eats, every } = livestockInfo(who);
  const grown = animals.filter(isGrown).length;
  return grown ? (Math.floor(feed / eats) / grown) * every : 0;
}

/** Takes what an animal has. Good friends give twice as much now and then, and `more` to who knows them well. */
export function collect(
  who: LivestockId,
  animal: AnimalState,
  rng: Rng,
  more = 0,
): { good: GoodId; n: number; doubled: number } {
  const { gives, n } = livestockInfo(who);
  let doubled = 0;
  const luck = heartsOf(animal) * BOND.double + more;
  for (let i = 0; i < animal.ready; i++) if (luck && rng.chance(luck)) doubled += 1;
  const times = animal.ready + doubled;
  animal.ready = 0;
  return { good: gives, n: times * n, doubled: doubled * n };
}
/** Returns whether that made another heart. */
export function pet(animal: AnimalState): boolean {
  const before = heartsOf(animal);
  animal.petted = true;
  animal.pets = Math.min(animal.pets + 1, BOND.hearts * BOND.perHeart);
  return heartsOf(animal) > before;
}

/** A new morning: everybody likes to be petted again, and there may be a young one. */
export function dawnAt(who: LivestockId, barn: BarnState, places: number, rng: Rng): AnimalState | null {
  const { animals } = barn;
  for (const animal of animals) animal.petted = false;
  const parents = animals.filter(isGrown);
  if (parents.length < 2 || barn.feed <= 0 || animals.length >= places || !rng.chance(YOUNG.chance))
    return null;
  const hearts = animals.reduce((sum, animal) => sum + heartsOf(animal), 0);
  const isRareOne = rng.chance(YOUNG.rare + hearts * YOUNG.rarePerHeart);
  const coat = isRareOne
    ? YOUNG.coats - 1
    : rng.chance(YOUNG.likeParent)
      ? rng.pick(parents).coat
      : plainCoat(rng);
  const young = { ...newAnimal(who, coat, animals, rng), grows: livestockInfo(who).grows, born: true };
  animals.push(young);
  return young;
}

/** What the village pays for one. Only for those that were born here, or wild cows would be money. */
export const coinsFor = (who: LivestockId, animal: AnimalState) =>
  animal.born ? livestockInfo(who).coins * (isRare(animal) ? YOUNG.rareWorth : 1) : 0;
