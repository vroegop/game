import { WAYSTONE_IDS, waystoneAt, type WaystoneId } from '../../core/data';
import { distance } from '../../core/math';
import { SIGN_HEIGHT, waystone } from '../craft/waystone';
import type { Flock } from '../engine/flock';
import { now, random } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** Paces from which the light of a stone draws sparks. */
const NEAR = 24;

/** Old stones far from everything. They wake up when the player finds them. */
export class WaystonesView implements View {
  private readonly stage: Stage;
  private readonly asleep: Flock;
  private readonly awake: Flock;
  private readonly slots = new Map<WaystoneId, number>();

  constructor(stage: Stage) {
    this.stage = stage;
    this.asleep = stage.flock(waystone(false), { room: WAYSTONE_IDS.length });
    this.awake = stage.flock(waystone(true), { room: WAYSTONE_IDS.length });
    const { stones } = stage.game.home.explorer;
    for (const id of WAYSTONE_IDS) {
      const { x, z } = waystoneAt(id);
      if (stones.includes(id)) this.light(id);
      else this.slots.set(id, this.asleep.add(x, 0, z));
    }
    stage.on('waystoneFound', ({ id }) => {
      const { x, z } = waystoneAt(id);
      this.asleep.remove(this.slots.get(id)!);
      this.light(id);
      stage.shake(0.12);
      stage.sparks.burst({ x, y: SIGN_HEIGHT, z }, palette.waystone.sparks, 34, {
        speed: 6,
        up: 5,
        life: 1.2,
        gravity: 3,
      });
    });
    stage.on('movedQuickly', ({ to }) =>
      stage.sparks.burst({ x: to.x, y: 0.9, z: to.z }, palette.waystone.sparks, 26, {
        speed: 4,
        up: 5,
        life: 1.4,
        gravity: 2,
      }),
    );
  }

  update(): void {
    const { hero, explorer } = this.stage.game.home;
    if (!now(5)) return;
    const near = explorer.stones.map(waystoneAt).find((at) => distance(at, hero.position) < NEAR);
    if (!near) return;
    this.stage.sparks.add(
      { x: near.x + random(-0.8, 0.8), y: random(0.3, 2.4), z: near.z + random(-0.8, 0.8) },
      palette.waystone.sparks,
      { velocity: [0, random(0.4, 0.9), 0], size: 0.18, life: 1.8 },
    );
  }

  private light(id: WaystoneId): void {
    const { x, z } = waystoneAt(id);
    this.awake.add(x, 0, z);
    this.stage.halo({ x: x + 0.4, y: SIGN_HEIGHT, z: z + 0.4 }, palette.waystone.glow, 4.5);
  }
}
