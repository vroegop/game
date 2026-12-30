import { XP, type Gear, type GoalId, type SkillId } from './data';
import type { Emitter } from './events';
import type { GameEvents } from './gameEvents';
import { Energy, newEnergy, type EnergyState } from './rules/energy';
import { Goals, type GoalState } from './rules/goals';
import { levelOf, levelsGained, maxHearts, noXp, strikePower, workSpeed, type Xp } from './rules/skills';
import { Stock, type StockState } from './rules/stock';
import type { Timers } from './sim/timers';

export interface PlayerState {
  stock: StockState;
  gear: Gear;
  xp: Xp;
  /** Highest wave beaten in the Wildlands. */
  best: number;
  energy: EnergyState;
  goals: GoalState;
}
export const newPlayer = (): PlayerState => ({
  stock: { pack: {}, chest: {}, hasChest: false, upgrades: {}, seeds: 0, gems: 0 },
  gear: { axe: 0, pick: 0, sword: 0, armor: 0 },
  xp: noXp(),
  best: 0,
  energy: newEnergy(),
  goals: { index: 0, count: 0, early: {} },
});

/** What the player has and knows. The same at home and in the Wildlands. */
export class Player {
  readonly stock: Stock;
  readonly gear: Gear;
  readonly xp: Xp;
  readonly goals: Goals;
  readonly energy: Energy;
  private readonly events: Emitter<GameEvents>;
  private readonly timers: Timers;
  private goalClosing = false;

  constructor(state: PlayerState, events: Emitter<GameEvents>, timers: Timers) {
    this.events = events;
    this.timers = timers;
    this.stock = new Stock(state.stock);
    this.gear = { ...state.gear };
    this.xp = { ...state.xp };
    this.goals = new Goals(state.goals, state.best);
    this.energy = new Energy(state.energy);
    this.stock.onChange = () => events.emit('changed', undefined);
    // A goal that was finished in the last moment before closing the game.
    this.checkGoal();
  }

  save(): PlayerState {
    return {
      stock: this.stock.save(),
      gear: { ...this.gear },
      xp: { ...this.xp },
      best: this.goals.best,
      energy: this.energy.save(),
      goals: this.goals.save(),
    };
  }

  /** Flint tools the hero still has to make, with one flint each. */
  get toolsToMake(): number {
    return (this.gear.axe ? 0 : 1) + (this.gear.pick ? 0 : 1);
  }
  get hearts(): number {
    return maxHearts(this.xp.combat, this.gear.armor);
  }
  get power(): number {
    return strikePower(this.xp.combat, this.gear.sword);
  }
  get levels(): number {
    return levelsGained(this.xp);
  }
  speed(skill: SkillId): number {
    return workSpeed(this.xp[skill]) * this.energy.pace;
  }

  gain(skill: SkillId, amount: number): void {
    const before = levelOf(this.xp[skill]).level;
    this.xp[skill] += amount;
    const level = levelOf(this.xp[skill]).level;
    if (level > before) this.events.emit('levelUp', { skill, level });
    this.events.emit('changed', undefined);
  }

  /** Something happened that a goal may be about. */
  reach(goal: GoalId, n = 1): void {
    if (this.goals.hit(goal, n)) {
      this.events.emit('goalCounted', undefined);
      this.checkGoal();
    }
    this.events.emit('changed', undefined);
  }

  barsMade(bars: readonly string[]): void {
    if (!bars.length) return;
    this.gain('smithing', bars.length * XP.smelt);
    for (const bar of bars) if (bar === 'bar') this.reach('bar');
  }

  /** The player sees the full ring for a moment before the next goal comes up. */
  private checkGoal(): void {
    if (this.goalClosing || !this.goals.done) return;
    this.goalClosing = true;
    this.timers.after(0.15, () => this.events.emit('goalDone', undefined));
    this.timers.after(1.5, () => {
      this.goalClosing = false;
      this.goals.next();
      this.events.emit('goalNext', undefined);
      this.events.emit('changed', undefined);
      this.checkGoal();
    });
  }
}
