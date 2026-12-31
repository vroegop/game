import { fireSign, overlay } from '../../app/overlay';
import { FIRE } from '../../core/data';
import { FIRES } from '../../core/home/layout';
import { distance, type Vec2 } from '../../core/math';
import { GreatFlame, hearth } from '../craft/nature';
import { now, random, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

interface Burning extends Vec2 {
  flame: GreatFlame;
  /** How large the flame is. It shrinks while the wood burns away, and 0 is out. */
  size: number;
  /** How large it will be in a moment. */
  goal: number;
  /** Takes away its light. Null when it is out. */
  dark: (() => void) | null;
}
/** The flame of a fire full of wood, and of one that is almost out. */
const FULL = 1.35;
const LOW = 0.55;
/** Flames further away than this stand still. */
const IN_SIGHT = 30;
/** Seconds that wood flies from the hero to the fire. */
const LANDS_AFTER = 0.4;

/** The flames of every campfire: those that were always there, and those of the player. */
export class FiresView implements View {
  private readonly stage: Stage;
  private readonly old: readonly Burning[];
  private built: Burning[] = [];
  private shown = '';

  constructor(stage: Stage) {
    this.stage = stage;
    // The hearth of a fire that the player built is drawn with all other pieces.
    const hearths = stage.flock(hearth(stage.models), { room: FIRES.length });
    for (const { x, z } of FIRES) hearths.add(x, 0, z);
    this.old = FIRES.map((at) => this.make(at));
    stage.on('campfireLit', ({ at }) => {
      stage.sparks.burst({ ...at, y: 0.5 }, palette.embers, 26, { speed: 2, up: 4.5, life: 0.9 });
      stage.dust({ ...at, y: 0.2 }, 8, 0.2);
    });
    stage.on('woodAdded', ({ at, delay }) =>
      stage.after(delay + LANDS_AFTER, () =>
        stage.sparks.burst({ ...at, y: 0.6 }, palette.embers, 7, { speed: 1.4, up: 3, life: 0.7 }),
      ),
    );
  }

  update(): void {
    this.sync();
    const { stage } = this;
    for (const fire of this.old) this.burn(fire);
    for (const fire of this.built) this.burn(fire);
    this.placeSigns();
    const { fire } = stage.game.home.kitchen;
    if (distance(fire, stage.game.home.hero.position) > IN_SIGHT) return;
    const isIt = ({ x, z }: Vec2) => x === fire.x && z === fire.z;
    const near = this.old.find(isIt) ?? this.built.find(isIt);
    if (!near) return;
    if (!near.dark) return this.smoke(near);
    near.flame.update();
    if (!now(9)) return;
    const at = { x: near.x + random(-0.2, 0.2), y: 0.9, z: near.z + random(-0.2, 0.2) };
    const velocity = [random(-0.3, 0.3), random(1, 2.2), random(-0.3, 0.3)] as const;
    stage.sparks.add(at, palette.embers, { velocity, size: 0.15, life: 1.5, wander: 0.4 });
  }

  /** Grows and shrinks with the wood that lies there. The title screen always has a warm fire. */
  private burn(fire: Burning): void {
    const { stage } = this;
    const { home } = stage.game;
    const wood = home.playing ? (home.hearths.at(fire)?.wood ?? FIRE.holds) : FIRE.holds;
    const goal = wood ? LOW + (FULL - LOW) * Math.min(1, wood / FIRE.holds) : 0;
    if (goal !== fire.goal) {
      fire.dark?.();
      fire.dark = goal ? this.glow(fire, goal) : null;
      fire.flame.object.visible = goal > 0;
      if (!fire.goal) fire.size = 0.05;
      fire.goal = goal;
    }
    if (!goal || fire.size === goal) return;
    fire.size += (goal - fire.size) * smooth(6);
    if (Math.abs(goal - fire.size) < 0.004) fire.size = goal;
    fire.flame.object.scale.setScalar(fire.size);
  }
  private glow({ x, z }: Vec2, size: number): () => void {
    return this.stage.halo({ x, y: 0.8, z }, palette.fire, 5.5 * (size / FULL), true);
  }
  /** Cold ashes. */
  private smoke({ x, z }: Vec2): void {
    if (!now(2.5)) return;
    const at = { x: x + random(-0.25, 0.25), y: 0.5, z: z + random(-0.25, 0.25) };
    this.stage.chips.burst(at, palette.smoke, 1, {
      speed: 0.2,
      up: 1.3,
      size: 0.2,
      gravity: -0.6,
      life: 1.8,
    });
  }
  /** A sign above a fire that needs wood. */
  private placeSigns(): void {
    const { stage } = this;
    const { hearths, hero } = stage.game.home;
    for (const hearth of hearths.list) {
      const shows = hearths.isLow(hearth) && distance(hearth, hero.position) < IN_SIGHT;
      overlay.place(fireSign(hearth), shows ? stage.toScreen(hearth.x, 2.5, hearth.z) : null);
    }
  }

  /** A fire that is being moved does not burn. */
  private sync(): void {
    const { root } = this.stage;
    const { pieces, builder } = this.stage.game.home;
    const key = `${pieces.version},${builder.moving?.key ?? ''}`;
    if (key === this.shown) return;
    this.shown = key;
    for (const { flame, dark } of this.built) {
      root.remove(flame.object);
      flame.dispose();
      dark?.();
    }
    this.built = pieces.list
      .filter((p) => p.id === 'campfire' && p !== builder.moving)
      .map((fire) => this.make(fire));
  }
  private make({ x, z }: Vec2): Burning {
    const flame = new GreatFlame(true);
    flame.object.position.set(x, 0.25, z);
    flame.object.scale.setScalar(FULL);
    this.stage.root.add(flame.object);
    return { x, z, flame, size: FULL, goal: FULL, dark: this.glow({ x, z }, FULL) };
  }
}
