import type { Vec2 } from '../../core/math';
import { crossMark, LID_OPEN, pit, trunk } from '../craft/shore';
import { ease, now, random, smooth } from '../engine/frame';
import { build } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { openChest } from './shoreView';

const TRUNK_SIZE = 0.7;
/** Seconds that the open chest and the hole stay. */
const STAYS = 7;

/** The cross on the ground, the hole, and the chest that comes out of it. */
export class TreasureView implements View {
  private readonly stage: Stage;
  private readonly cross = build(crossMark(), false);
  private readonly hole = build(pit());
  private readonly chest: ReturnType<typeof trunk>;
  private width = 0;
  /** The chest is out of the ground. */
  private found = false;

  constructor(stage: Stage) {
    this.stage = stage;
    this.chest = trunk(stage.models, TRUNK_SIZE);
    this.cross.scale.setScalar(1.3);
    this.hole.visible = this.chest.body.visible = false;
    stage.stand(this.chest.body);
    stage.lay(this.cross, this.hole);
    stage.on('dug', ({ at }) => {
      const { chips } = stage;
      chips.burst({ ...at, y: 0.3 }, palette.hole, 16, { speed: 3, up: 6, size: 0.16 });
      stage.dust({ ...at, y: 0.2 }, 5, 0.22);
    });
    stage.on('treasureFound', ({ at }) => this.rise(at));
  }

  update(): void {
    const { stage, cross, hole } = this;
    const { at, dug } = stage.game.home.surprises.treasure;
    cross.visible = at !== null && dug === 0;
    if (!at) return;
    cross.position.set(at.x, 0, at.z);
    if (now(1.6))
      stage.sparks.add({ x: at.x + random(-0.8, 0.8), y: 0.15, z: at.z + random(-0.8, 0.8) }, palette.gold, {
        size: 0.3,
        life: 1.1,
        velocity: [0, 0.7, 0],
      });
    if (this.found) return;
    this.width += (dug - this.width) * smooth(12);
    hole.visible = dug > 0;
    hole.position.set(at.x, 0, at.z);
    hole.scale.setScalar(Math.max(0.01, 0.45 + 0.65 * this.width));
  }

  private rise(at: Vec2): void {
    const { stage, chest, hole } = this;
    const { body, lid } = chest;
    this.found = true;
    this.width = 0;
    lid.rotation.x = 0;
    body.visible = hole.visible = true;
    // Its front faces the camera.
    body.rotation.y = Math.PI / 4;
    hole.position.set(at.x, 0, at.z);
    hole.scale.setScalar(1.15);
    stage.tween(
      0.5,
      (k) => {
        body.position.set(at.x, -1 + 1.02 * ease.back(k) + Math.sin(k * Math.PI) * 0.5, at.z);
        body.scale.setScalar(TRUNK_SIZE);
      },
      () => {
        stage.dust({ ...at, y: 0.2 }, 12, 0.32);
        openChest(stage, chest, at);
      },
    );
    stage.after(STAYS, () => {
      lid.rotation.x = LID_OPEN;
      stage.tween(
        0.6,
        (k) => {
          body.position.y = 0.02 - 1.3 * k * k;
          hole.scale.setScalar(Math.max(0.01, 1.15 * (1 - k)));
        },
        () => {
          this.found = body.visible = hole.visible = false;
        },
      );
    });
  }
}
