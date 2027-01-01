import {
  type BufferGeometry,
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
import type { Area, Relief } from '../../core/home/relief';
import { coarse, type Part } from './geometry';
import { shadedCopy } from './shade';
import { sight } from './sight';

const matrix = new Matrix4();
const position = new Vector3();
const euler = new Euler();
const quaternion = new Quaternion();
const scale = new Vector3();
const HIDDEN = new Matrix4().makeScale(0, 0, 0);
const SIZE = 16;
/** Something this far outside the picture may still throw its shadow into it. */
const SHADOW_REACH = 5;

/** The world in squares, so that a view only looks at what is close to it. */
export const SQUARE = 12;
export const squareKey = (i: number, j: number) => (i + 512) * 1024 + j + 512;
const squareAt = (x: number, z: number) => squareKey(Math.floor(x / SQUARE), Math.floor(z / SQUARE));
const NOWHERE = -1;
const NONE: readonly number[] = [];
/** From this far out, small things are gone and others have their coarse shape. */
const FAR = 0.6;
/** Things that reach no further than this are low on the ground. */
const SHORT = 1.7;
const GOLDEN = 0.618034;
/** The share of small things on a phone that is too slow for all of them. */
const THIN = 0.5;

export interface FlockOptions {
  /** Copies there is room for at first. It grows by itself. */
  room?: number;
  /** 'always' also for see-through materials. */
  cast?: boolean | 'always';
  receive?: boolean;
  /** Too small to see from high up, so it thins out when the camera rises. */
  small?: boolean;
  /** Has so many copies that they get a coarse shape when the camera is high up. */
  many?: boolean;
}

/** Copies of one model that stand, move, hide and go. `y` is how high above the ground. */
export interface Copies {
  add(x: number, y: number, z: number, turn?: number, size?: number): number;
  set(slot: number, x: number, y: number, z: number, turn?: number, size?: number, height?: number): void;
  hide(slot: number): void;
  remove(slot: number): void;
}

/**
 * Many copies of one model in one draw call per material. Copies can move, squash, hide and go.
 * Only copies in view are sent to the graphics chip, so the size of a world costs nothing.
 * Make one with `stage.flock`, which takes care of all that.
 */
export class Flock implements Copies {
  readonly object = new Group();
  /** Copies by the square of the world they stand in. */
  private readonly squares = new Map<number, number[]>();
  private squareOf: Int32Array;
  private readonly meshes: InstancedMesh[];
  private room: number;
  private count = 0;
  /** Where every copy is, in view or not. */
  private all: Float32Array;
  /** The copies in view. All parts of the model share it. */
  private drawn: InstancedBufferAttribute;
  private shown: Int32Array;
  /** How high every copy stands above the ground. */
  private above: Float32Array;
  /** Copies that know how high the ground is under them. The rest find out when they come into view. */
  private settled: Uint8Array;
  private readonly relief: Relief | null;
  private changed = true;
  private readonly free: number[] = [];
  /** From the foot of the model to its furthest point. */
  private readonly radius: number;
  private readonly margin: number;
  private readonly small: boolean;
  /** The meshes that throw a shadow, and the size of the largest copy. */
  private readonly casting: readonly InstancedMesh[];
  private largest = 0;
  /** The shape from close by and from far away, for each mesh. */
  private readonly shapes: readonly (readonly [near: BufferGeometry, far: BufferGeometry])[];

  constructor(
    parts: readonly Part[],
    { room = 16, cast = true, receive = true, small = false, many = false }: FlockOptions = {},
    relief: Relief | null = null,
  ) {
    this.relief = relief;
    this.small = small;
    this.shapes = parts.map(([source]) => {
      const geometry = cast ? shadedCopy(source) : source;
      return [geometry, many ? coarse(source) : geometry];
    });
    this.room = room;
    this.all = new Float32Array(room * SIZE);
    this.shown = new Int32Array(room);
    this.above = new Float32Array(room);
    this.settled = new Uint8Array(room);
    this.squareOf = new Int32Array(room).fill(NOWHERE);
    this.drawn = this.buffer();
    this.margin = cast ? SHADOW_REACH : 1;
    let radius = 0;
    this.meshes = parts.map(([, material], i) => {
      const geometry = this.shapes[i]![0];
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
    this.casting = this.meshes.filter((mesh) => mesh.castShadow);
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
  /** For copies that lean over. As everywhere, the height is above the ground. */
  setMatrix(slot: number, value: Matrix4): void {
    const { elements } = value;
    value.toArray(this.all, slot * SIZE);
    this.above[slot] = elements[13];
    this.settled[slot] = 0;
    this.changed = true;
    this.largest = Math.max(this.largest, this.radius * Math.hypot(elements[4], elements[5], elements[6]));
    this.moveTo(slot, elements[15] && elements[5] ? squareAt(elements[12], elements[14]) : NOWHERE);
  }
  /** Puts what stands in a part of the world on the ground again, after that changed. */
  settle({ left, right, top, bottom }: Area): void {
    for (let slot = 0; slot < this.count; slot++) {
      if (this.squareOf[slot] === NOWHERE) continue;
      const [x, z] = [this.all[slot * SIZE + 12]!, this.all[slot * SIZE + 14]!];
      if (x < left || x > right || z < top || z > bottom) continue;
      this.settled[slot] = 0;
    }
  }
  private lift(slot: number): void {
    const { all, relief } = this;
    const at = slot * SIZE;
    this.settled[slot] = 1;
    this.changed = true;
    if (relief) all[at + 13] = this.above[slot]! + relief.height(all[at + 12]!, all[at + 14]!);
  }
  hide(slot: number): void {
    this.setMatrix(slot, HIDDEN);
    this.moveTo(slot, NOWHERE);
  }
  private moveTo(slot: number, square: number): void {
    const before = this.squareOf[slot]!;
    if (before === square) return;
    const old = this.squares.get(before);
    if (old) old.splice(old.indexOf(slot), 1);
    this.squareOf[slot] = square;
    if (square === NOWHERE) return;
    const there = this.squares.get(square);
    if (there) there.push(slot);
    else this.squares.set(square, [slot]);
  }
  remove(slot: number): void {
    this.hide(slot);
    this.free.push(slot);
  }

  /**
   * Picks the copies in view. The stage calls this every frame, when the camera is in place, with
   * the squares of the world that can be seen. `out` is how far it is zoomed out, 0 to 1.
   */
  cull(view: Frustum, squares: readonly number[], out: number): void {
    const far = out > FAR;
    this.meshes.forEach((mesh, i) => (mesh.geometry = this.shapes[i]![far ? 1 : 0]));
    // From high up nobody misses the shadow of a barrel, and it takes a draw call.
    for (const mesh of this.casting) mesh.castShadow = !(far || sight.light) || this.largest > SHORT;
    const share = this.small ? (1 - out / FAR) * (sight.light ? THIN : 1) : 1;
    const { all, shown } = this;
    let n = 0;
    for (const square of share > 0 ? squares : NONE) {
      const there = this.squares.get(square);
      if (!there) continue;
      for (const slot of there) {
        // Spread evenly, so grass gets thinner everywhere at once.
        if (share < 1 && (slot * GOLDEN) % 1 > share) continue;
        if (!this.settled[slot]) this.lift(slot);
        if (!this.inView(view, slot * SIZE)) continue;
        if (shown[n] !== slot) {
          shown[n] = slot;
          this.changed = true;
        }
        n += 1;
      }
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
    const { all, shown, above, settled } = this;
    this.settled = new Uint8Array(this.room);
    this.settled.set(settled);
    this.above = new Float32Array(this.room);
    this.above.set(above);
    this.all = new Float32Array(this.room * SIZE);
    this.all.set(all);
    this.shown = new Int32Array(this.room);
    this.shown.set(shown);
    const squareOf = new Int32Array(this.room).fill(NOWHERE);
    squareOf.set(this.squareOf);
    this.squareOf = squareOf;
    // The graphics chip frees the old buffer when its owner says so.
    for (const mesh of this.meshes) mesh.dispose();
    this.drawn = this.buffer();
    for (const mesh of this.meshes) mesh.instanceMatrix = this.drawn;
    this.changed = true;
  }
}
