import { frame } from '../engine/frame';
import type { Flock } from '../engine/flock';
import { bake } from '../engine/geometry';
import { tint } from '../engine/models';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** Gems on the ground and on their way to the hero. One draw call for all of them. */
export class GemsView implements View {
  private readonly stage: Stage;
  private readonly flock: Flock;
  private slots = 0;

  constructor(stage: Stage) {
    this.stage = stage;
    this.flock = stage.flock(bake(tint(stage.models.make('gem'), palette.gem, true)));
  }
  update(): void {
    const gems = this.stage.game.trip?.gems ?? [];
    while (this.slots < gems.length) this.slots = this.flock.add(0, 0, 0) + 1;
    for (let i = 0; i < this.slots; i++) {
      const gem = gems[i];
      if (!gem) {
        this.flock.hide(i);
        continue;
      }
      const float = gem.y <= 0.75 ? Math.sin(frame.time * 3) * 0.06 : 0;
      this.flock.set(i, gem.x, gem.y + float, gem.z, gem.age * 3, 0.72);
    }
  }
}
