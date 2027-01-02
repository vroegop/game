import type { DungeonId } from './data';
import { Emitter } from './events';
import type { GameEvents } from './gameEvents';
import { HomeSim, newHome, type AwayReport, type HomeState } from './home/home';
import { newPlayer, Player, type PlayerState } from './player';
import type { Rng } from './rng';
import { Timers } from './sim/timers';
import { DungeonRun } from './dungeon/dungeon';

export interface GameState {
  player: PlayerState;
  home: HomeState;
}
export const newGame = (): GameState => ({ player: newPlayer(), home: newHome() });

/** The whole game without a screen: the player, the home island, and maybe a visit to a dungeon. */
export class Game {
  readonly events: Emitter<GameEvents>;
  readonly player: Player;
  readonly home: HomeSim;
  /** The dungeon that the player is in. */
  trip: DungeonRun | null = null;
  private readonly rng: Rng;
  private readonly timers = new Timers();

  constructor(state: GameState, rng: Rng, events = new Emitter<GameEvents>()) {
    this.events = events;
    this.rng = rng;
    this.player = new Player(state.player, events, this.timers);
    this.home = new HomeSim({ events, player: this.player, rng, timers: this.timers }, state.home);
  }

  save(): GameState {
    return { player: this.player.save(), home: this.home.save() };
  }
  away(seconds: number): AwayReport {
    return this.home.away(seconds);
  }

  startTrip(id: DungeonId = this.home.dungeons.at ?? 'cellar'): void {
    this.trip = new DungeonRun({ player: this.player, events: this.events, rng: this.rng }, id, {
      atCamp: this.home.dungeons.toCamp,
    });
  }
  endTrip(): void {
    if (!this.trip) return;
    const { id } = this.trip;
    this.trip = null;
    this.home.comeHome(id);
    this.events.emit('changed', undefined);
  }

  step(dt: number): void {
    this.timers.step(dt);
    if (!this.trip) return this.home.step(dt);
    // The furnace at home burns on, also in slow motion.
    this.home.pass(dt);
    this.trip.step(dt);
  }

  /** How fast time runs: 1, or much less for a moment after a heavy hit. Pass in real time. */
  timeScale(dt: number): number {
    if (!this.trip || this.trip.slowMotion <= 0) return 1;
    this.trip.slowMotion -= dt;
    return 0.1;
  }
}
