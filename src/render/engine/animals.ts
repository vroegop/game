import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  type Bone,
  BufferAttribute,
  BufferGeometry,
  Box3,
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
/** Cells along the longest side of an animal, for the coarse shape of its shadow. */
const SHADOW_CELLS = 9;

/** What `tools/animals` gives every animal. */
export type AnimalClip = 'idle' | 'look' | 'graze' | 'walk' | 'run' | 'leap' | 'hurt' | 'fall';
/** A color for every part, in the order of `REGIONS` in tools/animals. */
export type Coat = readonly string[];

/** One kind of animal: a shape with bones, the parts that can be colored, and how it moves. */
export class Animal {
  readonly position: BufferAttribute;
  readonly normal: BufferAttribute;
  readonly joints: BufferAttribute;
  readonly weights: BufferAttribute;
  readonly index: BufferAttribute;
  /** Fewer triangles between the same corners, for shadows and for the view from above. */
  readonly coarse: readonly number[];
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
    this.coarse = coarseIndex(this.position, this.joints, this.index);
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

/** Corners that lie close together on the same bone become one of them. */
function coarseIndex(position: BufferAttribute, joints: BufferAttribute, index: BufferAttribute): number[] {
  const { min, max } = new Box3().setFromBufferAttribute(position);
  const cell = Math.max(max.x - min.x, max.y - min.y, max.z - min.z) / SHADOW_CELLS;
  const first = new Map<string, number>();
  const corners = Array.from({ length: position.count }, (_, i) => {
    const at = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v / cell));
    const key = [...at, joints.getX(i)].join();
    if (!first.has(key)) first.set(key, i);
    return first.get(key)!;
  });
  const out: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [corners[index.getX(i)]!, corners[index.getX(i + 1)]!, corners[index.getX(i + 2)]!];
    if (a !== b && b !== c && c !== a) out.push(a, b, c);
  }
  return out;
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
  /** Seen from high above, where the coarse shape is enough. */
  isFar = false;
  /** Where the coarse shape begins in the list of triangles. */
  private readonly fine: number;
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
    const coarse: number[] = [];
    this.members = coats.map((coat, i) => {
      const first = i * count;
      shape.position.set(kind.position.array, first * 3);
      shape.normal.set(kind.normal.array, first * 3);
      shape.skinWeight.set(kind.weights.array, first * 4);
      kind.joints.array.forEach((joint, k) => (shape.skinIndex[first * 4 + k] = joint + bones.length));
      kind.paintInto(shape.color, first, coat);
      kind.index.array.forEach((corner) => index.push(corner + first));
      kind.coarse.forEach((corner) => coarse.push(corner + first));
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
    geometry.setIndex([...index, ...coarse]);
    this.fine = index.length;
    this.mesh = new SkinnedMesh(geometry, paint);
    this.mesh.bind(new Skeleton(bones, inverses), new Matrix4());
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // Whoever moves the members keeps this around them.
    this.mesh.boundingSphere = new Sphere();
    this.object.add(this.mesh);
    const show = (isCoarse: boolean) =>
      geometry.setDrawRange(isCoarse ? this.fine : 0, isCoarse ? coarse.length : this.fine);
    // Nobody sees the difference in a shadow.
    this.mesh.onBeforeShadow = () => show(true);
    this.mesh.onAfterShadow = () => show(this.isFar);
    this.mesh.onBeforeRender = () => show(this.isFar);
    show(false);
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
  /** A young one has a large head. */
  head(i: number, size: number): void {
    const { kind } = this;
    this.mesh.skeleton.bones[i * kind.boneNames.length + kind.boneNames.indexOf('Head')]!.scale.setScalar(
      size,
    );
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
