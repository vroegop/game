import {
  ANIMAL_NAMES,
  BOND,
  CROWD,
  FEED,
  livestockInfo,
  YOUNG,
  type FeedId,
  type GoodId,
  type Goods,
  type KeeperId,
  type LivestockId,
} from '../data';
import type { Rng } from '../rng';
import type { PenState } from './pen';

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
  /** Nights that it lived. */
  age: number;
  /** Born here, so the village pays for it. */
  born: boolean;
  /** One in two can have young ones. */
  mother: boolean;
  /** Nights until the young one that it carries is born, or 0. */
  carries: number;
  /** Nights with enough room until it can carry one. */
  rests: number;
  /** Eggs that lay there for a night already. They hatch in the next one. */
  warm: number;
  /** It took the place of an old one, so it is nobody's heir any more. */
  tookOver: boolean;
  /** What it ate last was what it likes best. */
  happy: boolean;
}
/** A home for animals, with what is in its trough. */
export interface BarnState {
  feed: number;
  /** How much of that is what they like best. */
  treat: number;
  animals: AnimalState[];
  /** Their ground. Without one they stay around their home, and have no young. */
  pen?: PenState;
  /** Nobody takes the eggs, so that they hatch. */
  hatch?: boolean;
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
export const newBarn = (): BarnState => ({ feed: 0, treat: 0, animals: [] });
export const isGrown = (who: LivestockId, { age }: AnimalState) => age >= livestockInfo(who).life.grown;
/** Too old for young ones. */
export const isOld = (who: LivestockId, { age }: AnimalState) => age >= livestockInfo(who).life.old;
/** How far a young one is, 0 to 1. */
export const grownPart = (who: LivestockId, { age }: AnimalState) =>
  Math.min(1, age / livestockInfo(who).life.grown);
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
  return {
    name,
    coat,
    pets: 0,
    petted: false,
    left: 0,
    ready: 0,
    age: livestockInfo(who).life.grown,
    born: false,
    mother: others.filter(({ mother }) => mother).length * 2 < others.length,
    carries: 0,
    rests: livestockInfo(who).carries?.first ?? 0,
    warm: 0,
    tookOver: false,
    happy: false,
  };
}
/** One of the coats that are not rare. */
export const plainCoat = (rng: Rng) => rng.int(0, YOUNG.coats - 2);

/** How many squares a pen can have. */
export function squaresAt(who: LivestockId, farming: number, opens: number): number {
  const { first, levels, most } = livestockInfo(who).pen;
  return Math.min(most, first + Math.floor(Math.max(0, farming - opens) / levels));
}
/** How many have enough room in a pen, and how many it holds at most. */
export const roomIn = (who: LivestockId, { pen }: BarnState) =>
  Math.floor((pen?.squares.length ?? 0) / livestockInfo(who).space);
export const mostIn = (who: LivestockId, barn: BarnState) => roomIn(who, barn) * CROWD;
/** Old ones that nobody can take over from yet. They leave room for a young one, or a full pen would die out. */
function withoutHeir(who: LivestockId, { animals }: BarnState): number {
  const old = animals.filter((animal) => isOld(who, animal)).length;
  const heirs = animals.filter((animal) => isHeir(who, animal)).length;
  return Math.max(0, old - heirs - animals.filter(({ carries }) => carries > 0).length);
}
const isHeir = (who: LivestockId, animal: AnimalState) =>
  animal.born && !animal.tookOver && !isOld(who, animal);
/** Whether there is room for one more young one, also when it has still to be born. */
export function canGrow(who: LivestockId, barn: BarnState): boolean {
  const { animals } = barn;
  const coming = animals.filter(({ carries }) => carries > 0).length;
  return animals.length + coming < roomIn(who, barn) + withoutHeir(who, barn);
}

/** Who would eat now: an empty belly, and room for more of what they give. */
const wantsFood = (who: LivestockId, animal: AnimalState) =>
  isGrown(who, animal) && animal.left <= 0 && animal.ready < livestockInfo(who).holds;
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
    animal.happy = barn.treat >= eats;
    barn.treat = Math.max(0, Math.min(barn.feed, barn.treat - eats));
  }
}
/** Lets time pass, a step or a whole night. Returns how many times there was something new. */
export function passBarn(who: LivestockId, barn: BarnState, seconds: number): number {
  let ready = 0;
  eat(who, barn);
  while (seconds > 0) {
    const busy = barn.animals.filter(({ left }) => left > 0);
    if (!busy.length) break;
    const next = Math.min(seconds, ...busy.map(({ left }) => left));
    seconds -= next;
    let changed = false;
    for (const animal of busy) {
      animal.left -= next;
      // What is left after so many steps is only rounding.
      if (animal.left > 1e-6) continue;
      animal.left = 0;
      animal.ready += 1;
      ready += 1;
      changed = true;
    }
    if (changed) eat(who, barn);
  }
  return ready;
}

