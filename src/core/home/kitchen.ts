import { entries, MEAL_IDS, MEALS, mealsADay, type MealId } from '../data';
import { distance, type Vec2 } from '../math';
import { levelOf } from '../rules/skills';
import type { HomeSim } from './home';

/** Cooking at the campfire, and eating. */
export class Kitchen {
  /** What is on the fire. */
  cooking: MealId | null = null;
  /** The player looks at the dishes to eat one. It ends with a dish, or when the hero goes on. */
  private choosing = false;
  private readonly home: HomeSim;

  constructor(home: HomeSim) {
    this.home = home;
  }

  get level(): number {
    return levelOf(this.home.player.xp.cooking).level;
  }
  get atFire(): boolean {
    const { fire, home } = this;
    return distance(fire, home.hero.position) < 2.8 && home.hearths.isLit(fire);
  }
  /** The closest fire, also when it is out. */
  get fire(): Vec2 {
    const { camps, hero, greatFireHere: greatFire } = this.home;
    const camp = camps.nearest(hero.position);
    const closer = distance(greatFire, hero.position) < distance(camp, hero.position);
    return greatFire.isLit && closer ? greatFire : camp;
  }
  knows(meal: MealId): boolean {
    return this.level >= MEALS[meal].level;
  }
  canCook(meal: MealId): boolean {
    const { stock } = this.home.player;
    return this.knows(meal) && stock.has(MEALS[meal].cost) && stock.room(meal) > 0;
  }

  /** Cooks one after the other, until the fish is gone or the player walks away. */
  cook(meal: MealId): void {
    const { hero, player, events } = this.home;
    if (!this.canCook(meal) || !this.atFire) return this.stop();
    this.cooking = meal;
    this.home.holding = null;
    hero.look(this.fire);
    events.emit('cookingStarted', { meal });
    hero.perform('stir', {
      speed: 1.1,
      onDone: () => {
        if (this.cooking !== meal || !player.stock.pay(MEALS[meal].cost)) return this.stop();
        player.stock.receive(meal);
        events.emit('cooked', { meal, at: this.fire });
        events.emit('gained', { what: meal, n: 1 });
        player.gain('cooking', MEALS[meal].xp);
        player.reach('cooking', this.level);
        player.reach('cooked');
        if (meal === 'bread') player.reach('bread');
        this.cook(meal);
      },
    });
  }
  stop(): void {
    this.cooking = null;
  }

  get mealsLeft(): number {
    const { repairs, player } = this.home;
    return Math.max(0, mealsADay(this.level) + repairs.moreMeals - player.energy.meals.length);
  }
  canEat(meal: MealId): boolean {
    return this.mealsLeft > 0 && this.home.player.stock.count(meal) > 0;
  }
  /** Shows the dishes, and puts them away again. */
  choose(on: boolean): void {
    this.choosing = on;
  }
  /** Whether the dishes show. */
  get isChoosing(): boolean {
    return this.choosing && this.dishes.length > 0;
  }
  eat(meal: MealId): void {
    const { player, events, hero } = this.home;
    if (!this.canEat(meal)) return;
    this.choosing = false;
    player.stock.use(meal);
    player.energy.eat(meal);
    player.fitBackpack();
    if (!hero.busy) hero.perform('use', { speed: 1.2 });
    events.emit('ate', { meal, left: this.mealsLeft });
    player.reach('eat');
    if (meal === 'carrotsoup') player.reach('soup');
  }
  /** What the player can eat now: what the quest asks for, and then what makes work fastest. */
  get dishes(): MealId[] {
    const first = (meal: MealId) => (meal === this.wanted ? 1 : 0);
    return MEAL_IDS.filter((meal) => this.canEat(meal)).sort(
      (a, b) => first(b) - first(a) || MEALS[b].boost - MEALS[a].boost,
    );
  }
  /** What the followed quest asks the player to eat, once it is ready. */
  get wanted(): MealId | null {
    return this.home.player.quests.pinned === 'soup' && this.canEat('carrotsoup') ? 'carrotsoup' : null;
  }
  /** Whether there is anything to cook with. */
  get hasFood(): boolean {
    const { stock } = this.home.player;
    return MEAL_IDS.some((meal) => entries(MEALS[meal].cost).some(([good]) => stock.count(good) > 0));
  }
}

/** The one that makes work fastest. */
export const strongest = (meals: readonly MealId[]): MealId | undefined =>
  [...meals].sort((a, b) => MEALS[b].boost - MEALS[a].boost)[0];
