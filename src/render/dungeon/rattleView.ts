import { Color } from 'three';
import type { DungeonRun } from '../../core/dungeon/dungeon';
import { distance, headingTo } from '../../core/math';
import { trailArrows } from '../craft/marks';
import { Figure } from '../engine/figure';
import { frame, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** A little skeleton. */
const RATTLE = 0.66;

/** Rattle, who shows what to do in a room with a puzzle when nobody found it for a while. */
export class RattleView implements View {
  private readonly stage: Stage;
  private readonly trip: DungeonRun;
  private readonly arrows = trailArrows();
  private rattle: Figure | null = null;

  constructor(stage: Stage, trip: DungeonRun) {
    this.stage = stage;
    this.trip = trip;
    this.arrows.material.uniforms.calm!.value = new Color(palette.wayOn);
    stage.lay(this.arrows);
  }
  update(): void {
    this.drawHint();
  }
  dispose(): void {
    this.arrows.geometry.dispose();
    this.arrows.material.dispose();
  }
  /** Rattle stands behind the cask and waves, and arrows on the floor go where it has to go. */
  private drawHint(): void {
    const { stage, trip, arrows } = this;
    const { hint, guide } = trip;
    const { uniforms } = arrows.material;
    const goal = hint ? 1 : 0;
    uniforms.show!.value += (goal - uniforms.show!.value) * smooth(4);
    arrows.visible = uniforms.show!.value > 0.02;
    uniforms.time!.value = frame.time * 1.4;
    if (hint) {
      const { from, to } = hint;
      const long = Math.max(1, distance(from, to) - 1);
      arrows.position.set((from.x + to.x) / 2, 0.07, (from.z + to.z) / 2);
      arrows.rotation.z = headingTo(from, to);
      arrows.scale.set(1.5, long, 1);
    }
    if (guide.hidden) {
      if (this.rattle) this.rattle.object.visible = false;
      return;
    }
    if (!this.rattle) {
      this.rattle = new Figure(stage.models, guide, 'skeletonMinion');
      this.rattle.object.scale.setScalar(RATTLE);
      stage.stand(this.rattle.object);
    }
    this.rattle.object.visible = true;
    this.rattle.update();
  }
}
