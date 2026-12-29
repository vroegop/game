import { Emitter } from './events';
import type { GameEvents } from './gameEvents';
import { HomeSim, newHome, type AwayReport, type HomeState } from './home/home';
import { newPlayer, Player, type PlayerState } from './player';
import type { Rng } from './rng';
import { Timers } from './sim/timers';
import { WildSim } from './wild/wild';

export interface GameState {
  player: PlayerState;
  home: HomeState;
}
export const newGame = (): GameState => ({ player: newPlayer(), home: newHome() });

/** The whole game without a screen: the player, the home island, and maybe a trip to the Wildlands. */
export class Game {
  readonly events: Emitter<GameEvents>;
  readonly player: Player;
  readonly home: HomeSim;
  /** The current trip to the Wildlands. */
  trip: WildSim | null = null;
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

  startTrip(): void {
    this.trip = new WildSim({ player: this.player, events: this.events, rng: this.rng });
  }
  endTrip(): void {
    if (!this.trip) return;
    this.trip = null;
    this.home.comeHome();
    this.events.emit('changed', undefined);
  }

  step(dt: number): void {
    this.player.clock += dt;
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
