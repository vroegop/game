import { Euler, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { SHOT } from '../../core/data';
import { angleDelta, clamp, distance, lerp } from '../../core/math';
import { calm, ease, frame, smooth } from '../engine/frame';
import type { Stage } from '../engine/stage';
import { TALL } from './herdShape';

/** The lens of a hunter, and how it closes in when the string is pulled. A page on its side needs less height. */
const LENS = { open: 62, aims: 37, flat: 46 };
/** Where the forest starts to fade, and where nothing shows any more, in paces. */
export const HAZE = [13, 64] as const;
/** The eyes are low for who sneaks, higher for who runs, and come up a little for the shot. */
const HEIGHT = { still: 1.42, sneak: 1.38, run: 1.72, aims: 1.56, hidden: 1.14 };
/** Seconds that the camera takes to come down into the eyes, and to leave them. */
const GLIDES = { down: 1.25, up: 0.85 };
/** Leaves and stems may come this close to an eye. */
const NEAR = { eyes: 0.14, above: 0.5 };
/** Radians for a pixel of a finger, and how far up and down the hunter can look. */
const FINGER = { across: 0.0043, up: 0.003 };
const PITCH = { most: 0.62, least: -0.66, rest: -0.05 };
/** Paces for two steps, and how far the head goes up, down and aside with them. */
const STRIDE = 2.5;
const BOB = { sneak: 0.022, run: 0.06, leans: 0.007 };

const pose = { at: new Vector3(), turn: new Quaternion() };
const euler = new Euler(0, 0, 0, 'YXZ');

/** What a hunter sees: the camera comes down from above into the eyes of the hero, and goes up again after the hunt. */
export class Eyes {
  /** How far up the hunter looks. */
  pitch = PITCH.rest;
  /** The height of the eyes above the ground, without the steps. */
  height = HEIGHT.still;
  /** Goes on with every pace, in parts of two steps. */
  stride = 0;
  /** How far the steps show, 0 to 1. */
  walks = 0;
  /** From an open view to a close one, 0 to 1. */
  aims = 0;
  /** How fast the view turns to the left, in radians a second. */
  swings = 0;
  private part = 0;
  private yaw = 0;
  private readonly stage: Stage;
  private readonly last = { x: 0, z: 0 };

  constructor(stage: Stage) {
    this.stage = stage;
    stage.on('huntStarts', () => (this.pitch = PITCH.rest));
  }

  /** A finger looks around. It turns the hunter, and only the view goes up and down. */
  drag(dx: number, dy: number): void {
    const { stalk } = this.stage.game.home;
    const slower = lerp(1, LENS.aims / LENS.open, this.aims);
    stalk.turn(-dx * FINGER.across * slower);
    this.pitch = clamp(this.pitch - dy * FINGER.up * slower, PITCH.least, PITCH.most);
  }

  /** Call when the camera is where it would be without a hunt. */
  update(camera: PerspectiveCamera): void {
    const { stage } = this;
    const { stalk, hero } = stage.game.home;
    const step = frame.delta / (stalk.active ? GLIDES.down : GLIDES.up);
    this.part = clamp(this.part + (stalk.active ? step : -step), 0, 1);
    const k = ease.inOut(this.part);
    stage.eyes = k;
    const near = k ? NEAR.eyes : NEAR.above;
    if (near !== camera.near) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    stage.haze(k ? [lerp(140, HAZE[0], k), lerp(260, HAZE[1], k)] : null);
    if (!k) return;

    const x = lerp(hero.previous.x, hero.position.x, frame.alpha);
    const z = lerp(hero.previous.z, hero.position.z, frame.alpha);
    if (stalk.active) this.look({ x, z });
    const bob = this.step({ x, z });
    const up = stage.heightAt(x, z) + hero.lift + this.height;
    pose.at.set(
      x + Math.cos(this.yaw) * bob * Math.sin(this.stride * Math.PI),
      up - bob * Math.abs(Math.cos(this.stride * Math.PI)),
      z - Math.sin(this.yaw) * bob * Math.sin(this.stride * Math.PI),
    );
    // A camera looks along -z.
    euler.set(this.pitch, this.yaw + Math.PI, this.walks * BOB.leans * Math.sin(this.stride * Math.PI));
    pose.turn.setFromEuler(euler);
    camera.position.lerp(pose.at, k);
    camera.quaternion.slerp(pose.turn, k);
    const open = window.innerWidth > window.innerHeight ? LENS.flat : LENS.open;
    camera.fov = lerp(camera.fov, lerp(open, LENS.aims, ease.inOut(this.aims)), k);
    camera.updateProjectionMatrix();
  }

  private look(eye: { x: number; z: number }): void {
    const { stalk } = this.stage.game.home;
    const { drawn, target, step, look, lookedAt } = stalk;
    const yaw = lerp(lookedAt, look, frame.alpha);
    const turned = frame.delta ? angleDelta(this.yaw, yaw) / frame.delta : 0;
    this.swings += (clamp(turned, -4, 4) - this.swings) * smooth(10);
    this.yaw = yaw;
    const aims = drawn !== null;
    this.aims = clamp(this.aims + (aims ? frame.delta / SHOT.draw : -frame.delta / 0.35), 0, 1);
    const height = aims ? HEIGHT.aims : stalk.bush ? HEIGHT.hidden : HEIGHT[step.how];
    this.height += (height - this.height) * smooth(5);
    if (!aims || !target || stalk.steered) return;
    const { position } = target.body;
    const rise = this.stage.heightAt(position.x, position.z) - this.stage.heightAt(eye.x, eye.z);
    const pitch = Math.atan2(rise + TALL[target.quarry].chest - this.height, distance(eye, position));
    this.pitch += (pitch - this.pitch) * smooth(SHOT.follows);
  }
  /** How far the head goes down with a step. */
  private step(at: { x: number; z: number }): number {
    const { how } = this.stage.game.home.stalk.step;
    const { last } = this;
    const length = distance(last, at);
    Object.assign(last, at);
    if (length < 1) this.stride = (this.stride + length / STRIDE) % 2;
    this.walks += ((how === 'still' ? 0 : 1) - this.walks) * smooth(8);
    return calm ? 0 : this.walks * (how === 'run' ? BOB.run : BOB.sneak);
  }
}
