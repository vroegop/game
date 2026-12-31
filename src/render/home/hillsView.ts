import { levelPlaces, type Relief } from '../../core/home/relief';
import type { Stage, View } from '../engine/stage';

/** Keeps the ground level around everything that was built. */
export class HillsView implements View {
  private readonly stage: Stage;
  private readonly relief: Relief;
  private version = -1;

  constructor(stage: Stage, relief: Relief) {
    this.stage = stage;
    this.relief = relief;
    this.update();
  }

  update(): void {
    const { home } = this.stage.game;
    if (home.pieces.version === this.version) return;
    this.version = home.pieces.version;
    for (const area of this.relief.follow(levelPlaces(home))) this.stage.settle(area);
  }
}
