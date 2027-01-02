import { Box3, Object3D, Quaternion, Vector3 } from 'three';
import type { WeaponId } from '../../core/data';
import { dressed, shield } from '../craft/outfit';
import { arrowInHand, tool } from '../craft/tools';
import { Figure } from '../engine/figure';
import { frame, now, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import type { DungeonRun } from '../../core/dungeon/dungeon';
import { palette } from '../palette';
import { pops } from '../../app/pops';

/** Where the top of a staff points while nothing is cast: up, and out from under a wide hat. */
const RESTING = new Vector3(-0.62, 0.78, 0.1).normalize();
const UP = new Vector3(0, 1, 0);
const shining = new Vector3();
const [top, turn] = [new Vector3(), new Quaternion()];

/** The hero in a dungeon, with weapon and shield. */
export class FighterView implements View {
  readonly figure: Figure;
  private readonly stage: Stage;
  private readonly trip: DungeonRun;
  /** What is in each hand with every weapon. */
  private readonly arms: Record<WeaponId, { right: Object3D; left: Object3D }>;
  private armed: WeaponId | null = null;
  /** Where light gathers on each weapon, from the hand. */
  private readonly tips: Record<WeaponId, Vector3>;

  constructor(stage: Stage, trip: DungeonRun) {
    this.stage = stage;
    this.trip = trip;
    const { models, game } = stage;
    const { gear, items } = game.player;
    this.figure = new Figure(models, trip.hero, dressed(models, game.player));
    this.arms = {
      sword: {
        right: gear.sword > 1 ? tool(models, 'sword', gear.sword) : tool(models, 'axe', gear.axe),
        left: shield(models, items),
      },
      bow: { right: arrowInHand(models), left: tool(models, 'bow', gear.bow) },
      staff: { right: tool(models, 'staff', gear.staff), left: new Object3D() },
    };
    const end = (weapon: Object3D, part: number) => {
      const { min, max } = new Box3().setFromObject(weapon);
      return new Vector3((min.x + max.x) / 2, min.y + (max.y - min.y) * part, (min.z + max.z) / 2);
    };
    this.tips = {
      sword: end(this.arms.sword.right, 0.94),
      bow: end(this.arms.bow.left, 0.5),
      staff: end(this.arms.staff.right, 0.93),
    };
    stage.root.add(this.figure.object);

    const gold = [palette.gold, palette.goldLight];
    const { position } = this.figure.object;
    const at = (y: number) => ({ x: position.x, y, z: position.z });
    stage.on('levelUp', () => stage.sparks.burst(at(1.6), gold, 22, { up: 6 }));
    stage.on('boostTaken', () => stage.sparks.burst(at(1.6), gold, 26, { speed: 5, up: 6 }));
    stage.on('blowGuarded', () => {
      stage.shake(0.15);
      stage.sparks.burst(at(1.2), palette.armor, 24, { speed: 6, up: 3 });
      const screen = stage.toScreen(position.x, 3.2, position.z);
      if (screen) pops.emit('float', { ...screen, text: 'Blocked!', tone: 'gold' });
    });
    stage.on('heroHurt', () => stage.shake(0.4));
    stage.on('shockwave', () =>
      stage.sparks.burst(at(0.5), palette.shockwave, 30, { speed: 11, up: 1, life: 0.5 }),
    );
    stage.on('perfectStrike', ({ combo }) => {
      if (combo !== 1 && combo % 3) return;
      const screen = stage.toScreen(position.x, 3.2, position.z);
      const text = combo > 1 ? `Perfect ×${combo}` : 'Perfect!';
      if (screen) pops.emit('float', { ...screen, text, tone: 'gold' });
    });
  }
  update(): void {
    const { figure, trip } = this;
    if (trip.weapon !== this.armed) {
      this.armed = trip.weapon;
      figure.hold('right', this.arms[trip.weapon].right);
      figure.hold('left', this.arms[trip.weapon].left);
    }
    // The arrow is in the hand only while the string is drawn.
    this.arms.bow.right.visible = trip.hero.action?.move === 'draw';
    figure.update();
    if (trip.weapon === 'staff') this.holdStaff();
    // Blinks for as long as nothing can hurt them.
    figure.object.visible = !(trip.safe > 0 && !trip.result && Math.floor(frame.time * 12) % 2);
    const { x, z } = figure.object.position;
    if (trip.hero.gait === 'run' && !trip.hero.busy && now(5)) this.stage.dust({ x, y: 0.1, z }, 1, 0.16);
  }

  /** The point of the sword, the middle of the bow or the stone of the staff. */
  tip(): Vector3 {
    const { weapon } = this.trip;
    const held = this.arms[weapon][weapon === 'bow' ? 'left' : 'right'];
    return held.localToWorld(shining.copy(this.tips[weapon]));
  }
  /** Beside the hero, and forward as the hand swings it for a spell. */
  private holdStaff(): void {
    const staff = this.arms.staff.right;
    if (this.trip.hero.action?.move === 'spell') turn.identity();
    else {
      staff.parent!.getWorldQuaternion(turn).invert();
      top.copy(RESTING).applyQuaternion(this.figure.object.quaternion).applyQuaternion(turn);
      turn.setFromUnitVectors(UP, top);
    }
    staff.quaternion.slerp(turn, smooth(18));
  }
}
