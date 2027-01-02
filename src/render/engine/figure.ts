import {
  type AnimationAction,
  AnimationMixer,
  Group,
  LoopOnce,
  LoopRepeat,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import type { CharacterId } from '../../assets/generated';
import { angleDelta, lerp } from '../../core/math';
import type { Action, Body, Gait } from '../../core/sim/body';
import { frame } from './frame';
import type { Models } from './models';
import { isHidden } from './sight';

type Hand = 'right' | 'left';

const ahead = new Vector3();
const from = new Vector3();
const to = new Vector3();
const turn = new Quaternion();
const around = new Quaternion();
const at = new Vector3();

/** Turns a bone so that the next one lies in a direction of the world. */
function aim(bone: Object3D, next: Object3D, way: Vector3, part: number): void {
  // With what lies in between, such as the wrist: an old place of it would swing the arm to and fro.
  next.updateWorldMatrix(true, false);
  from.setFromMatrixPosition(bone.matrixWorld);
  to.setFromMatrixPosition(next.matrixWorld).sub(from).normalize();
  turn.setFromUnitVectors(to, way.normalize());
  // From the world into the space of the bone above it.
  bone.parent!.getWorldQuaternion(around);
  turn.multiply(around).premultiply(around.invert()).multiply(bone.quaternion);
  bone.quaternion.slerp(turn, part);
}

/** Draws a body from the simulation: where it is, how it walks, what it does and what it holds. */
export class Figure {
  readonly object = new Group();
  private readonly models: Models;
  private readonly body: Body;
  private readonly items: Record<Hand, Object3D | null> = { right: null, left: null };
  private readonly hands: Record<Hand, Object3D | null> = { right: null, left: null };
  private skin: Object3D | null = null;
  private mixer!: AnimationMixer;
  private playing: AnimationAction | null = null;
  private action: Action | null = null;
  private gait: Gait | null = null;

  constructor(models: Models, body: Body, look: CharacterId | Object3D) {
    this.models = models;
    this.body = body;
    this.wear(typeof look === 'string' ? models.character(look) : look);
    this.update();
  }

  /** Changes the whole body, for example into armour, and keeps what is in the hands. Returns the old one. */
  wear(skin: Object3D): Object3D | null {
    const old = this.skin;
    if (old) {
      this.mixer.stopAllAction();
      this.object.remove(old);
    }
    this.skin = skin;
    this.object.add(skin);
    this.mixer = new AnimationMixer(this.skin);
    this.playing = null;
    this.action = null;
    this.gait = null;
    this.skin.traverse((node) => {
      if (node.name === 'handslotr') this.hands.right = node;
      if (node.name === 'handslotl') this.hands.left = node;
    });
    for (const hand of ['right', 'left'] as const) {
      const item = this.items[hand];
      if (item) this.hands[hand]?.add(item);
    }
    return old;
  }
  /** Where a hand is in the world. */
  handAt(hand: Hand, at: Vector3): Vector3 {
    const slot = this.hands[hand];
    return slot ? slot.getWorldPosition(at) : at.copy(this.object.position);
  }
  hold(hand: Hand, item: Object3D | null): void {
    this.items[hand]?.removeFromParent();
    this.items[hand] = item;
    if (item) this.hands[hand]?.add(item);
  }

  update(): void {
    const { body, object } = this;
    const { position, previous, action, gait } = body;
    object.position.x = lerp(previous.x, position.x, frame.alpha);
    object.position.z = lerp(previous.z, position.z, frame.alpha);
    object.position.y = lerp(previous.lift, body.lift, frame.alpha);
    object.rotation.y = previous.yaw + angleDelta(previous.yaw, body.yaw) * frame.alpha;
    if (action) {
      if (action !== this.action) this.start(action);
    } else if (this.action || gait !== this.gait) this.walk(gait);
    if (!action) this.playing?.setEffectiveTimeScale(body.pace);
    this.action = action;
    this.gait = gait;
    this.mixer.update(frame.delta);
    this.skin!.visible = !body.hidden && !isHidden(object.position);
  }

  /** Brings both hands together in front of the chest, `part` of the way, after the clip moved them. */
  embrace(part: number): void {
    if (part < 0.01) return;
    const { skin, object } = this;
    for (const side of ['l', 'r'] as const) {
      const [upper, lower, hand] = (['upperarm', 'lowerarm', 'hand'] as const).map((name) =>
        skin!.getObjectByName(`${name}${side}`),
      );
      if (!upper || !lower || !hand) return;
      const out = side === 'l' ? 1 : -1;
      aim(upper, lower, ahead.set(0.34 * out, -0.62, 0.7).applyQuaternion(object.quaternion), part);
      aim(lower, hand, ahead.set(-0.52 * out, 0.12, 0.85).applyQuaternion(object.quaternion), part);
    }
  }

  /** Stretches the left arm towards a place in the world, `part` of the way, after the clip moved it. */
  reach(to: Vector3, part: number): void {
    const [upper, lower, hand] = (['upperarml', 'lowerarml', 'handl'] as const).map((name) =>
      this.skin!.getObjectByName(name),
    );
    if (part < 0.01 || !upper || !lower || !hand) return;
    for (const [bone, next] of [
      [upper, lower],
      [lower, hand],
    ] as const) {
      bone.updateWorldMatrix(true, false);
      aim(bone, next, ahead.copy(to).sub(at.setFromMatrixPosition(bone.matrixWorld)), part);
    }
  }

  private start(action: Action): void {
    const next = this.mixer.clipAction(this.models.move(action.move));
    next.setLoop(LoopOnce, 1);
    next.clampWhenFinished = true;
    this.play(next, 0.1);
    next.setEffectiveTimeScale(action.speed);
  }
  private walk(gait: Gait): void {
    const next = this.mixer.clipAction(this.models.clip(gait));
    next.setLoop(LoopRepeat, Infinity);
    if (next !== this.playing) this.play(next, this.playing ? 0.18 : 0);
  }
  private play(next: AnimationAction, fade: number): void {
    const before = this.playing;
    next.reset().play();
    if (before && before !== next && fade) next.crossFadeFrom(before, fade, false);
    this.playing = next;
  }
}
