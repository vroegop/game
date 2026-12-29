import {
  DynamicDrawUsage,
  Euler,
  type Frustum,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three';
import type { Part } from './geometry';

const matrix = new Matrix4();
const position = new Vector3();
const euler = new Euler();
const quaternion = new Quaternion();
const scale = new Vector3();
const HIDDEN = new Matrix4().makeScale(0, 0, 0);
const SIZE = 16;
/** Something this far outside the picture may still throw its shadow into it. */
const SHADOW_REACH = 5;

export interface FlockOptions {
  /** Copies there is room for at first. It grows by itself. */
  room?: number;
  /** 'always' also for see-through materials. */
  cast?: boolean | 'always';
  receive?: boolean;
}

/**
 * Many copies of one model in one draw call per material. Copies can move, squash, hide and go.
 * Only copies in view are sent to the graphics chip, so the size of a world costs nothing.
 * Make one with `stage.flock`, which takes care of all that.
 */
export class Flock {
  readonly object = new Group();
  private readonly meshes: InstancedMesh[];
  private room: number;
  private count = 0;
  /** Where every copy is, in view or not. */
  private all: Float32Array;
  /** The copies in view. All parts of the model share it. */
  private drawn: InstancedBufferAttribute;
  private shown: Int32Array;
  private changed = true;
  private readonly free: number[] = [];
  /** From the foot of the model to its furthest point. */
  private readonly radius: number;
  private readonly margin: number;

  constructor(parts: readonly Part[], { room = 16, cast = true, receive = true }: FlockOptions = {}) {
    this.room = room;
    this.all = new Float32Array(room * SIZE);
    this.shown = new Int32Array(room);
    this.drawn = this.buffer();
    this.margin = cast ? SHADOW_REACH : 1;
    let radius = 0;
    this.meshes = parts.map(([geometry, material]) => {
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const sphere = geometry.boundingSphere!;
      radius = Math.max(radius, sphere.center.length() + sphere.radius);
      const mesh = new InstancedMesh(geometry, material, 0);
      mesh.instanceMatrix = this.drawn;
      mesh.castShadow = cast === 'always' || (cast && !material.transparent);
      mesh.receiveShadow = receive;
      mesh.frustumCulled = false;
      this.object.add(mesh);
      return mesh;
    });
    this.radius = radius;
  }

  add(x: number, y: number, z: number, turn = 0, size = 1): number {
    const slot = this.free.pop() ?? this.count++;
    if (this.count > this.room) this.grow();
    this.set(slot, x, y, z, turn, size);
    return slot;
  }
  set(slot: number, x: number, y: number, z: number, turn = 0, size = 1, height = size): void {
    matrix.compose(
      position.set(x, y, z),
      quaternion.setFromEuler(euler.set(0, turn, 0)),
      scale.set(size, height, size),
    );
    this.setMatrix(slot, matrix);
  }
  /** For copies that lean over. */
  setMatrix(slot: number, value: Matrix4): void {
    value.toArray(this.all, slot * SIZE);
    this.changed = true;
  }
  hide(slot: number): void {
    this.setMatrix(slot, HIDDEN);
  }
  remove(slot: number): void {
    this.hide(slot);
    this.free.push(slot);
  }

  /** Picks the copies in view. The stage calls this every frame, when the camera is in place. */
  cull(view: Frustum): void {
    const { all, shown } = this;
    let n = 0;
    for (let slot = 0; slot < this.count; slot++) {
      if (!this.inView(view, slot * SIZE)) continue;
      if (shown[n] !== slot) {
        shown[n] = slot;
        this.changed = true;
      }
      n += 1;
    }
    for (const mesh of this.meshes) {
      if (mesh.count !== n) this.changed = true;
      mesh.count = n;
    }
    if (!this.changed) return;
    this.changed = false;
    const target = this.drawn.array;
    for (let i = 0; i < n; i++) {
      const from = shown[i]! * SIZE;
      for (let j = 0; j < SIZE; j++) target[i * SIZE + j] = all[from + j]!;
    }
    this.drawn.needsUpdate = true;
  }
  dispose(): void {
    for (const mesh of this.meshes) mesh.dispose();
    this.object.clear();
  }

  private inView({ planes }: Frustum, at: number): boolean {
    const { all } = this;
    const height = Math.hypot(all[at + 4]!, all[at + 5]!, all[at + 6]!);
    const width = Math.hypot(all[at]!, all[at + 1]!, all[at + 2]!);
    const size = Math.max(width, height);
    if (size === 0) return false;
    const reach = this.radius * size + this.margin;
    const x = all[at + 12]!;
    const y = all[at + 13]!;
    const z = all[at + 14]!;
    for (const { normal, constant } of planes)
      if (normal.x * x + normal.y * y + normal.z * z + constant < -reach) return false;
    return true;
  }
  private buffer(): InstancedBufferAttribute {
    const attribute = new InstancedBufferAttribute(new Float32Array(this.room * SIZE), SIZE);
    return attribute.setUsage(DynamicDrawUsage);
  }
  private grow(): void {
    this.room *= 2;
    const { all, shown } = this;
    this.all = new Float32Array(this.room * SIZE);
    this.all.set(all);
    this.shown = new Int32Array(this.room);
    this.shown.set(shown);
    // The graphics chip frees the old buffer when its owner says so.
    for (const mesh of this.meshes) mesh.dispose();
    this.drawn = this.buffer();
    for (const mesh of this.meshes) mesh.instanceMatrix = this.drawn;
    this.changed = true;
  }
}
