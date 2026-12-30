import { Vector3 } from 'three';
import type { GroundPointer } from '../../app/controls';
import { CAMP } from '../../core/home/island';
import { distance, type Vec2 } from '../../core/math';
import { calm, ease, frame, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import type { GhostView } from './ghostView';
import type { PiecesView } from './piecesView';

export const HOME_FOV = 25;
/** The camera looks from the south-east, so "up" on the screen is north-west. */
export const HOME_YAW = Math.PI / 4;
const DUSK = 0.61;
const FAR_FROM_HOME = 40;

/** The camera from above, the time of day, and the one real lamp. */
export class HomeCamera implements View, GroundPointer {
  private readonly stage: Stage;
  private readonly ghost: GhostView;
  private readonly pieces: PiecesView;
  private readonly view = { x: 0, z: 0, yaw: HOME_YAW, tilt: 0.82, far: 53, up: 0.6, ahead: 0 };
  private readonly goal = { ...this.view };
  /** After Play the camera comes down slowly for a moment. */
  private swoop = 0;
  private wasTitle: boolean;
  /** 1 on the title screen, which always shows the evening. Then it glides to the real hour. */
  private evening: number;

  constructor(stage: Stage, ghost: GhostView, pieces: PiecesView) {
    this.stage = stage;
    this.ghost = ghost;
    this.pieces = pieces;
    this.wasTitle = !stage.game.home.playing;
    this.evening = this.wasTitle ? 1 : 0;
    this.aim();
    Object.assign(this.view, this.goal);
    this.light();
  }

  /** Things in the world move along with the finger. */
  drag(dx: number, dy: number): Vec2 {
    const { far, tilt } = this.view;
    const k = (2 * Math.tan((HOME_FOV * Math.PI) / 360) * far) / window.innerHeight;
    const right = dx * k;
    const down = (dy * k) / Math.sin(tilt);
    return { x: (right + down) * Math.SQRT1_2, z: (down - right) * Math.SQRT1_2 };
  }
  under(x: number, y: number): Vec2 {
    const { camera } = this.stage;
    const ray = new Vector3((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2, 0.5);
    ray.unproject(camera).sub(camera.position);
    const k = -camera.position.y / ray.y;
    return { x: camera.position.x + ray.x * k, z: camera.position.z + ray.z * k };
  }

  update(): void {
    const { view, goal, stage } = this;
    const title = !stage.game.home.playing;
    const starts = this.wasTitle && !title;
    if (starts) this.swoop = 1.8;
    this.wasTitle = title;
    this.swoop -= frame.delta;
    this.aim();
    // Who left the game far from home goes on there, without a flight over the sea.
    if (starts && distance(view, goal) > FAR_FROM_HOME) Object.assign(view, { x: goal.x, z: goal.z });
    const k = smooth(this.swoop > 0 ? 2.6 : 6);
    for (const key of Object.keys(view) as (keyof typeof view)[]) view[key] += (goal[key] - view[key]) * k;
    const { camera } = stage;
    const flat = view.far * Math.cos(view.tilt);
    const x = view.x + Math.sin(view.yaw) * view.ahead;
    const z = view.z + Math.cos(view.yaw) * view.ahead;
    camera.position.set(
      x + Math.sin(view.yaw) * flat,
      view.up + view.far * Math.sin(view.tilt),
      z + Math.cos(view.yaw) * flat,
    );
    camera.lookAt(x, view.up, z);
    camera.updateMatrixWorld();
    this.light();
  }

  private aim(): void {
    const { goal, stage } = this;
    const { hero, builder, playing } = stage.game.home;
    const wide = window.innerWidth > window.innerHeight ? 0.72 : 1;
    if (!playing) {
      const sway = calm ? 0 : Math.sin(frame.time * 0.12) * 0.2;
      const at = { x: CAMP.x + 1, z: CAMP.z };
      Object.assign(goal, at, { yaw: 2.7 + sway, tilt: 0.33, far: 30, up: 2, ahead: 0 });
    } else if (builder.active) {
      // The piece stands above the menu, not in the middle of the screen.
      // For the bed of a helper it moves back, to show the ground around it.
      const [far, ahead] = builder.helperBed ? [76, 5.2] : [50, 3.4];
      Object.assign(goal, this.ghost.at, { yaw: HOME_YAW, tilt: 0.98, far: far * wide, up: 0, ahead });
    } else {
      const { now } = stage.game.home.night;
      goal.x = hero.previous.x + (hero.position.x - hero.previous.x) * frame.alpha;
      goal.z = hero.previous.z + (hero.position.z - hero.previous.z) * frame.alpha;
      goal.yaw = HOME_YAW;
      goal.tilt = 0.82;
      // Closer while the hero sleeps.
      // On the water there is more to look out for.
      const { boat } = stage.game.home;
      const far = !boat.aboard ? 53 : boat.id === 'raft' ? 66 : 78;
      goal.far = (now === 'bed' ? 34 : now ? 42 : far) * wide;
      goal.up = 0.6;
      goal.ahead = 0;
    }
  }

  private light(): void {
    const { stage, view } = this;
    const { hour } = stage.game.player.energy;
    this.evening = stage.game.home.playing ? Math.max(0, this.evening - frame.delta / 2.4) : 1;
    // From the evening back to daylight without passing through the night.
    const k = ease.inOut(this.evening);
    const from = hour > DUSK ? hour : Math.max(hour, 0.42);
    stage.daylight(this.evening ? from + (DUSK - from) * k : hour);
    stage.lightAt(view.x, view.z);

    const { lamp, glow, game } = stage;
    const hero = game.home.hero.position;
    const { fire } = game.home.kitchen;
    const at = this.pieces.lampNear(hero) ?? (distance(hero, fire) < 9 ? fire : null);
    const height = at === fire ? 1.2 : 1.9;
    if (at && lamp.intensity < 0.3) lamp.position.set(at.x, height, at.z);
    const here = at !== null && Math.hypot(lamp.position.x - at.x, lamp.position.z - at.z) < 0.1;
    const wanted = here ? glow * 15 * (0.94 + 0.06 * Math.sin(frame.time * 10)) : 0;
    lamp.intensity += (wanted - lamp.intensity) * smooth(5);
  }
}
