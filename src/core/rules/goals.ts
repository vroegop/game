import { GOALS, type GoalIcon, type GoalId } from '../data';

export interface GoalState {
  index: number;
  count: number;
  /** Goals reached before their turn. */
  early: Partial<Record<GoalId, number>>;
}
export interface Goal {
  id: GoalId;
  icon: GoalIcon;
  text: string;
  of: number;
}

/** The thread that leads the player through the game. Things done early count when their goal comes up. */
export class Goals {
  index: number;
  count: number;
  /** Highest wave beaten. */
  best: number;
  private readonly early: Partial<Record<GoalId, number>>;

  constructor(from: Partial<GoalState> = {}, best = 0) {
    this.index = from.index ?? 0;
    this.count = from.count ?? 0;
    this.early = { ...from.early };
    this.best = best;
  }

  save(): GoalState {
    return { index: this.index, count: this.count, early: { ...this.early } };
  }

  /** After the last goal there is always one more wave to beat. */
  get current(): Goal {
    const goal = GOALS[this.index];
    if (goal) return { ...goal, of: 'of' in goal ? goal.of : 1 };
    const next = this.best + 1;
    return { id: 'wave', icon: 'sword2', text: `Beat wave ${next}`, of: next };
  }
  /** Whether the player got as far as this goal. */
  reached(id: GoalId): boolean {
    return this.index >= GOALS.findIndex((goal) => goal.id === id);
  }
  get done(): boolean {
    return this.count >= this.current.of;
  }

  /** Returns true when this counted for the current goal. For waves, `n` is the wave that was beaten. */
  hit(id: GoalId, n = 1): boolean {
    if (id === 'wave') this.best = Math.max(this.best, n);
    if (this.current.id !== id) {
      this.early[id] = id === 'wave' ? this.best : (this.early[id] ?? 0) + n;
      return false;
    }
    this.count = id === 'wave' ? Math.max(this.count, n) : this.count + n;
    return true;
  }

  /** Moves on to the next goal, with credit for what was done early. */
  next(): void {
    if (GOALS[this.index]) this.index += 1;
    const { id } = this.current;
    this.count = (id === 'wave' ? this.best : this.early[id]) ?? 0;
  }
}
