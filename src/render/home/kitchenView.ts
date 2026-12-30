import type { Group } from 'three';
import { CAMP } from '../../core/home/island';
import { fish } from '../craft/food';
import { frame, now, random } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** What is on the fire: a fish that turns, or the big pot. */
export class KitchenView implements View {
  private readonly stage: Stage;
  private readonly raw = fish();
  private readonly pot: Group;
  private shown: Group | null = null;

  constructor(stage: Stage) {
    this.stage = stage;
    this.pot = stage.models.make('cauldron', 0.8);
    this.pot.position.set(CAMP.x, 0.42, CAMP.z);
    this.raw.position.set(CAMP.x, 1.5, CAMP.z);
    this.raw.scale.setScalar(1.25);
    this.pot.visible = this.raw.visible = false;
    stage.root.add(this.pot, this.raw);
    stage.on('cookingStarted', ({ meal }) => {
      const next = meal === 'grilled' ? this.raw : this.pot;
      if (next !== this.shown) stage.pop(next, next === this.raw ? 1.25 : 0.8);
    });
    stage.on('cooked', ({ at }) =>
      stage.sparks.burst({ x: at.x, y: 1.2, z: at.z }, [palette.gold, palette.goldLight], 16, { up: 4 }),
    );
  }
  update(): void {
    const { cooking } = this.stage.game.home.kitchen;
    this.shown = !cooking ? null : cooking === 'grilled' ? this.raw : this.pot;
    this.raw.visible = this.shown === this.raw;
    this.pot.visible = this.shown === this.pot;
    if (!this.shown) return;
    this.raw.rotation.set(Math.PI / 2 + Math.sin(frame.time * 2) * 0.7, 0, 0);
    this.pot.rotation.z = Math.sin(frame.time * 9) * 0.02;
    if (!now(9)) return;
    const at = { x: CAMP.x + random(-0.25, 0.25), y: 1.3, z: CAMP.z + random(-0.25, 0.25) };
    this.stage.chips.burst(at, palette.smoke, 1, { speed: 0.3, up: 1.6, size: 0.2, gravity: -1, life: 1.1 });
  }
}
