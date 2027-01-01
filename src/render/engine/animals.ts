import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  type Bone,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  LoopOnce,
  LoopRepeat,
  Matrix4,
  type Object3D,
  Skeleton,
  SkinnedMesh,
  Sphere,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { lerp } from '../../core/math';
import { plain } from './geometry';
import { paint } from './paint';

/** The size of wool that was just cut off. */
const SHORN = 0.44;

/** What `tools/animals` gives every animal. */
export type AnimalClip = 'idle' | 'look' | 'graze' | 'walk' | 'run' | 'hurt' | 'fall';
/** A color for every part, in the order of `REGIONS` in tools/animals. */
export type Coat = readonly string[];

/** One kind of animal: a shape with bones, the parts that can be colored, and how it moves. */
export class Animal {
  readonly position: BufferAttribute;
  readonly normal: BufferAttribute;
  readonly joints: BufferAttribute;
  readonly weights: BufferAttribute;
  readonly index: BufferAttribute;
  /** How light each corner is, and which part it belongs to. */
  private readonly marks: BufferAttribute;
  /** The bones, without the shape. */
  readonly rig: Object3D;
  readonly boneNames: readonly string[];
  readonly inverses: readonly Matrix4[];
  private readonly clips: ReadonlyMap<string, AnimationClip>;

  constructor({ scene, animations }: GLTF) {
    let skin: SkinnedMesh | undefined;
    scene.traverse((node) => {
      if (node instanceof SkinnedMesh) skin = node as SkinnedMesh;
    });
    const { geometry, skeleton } = skin!;
    const { position, normal, skinIndex, skinWeight, color } = geometry.attributes;
    this.position = plain(position!, 3);
    this.normal = plain(normal!, 3);
    this.joints = plain(skinIndex!, 4);
    this.weights = plain(skinWeight!, 4);
    this.marks = plain(color!, 3);
    this.index = geometry.index!;
    this.boneNames = skeleton.bones.map((bone) => bone.name);
    this.inverses = skeleton.boneInverses;
    skin!.removeFromParent();
    this.rig = scene;
    this.clips = new Map(animations.map((clip) => [clip.name, clip]));
  }
  clip(id: AnimalClip): AnimationClip {
    return this.clips.get(id)!;
  }
  paintInto(out: Float32Array, first: number, coat: Coat): void {
    const colors = coat.map((color) => new Color(color || '#ffffff'));
    const { marks } = this;
    for (let i = 0; i < marks.count; i++) {
      const part = colors[Math.round((marks.getY(i) * 255) / 16)]!;
      const shade = marks.getX(i);
      out.set([part.r * shade, part.g * shade, part.b * shade], (first + i) * 3);
    }
  }
}

interface Member {
  root: Group;
  mixer: AnimationMixer;
  playing: AnimationAction | null;
  clip: AnimalClip | null;
}

/** Some animals of one kind as one mesh, so a whole herd is one draw call. Every one has its own bones. */
export class HerdMesh {
  /** Has to stay at the origin. The members move, and it holds what they are drawn with. */
  readonly object = new Group();
  readonly mesh: SkinnedMesh;
  private readonly kind: Animal;
  private readonly members: Member[];

  constructor(kind: Animal, coats: readonly Coat[]) {
    this.kind = kind;
    const { count } = kind.position;
    const bones: Bone[] = [];
    const inverses: Matrix4[] = [];
    const shape = {
      position: new Float32Array(count * 3 * coats.length),
      normal: new Float32Array(count * 3 * coats.length),
      color: new Float32Array(count * 3 * coats.length),
      skinIndex: new Uint16Array(count * 4 * coats.length),
      skinWeight: new Float32Array(count * 4 * coats.length),
    };
    const index: number[] = [];
    this.members = coats.map((coat, i) => {
      const first = i * count;
      shape.position.set(kind.position.array, first * 3);
      shape.normal.set(kind.normal.array, first * 3);
      shape.skinWeight.set(kind.weights.array, first * 4);
      kind.joints.array.forEach((joint, k) => (shape.skinIndex[first * 4 + k] = joint + bones.length));
      kind.paintInto(shape.color, first, coat);
      kind.index.array.forEach((corner) => index.push(corner + first));
      const rig = kind.rig.clone(true);
      const root = new Group().add(rig);
      this.object.add(root);
      for (const name of kind.boneNames) bones.push(rig.getObjectByName(name) as Bone);
      inverses.push(...kind.inverses);
      return { root, mixer: new AnimationMixer(rig), playing: null, clip: null };
    });
    const geometry = new BufferGeometry();
    for (const [name, values] of Object.entries(shape))
      geometry.setAttribute(name, new BufferAttribute(values, name.startsWith('skin') ? 4 : 3));
    geometry.setIndex(index);
    this.mesh = new SkinnedMesh(geometry, paint);
    this.mesh.bind(new Skeleton(bones, inverses), new Matrix4());
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // Whoever moves the members keeps this around them.
    this.mesh.boundingSphere = new Sphere();
    this.object.add(this.mesh);
  }
  /** How much wool a sheep has, from 0 to 1. Without any it is hidden under the skin. */
  wool(i: number, part: number): void {
    const { kind } = this;
    const size = lerp(SHORN, 1, part);
    kind.boneNames.forEach((name, k) => {
      if (name.startsWith('Wool'))
        this.mesh.skeleton.bones[i * kind.boneNames.length + k]!.scale.setScalar(size);
    });
  }
  /** What to move, turn and scale. */
  root(i: number): Group {
    return this.members[i]!.root;
  }
  /** Goes over into a clip. With `once` it starts from the beginning and stays at its end. */
  play(i: number, clip: AnimalClip, { once = false, fade = 0.3, speed = 1, from = 0 } = {}): void {
    const member = this.members[i]!;
    if (member.clip === clip && !once) return;
    const next = member.mixer.clipAction(this.kind.clip(clip));
    const before = member.playing;
    next.reset().setLoop(once ? LoopOnce : LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.setEffectiveTimeScale(speed).setEffectiveWeight(1).play();
    next.time = from * this.kind.clip(clip).duration;
    if (before && before !== next) next.crossFadeFrom(before, fade, false);
    member.playing = next;
    member.clip = clip;
  }
  isPlaying(i: number, clip: AnimalClip): boolean {
    const { playing, clip: now } = this.members[i]!;
    return now === clip && !!playing?.isRunning();
  }
  update(seconds: number): void {
    for (const { mixer, root } of this.members) if (root.visible) mixer.update(seconds);
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.skeleton.dispose();
  }
}
