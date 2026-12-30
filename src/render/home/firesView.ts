import { FIRES } from '../../core/home/layout';
import { distance, type Vec2 } from '../../core/math';
import { Flame, hearth } from '../craft/nature';
import { now, random } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

interface Burning extends Vec2 {
  flame: Flame;
  /** Takes away the flame and its light. */
  out: () => void;
}
/** Flames further away than this stand still. */
const IN_SIGHT = 30;

/** The flames of every campfire: those that were always there, and those of the player. */
export class FiresView implements View {
  private readonly stage: Stage;
  private readonly old: readonly Burning[];
  private built: Burning[] = [];
  private shown = '';

  constructor(stage: Stage) {
    this.stage = stage;
    // The hearth of a fire that the player built is drawn with all other pieces.
    const hearths = stage.flock(hearth(), { room: FIRES.length });
    for (const { x, z } of FIRES) hearths.add(x, 0, z);
    this.old = FIRES.map((at) => this.light(at));
  }

  update(): void {
    this.sync();
    const { stage } = this;
    const { fire } = stage.game.home.kitchen;
    if (distance(fire, stage.game.home.hero.position) > IN_SIGHT) return;
    const near = [...this.old, ...this.built].find(({ x, z }) => x === fire.x && z === fire.z);
    if (!near) return;
    near.flame.update();
    if (!now(9)) return;
    const at = { x: near.x + random(-0.2, 0.2), y: 0.9, z: near.z + random(-0.2, 0.2) };
    const velocity = [random(-0.3, 0.3), random(1, 2.2), random(-0.3, 0.3)] as const;
    stage.sparks.add(at, palette.embers, { velocity, size: 0.15, life: 1.5, wander: 0.4 });
  }

  /** A fire that is being moved does not burn. */
  private sync(): void {
    const { pieces, builder } = this.stage.game.home;
    const key = `${pieces.version},${builder.moving?.key ?? ''}`;
    if (key === this.shown) return;
    this.shown = key;
    for (const fire of this.built) fire.out();
    this.built = pieces.list
      .filter((p) => p.id === 'campfire' && p !== builder.moving)
      .map((fire) => this.light(fire));
  }
  private light({ x, z }: Vec2): Burning {
    const { root } = this.stage;
    const flame = new Flame();
    flame.object.position.set(x, 0.25, z);
    flame.object.scale.setScalar(1.05);
    root.add(flame.object);
    const dark = this.stage.halo({ x, y: 0.8, z }, palette.fire, 5.5, true);
    const out = () => {
      root.remove(flame.object);
      flame.dispose();
      dark();
    };
    return { x, z, flame, out };
  }
}
