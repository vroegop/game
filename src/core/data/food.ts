import type { Goods } from './goods';

/** What a meal does next to making work faster, until the player sleeps. `power` is what it is multiplied with, or added to. */
export const PERKS = {
  feet: { text: 'Walk faster', power: 1.15 },
  rocks: { text: 'More from every rock', power: 1.25 },
  pull: { text: 'More time for a perfect pull', power: 1.3 },
  trees: { text: 'More from every tree', power: 1.25 },
  helpers: { text: 'Helpers work twice as fast', power: 2 },
  pack: { text: 'Carry ten more', power: 10 },
  quiet: { text: 'Quieter steps on a hunt', power: 0.8 },
  heart: { text: 'One more heart in a fight', power: 1 },
} as const;
export type PerkId = keyof typeof PERKS;

interface Meal {
  name: string;
  /** Cooking level that opens it. */
  level: number;
  cost: Goods;
  /** Part that the player works faster until they sleep. Meals of one day add up, up to `MEAL_SPEED`. */
  boost: number;
  /** Fish gives the most speed. What comes from fields and cows gives something of its own as well. */
  perk?: PerkId;
  xp: number;
}
export const MEALS = {
  grilled: { name: 'Grilled fish', level: 1, cost: { fish: 1 }, boost: 0.2, xp: 40 },
  platter: { name: 'Fish platter', level: 5, cost: { fish: 2 }, boost: 0.22, xp: 65 },
  stew: { name: 'Fish stew', level: 10, cost: { fish: 3 }, boost: 0.25, xp: 90 },
  roast: { name: 'Blossom roast', level: 15, cost: { fish: 4, blossom: 1 }, boost: 0.28, xp: 130 },
  feast: { name: 'Feast', level: 20, cost: { fish: 6 }, boost: 0.3, xp: 180 },
  carrotsoup: { name: 'Carrot soup', level: 1, cost: { carrot: 3 }, boost: 0.1, perk: 'feet', xp: 35 },
  minerstew: {
    name: 'Miner’s stew',
    level: 4,
    cost: { potato: 2, onion: 2 },
    boost: 0.12,
    perk: 'rocks',
    xp: 60,
  },
  fisherpie: {
    name: 'Fisher’s pie',
    level: 7,
    cost: { potato: 2, fish: 1 },
    boost: 0.14,
    perk: 'pull',
    xp: 75,
  },
  tomatosoup: {
    name: 'Tomato soup',
    level: 9,
    cost: { tomato: 3, onion: 1 },
    boost: 0.14,
    perk: 'trees',
    xp: 85,
  },
  steak: { name: 'Grilled steak', level: 3, cost: { beef: 1 }, boost: 0.14, perk: 'pack', xp: 55 },
  roastchicken: {
    name: 'Roast chicken',
    level: 4,
    cost: { chicken: 1 },
    boost: 0.14,
    perk: 'pull',
    xp: 60,
  },
  chickensoup: {
    name: 'Chicken soup',
    level: 9,
    cost: { chicken: 1, carrot: 1, onion: 1 },
    boost: 0.16,
    perk: 'helpers',
    xp: 100,
  },
  muttonstew: {
    name: 'Mutton stew',
    level: 10,
    cost: { mutton: 1, potato: 1, onion: 1 },
    boost: 0.18,
    perk: 'rocks',
    xp: 110,
  },
  creamsoup: {
    name: 'Creamy potato soup',
    level: 5,
    cost: { milk: 1, potato: 2 },
    boost: 0.13,
    perk: 'trees',
    xp: 65,
  },
  beefstew: {
    name: 'Beef stew',
    level: 8,
    cost: { beef: 1, potato: 1, carrot: 1 },
    boost: 0.18,
    perk: 'pack',
    xp: 95,
  },
  bread: { name: 'Fresh bread', level: 12, cost: { flour: 2 }, boost: 0.12, perk: 'helpers', xp: 100 },
  pancakes: { name: 'Pancakes', level: 14, cost: { milk: 1, flour: 1 }, boost: 0.16, perk: 'feet', xp: 110 },
  omelette: { name: 'Omelette', level: 6, cost: { egg: 2 }, boost: 0.15, perk: 'rocks', xp: 70 },
  venisonroast: {
    name: 'Roast venison',
    level: 6,
    cost: { venison: 1 },
    boost: 0.17,
    perk: 'feet',
    xp: 75,
  },
  gamepie: {
    name: 'Hunter’s pie',
    level: 11,
    cost: { venison: 1, onion: 1, flour: 1 },
    boost: 0.19,
    perk: 'quiet',
    xp: 120,
  },
  pumpkinpie: {
    name: 'Pumpkin pie',
    level: 18,
    cost: { pumpkin: 1, flour: 2 },
    boost: 0.18,
    perk: 'heart',
    xp: 170,
  },
  cake: {
    name: 'Cream cake',
    level: 22,
    cost: { egg: 2, milk: 1, flour: 2 },
    boost: 0.2,
    perk: 'helpers',
    xp: 210,
  },
  mushroomsoup: {
    name: 'Mushroom soup',
    level: 13,
    cost: { mushroom: 3, onion: 1 },
    boost: 0.16,
    perk: 'quiet',
    xp: 115,
  },
  honeycake: {
    name: 'Honey cakes',
    level: 16,
    cost: { honey: 1, egg: 1, flour: 1 },
    boost: 0.18,
    perk: 'trees',
    xp: 150,
  },
  waffles: {
    name: 'Syrup waffles',
    level: 25,
    cost: { syrup: 2, milk: 1, flour: 1 },
    boost: 0.2,
    perk: 'rocks',
    xp: 240,
  },
} satisfies Record<string, Meal>;
export type MealId = keyof typeof MEALS;
export const MEAL_IDS = Object.keys(MEALS) as MealId[];
export const mealInfo = (id: MealId): Meal => MEALS[id];
export const isMeal = (id: string): id is MealId => id in MEALS;

/** Meals make work this much faster at most. What they give above it is more wood and ore instead. */
export const MEAL_SPEED = 0.2;

/** Meals a day at a cooking level. A new day, a new appetite. */
export const mealsADay = (level: number) => (level >= 20 ? 3 : level >= 10 ? 2 : 1);