/** Whether another piece of this crop still fits. What is too much of it is lost only when the trough is nearly full. */
export const hasRoomFor = (who: LivestockId, { feed }: BarnState) => feed < livestockInfo(who).trough;
export function fillTrough(who: LivestockId, barn: BarnState, crop: FeedId): void {
  const { trough, loves } = livestockInfo(who);
  const more = Math.min(trough - barn.feed, FEED[crop]);
  barn.feed += more;
  if (crop === loves) barn.treat += more;
}
/** Seconds until the trough is empty, when everybody goes on eating. */
export function feedLasts(who: LivestockId, { feed, animals }: BarnState): number {
  const { eats, every } = livestockInfo(who);
  const grown = animals.filter((animal) => isGrown(who, animal)).length;
  return grown ? (Math.floor(feed / eats) / grown) * every : 0;
}

/** Takes what an animal has. `luck` is how likely each time counts twice, for who knows them well. */
export function collect(
  who: LivestockId,
  animal: AnimalState,
  rng: Rng,
  luck = 0,
): { good: GoodId; n: number } {
  const { gives, n } = livestockInfo(who);
  let times = animal.ready;
  for (let i = 0; i < animal.ready; i++) if (luck && rng.chance(luck)) times += 1;
  animal.ready = animal.warm = 0;
  return { good: gives, n: times * n };
}
/** Returns whether that made another heart. */
export function pet(animal: AnimalState): boolean {
  const before = heartsOf(animal);
  animal.petted = true;
  animal.pets = Math.min(animal.pets + 1, BOND.hearts * BOND.perHeart);
  return heartsOf(animal) > before;
}

/** What happened in a home over night. */
export interface BarnNight {
  born: AnimalState[];
  /** Old ones that fell asleep for good, each with the one that takes over. */
  passed: { old: AnimalState; heir: AnimalState }[];
  /** Eggs that lay there for too long in a full pen. */
  lost: number;
}
/** A new morning: everybody is a night older, some are born, and the oldest leave their place to the young. */
export function dawnAt(who: LivestockId, barn: BarnState, rng: Rng): BarnNight {
  const { animals } = barn;
  const { life, carries } = livestockInfo(who);
  const night: BarnNight = { born: [], passed: [], lost: 0 };
  for (const animal of animals) {
    animal.petted = false;
    animal.age += 1;
  }
  for (const old of animals.filter(({ age }) => age >= life.ends)) {
    // Families go on: nobody leaves before a grown one is there to take over.
    const heir = animals.find((one) => one !== old && isHeir(who, one) && isGrown(who, one));
    if (!heir) continue;
    heir.tookOver = true;
    heir.pets = Math.max(heir.pets, Math.floor(old.pets * BOND.handedOn));
    animals.splice(animals.indexOf(old), 1);
    night.passed.push({ old, heir });
  }
  const arrive = (parent: AnimalState) => {
    const young = newborn(who, barn, parent, rng);
    animals.push(young);
    night.born.push(young);
  };
  if (!carries) {
    for (const hen of [...animals]) {
      for (let eggs = Math.min(hen.warm, hen.ready); eggs > 0; eggs--) {
        hen.ready -= 1;
        if (canGrow(who, barn)) arrive(hen);
        else night.lost += 1;
      }
      hen.warm = hen.ready;
    }
    return night;
  }
  shareMothers(who, animals);
  for (const mother of animals.filter((one) => one.mother && isGrown(who, one))) {
    if (mother.carries) {
      mother.carries -= 1;
      if (mother.carries) continue;
      mother.rests = carries.rests;
      arrive(mother);
      continue;
    }
    // Only an old one that nobody can take over from has another one.
    const isLate = isOld(who, mother) && !withoutHeir(who, barn);
    const grown = animals.filter((one) => isGrown(who, one)).length;
    if (isLate || grown < 2 || !canGrow(who, barn)) continue;
    if (mother.rests) mother.rests -= 1;
    if (!mother.rests) mother.carries = carries.nights;
  }
  return night;
}
/** One in two can have young ones, also after somebody left. */
function shareMothers(who: LivestockId, animals: readonly AnimalState[]): void {
  const grown = animals.filter((animal) => isGrown(who, animal));
  let missing = Math.floor(grown.length / 2) - grown.filter(({ mother }) => mother).length;
  for (const animal of grown)
    if (missing > 0 && !animal.mother) {
      animal.mother = true;
      missing -= 1;
    }
}
function newborn(who: LivestockId, { animals }: BarnState, parent: AnimalState, rng: Rng): AnimalState {
  const coat = rng.chance(YOUNG.rare)
    ? YOUNG.coats - 1
    : rng.chance(YOUNG.likeParent)
      ? parent.coat
      : plainCoat(rng);
  return { ...newAnimal(who, coat, animals, rng), age: 0, born: true };
}

/** What the village pays for one. Only for those that were born here, or wild cows would be money. */
export const coinsFor = (who: LivestockId, animal: AnimalState) =>
  animal.born ? livestockInfo(who).coins * (isRare(animal) ? YOUNG.rareWorth : 1) : 0;
