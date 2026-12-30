import type { Goods } from './goods';

interface Meal {
  name: string;
  /** Cooking level that opens it. */
  level: number;
  cost: Goods;
  /** Part that the player works faster until they sleep. Meals of one day add up. */
  boost: number;
  xp: number;
}
export const MEALS = {
  grilled: { name: 'Grilled fish', level: 1, cost: { fish: 1 }, boost: 0.2, xp: 40 },
  platter: { name: 'Fish platter', level: 5, cost: { fish: 2 }, boost: 0.22, xp: 65 },
  stew: { name: 'Fish stew', level: 10, cost: { fish: 3 }, boost: 0.25, xp: 90 },
  roast: { name: 'Blossom roast', level: 15, cost: { fish: 4, blossom: 1 }, boost: 0.28, xp: 130 },
  feast: { name: 'Feast', level: 20, cost: { fish: 6 }, boost: 0.3, xp: 180 },
} satisfies Record<string, Meal>;
export type MealId = keyof typeof MEALS;
export const MEAL_IDS = Object.keys(MEALS) as MealId[];
export const isMeal = (id: string): id is MealId => id in MEALS;

/** Meals a day at a cooking level. A new day, a new appetite. */
export const mealsADay = (level: number) => (level >= 20 ? 3 : level >= 10 ? 2 : 1);
