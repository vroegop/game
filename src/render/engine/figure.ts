import { type AnimationAction, AnimationMixer, Group, LoopOnce, LoopRepeat, type Object3D } from 'three';
import type { CharacterId } from '../../assets/generated';
import { angleDelta, lerp } from '../../core/math';
import type { Action, Body, Gait } from '../../core/sim/body';
import { frame } from './frame';
import { tint, type Models, type Tint } from './models';

type Hand = 'right' | 'left';

/** Draws a body from the simulation: where it is, how it walks, what it does and what it holds. */
export class Figure {
  readonly object = new Group();
  private readonly models: Models;
  private readonly body: Body;
  private readonly items: Record<Hand, Object3D | null> = { right: null, left: null };
  private readonly hands: Record<Hand, Object3D | null> = { right: null, left: null };
  private wearing = '';
  private skin: Object3D | null = null;
  private mixer!: AnimationMixer;
  private playing: AnimationAction | null = null;
  private action: Action | null = null;
  private gait: Gait | null = null;

  constructor(models: Models, body: Body, character: CharacterId, color?: Tint) {
    this.models = models;
    this.body = body;
    this.wear(character, color);
    this.update();
  }

  /** Changes the whole body, for example into armour, and keeps what is in the hands. */
  wear(character: CharacterId, color?: Tint): void {
    const wearing = `${character}${String(color)}`;
    if (this.wearing === wearing) return;
    this.wearing = wearing;
    if (this.skin) {
      this.mixer.stopAllAction();
      this.object.remove(this.skin);
    }
    this.skin = this.models.character(character);
    if (color) tint(this.skin, color, character === 'paladin' ? 'plate' : 'metal');
    this.object.add(this.skin);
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
