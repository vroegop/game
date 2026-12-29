import { entries, MEAL_IDS, MEALS, mealsADay, type MealId } from '../data';
import { distance } from '../math';
import { levelOf } from '../rules/skills';
import type { HomeSim } from './home';
import { CAMP } from './island';

/** Cooking at the campfire, and eating. */
export class Kitchen {
  /** What is on the fire. */
  cooking: MealId | null = null;
  private readonly home: HomeSim;

  constructor(home: HomeSim) {
    this.home = home;
  }

  get level(): number {
    return levelOf(this.home.player.xp.cooking).level;
  }
  get atFire(): boolean {
    return distance(CAMP, this.home.hero.position) < 2.8;
  }
  knows(meal: MealId): boolean {
    return this.level >= MEALS[meal].level;
  }
  canCook(meal: MealId): boolean {
    const { stock } = this.home.player;
    return this.knows(meal) && stock.has(MEALS[meal].cost) && !stock.isFull(meal);
  }

  /** Cooks one after the other, until the fish is gone or the player walks away. */
  cook(meal: MealId): void {
    const { hero, player, events } = this.home;
    if (!this.canCook(meal) || !this.atFire) return this.stop();
    this.cooking = meal;
    this.home.holding = null;
    hero.look(CAMP);
    events.emit('cookingStarted', { meal });
    hero.perform('stir', {
      speed: 1.1,
      onDone: () => {
        if (this.cooking !== meal || !player.stock.pay(MEALS[meal].cost)) return this.stop();
        player.stock.pick(meal);
        events.emit('cooked', { meal, at: CAMP });
        events.emit('gained', { what: meal, n: 1 });
        player.gain('cooking', MEALS[meal].xp);
        player.reach('cooking', this.level);
        this.cook(meal);
      },
    });
  }
  stop(): void {
    this.cooking = null;
  }

  get mealsLeft(): number {
    return Math.max(0, mealsADay(this.level) - this.home.player.energy.meals);
  }
  canEat(meal: MealId): boolean {
    return this.mealsLeft > 0 && this.home.player.stock.count(meal) > 0;
  }
  eat(meal: MealId): void {
    const { player, events, hero } = this.home;
    if (!this.canEat(meal)) return;
    player.stock.use(meal);
    player.energy.eat(MEALS[meal].energy);
    if (!hero.busy) hero.perform('use', { speed: 1.2 });
    events.emit('ate', { meal, left: this.mealsLeft });
    player.reach('eat');
  }
  /** The best meal in stock. */
  get best(): MealId | null {
    return [...MEAL_IDS].reverse().find((meal) => this.canEat(meal)) ?? null;
  }
  /** Whether there is anything to cook with. */
  get hasFood(): boolean {
    const { stock } = this.home.player;
    return MEAL_IDS.some((meal) => entries(MEALS[meal].cost).some(([good]) => stock.count(good) > 0));
  }
}
