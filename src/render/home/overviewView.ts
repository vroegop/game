import { LANDMARK_IDS, WORLD } from '../../core/data';
import { CHART_CELLS } from '../../core/home/explore';
import { placeOf } from '../../core/home/guide';
import { PLAYER } from '../../core/home/home';
import { CAMP } from '../../core/home/island';
import { LANDMARK_SPOTS } from '../../core/home/layout';
import type { Vec2 } from '../../core/math';
import { overlay } from '../../app/overlay';
import { headingOnChart } from '../chart';
import type { Stage, View } from '../engine/stage';
import { LOOKS } from './sceneryView';

/** From here on, signs take the place of details. */
export const SIGNS_FROM = 0.5;

/** The signs of the view from above. They stand where the player has been, and clouds hide the rest. */
export class OverviewView implements View {
  private readonly stage: Stage;
  constructor(stage: Stage) {
    this.stage = stage;
  }

  update(): void {
    const { stage } = this;
    if (stage.overview < SIGNS_FROM) return;
    const { hero, pieces, boat, gate, guide } = stage.game.home;
    const { position, heading } = hero;
    overlay.place('far-hero', stage.toScreen(position.x, 3.4, position.z));
    overlay.get('far-hero')?.style.setProperty('--turn', `${headingOnChart(heading)}rad`);
    this.place('far-home', pieces.bedOf(PLAYER) ?? CAMP, 3.6);
    this.place('far-gate', gate, 5.4);
    this.place('far-boat', boat.body.position, 3.2);
    // The next landmark already has the sign of the quest.
    const goal = guide.landmark();
    const next = goal && placeOf(goal);
    for (const id of LANDMARK_IDS) {
      const spot = LANDMARK_SPOTS[id];
      const taken = next && next.x === spot.x && next.z === spot.z;
      this.place(`far-${id}`, taken ? null : spot, LOOKS[id].height);
    }
  }

  private place(sign: string, at: Vec2 | null, height: number): void {
    const { stage } = this;
    overlay.place(sign, at && this.isSeen(at) ? stage.toScreen(at.x, height, at.z) : null);
  }
  private isSeen({ x, z }: Vec2): boolean {
    const [i, j] = [Math.floor((x - WORLD.x) / WORLD.cell), Math.floor((z - WORLD.z) / WORLD.cell)];
    return this.stage.game.home.explorer.seen[j * CHART_CELLS + i] === 1;
  }
}
