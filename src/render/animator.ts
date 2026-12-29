import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  LoopOnce,
  LoopRepeat,
  type Object3D,
} from 'three';

/** Plays one clip at a time with crossfades. Loops repeat; one-shots play from the start every time. */
export class Animator<Clip extends string> {
  private readonly mixer: AnimationMixer;
  private readonly clips: Record<Clip, AnimationClip>;
  private current: AnimationAction | null = null;
  private currentName: Clip | null = null;

  constructor(root: Object3D, clips: Record<Clip, AnimationClip>) {
    this.mixer = new AnimationMixer(root);
    this.clips = clips;
  }

  loop(name: Clip, fade = 0.18): void {
    if (this.currentName === name) return;
    this.start(name, fade, true);
  }

  once(name: Clip, fade = 0.08): void {
    this.start(name, fade, false);
  }

  update(dt: number): void {
    this.mixer.update(dt);
  }

  dispose(): void {
    this.mixer.stopAllAction();
  }

  private start(name: Clip, fade: number, repeat: boolean): void {
    const action = this.mixer.clipAction(this.clips[name]);
    const previous = this.current;
    action.reset().setLoop(repeat ? LoopRepeat : LoopOnce, repeat ? Infinity : 1);
    action.clampWhenFinished = !repeat;
    action.play();
    if (previous && previous !== action) action.crossFadeFrom(previous, fade, false);
    this.current = action;
    this.currentName = name;
  }
}
