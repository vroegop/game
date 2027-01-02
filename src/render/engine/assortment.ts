import { BatchedMesh, type Color, Euler, Group, type Material, Matrix4, Quaternion, Vector3 } from 'three';
import type { Area } from '../../core/home/relief';
import type { Heights } from './heights';
import type { Copies } from './flock';
import { coarse, type Part } from './geometry';
import { shadeAlone } from './shade';
import { sight } from './sight';

const matrix = new Matrix4();
const position = new Vector3();
const euler = new Euler();
const quaternion = new Quaternion();
const scale = new Vector3();

/** Copies that can also stand in any way, such as a stone that tumbles. */
export interface FreeCopies extends Copies {
  /** Puts a copy `y` above the ground, and turns, moves and sizes it there by `how`. */
  pose(slot: number, x: number, y: number, z: number, how: Matrix4): void;
  /** Multiplies the colors of one copy. It keeps them until it is tinted again. */
  tint(slot: number, color: Color): void;
}

/** Leaves out every copy that does not show, and in the shadow pass every copy whose shadow does not. */
class Seen extends BatchedMesh {
  /** The simpler shape that throws the shadow, for the numbers of shapes that have one. */
  readonly shades = new Map<number, number>();
  /** The shape of every copy, by its number. */
  private readonly shapes: number[] = [];

  override addInstance(shape: number): number {
    const copy = super.addInstance(shape);
    this.shapes[copy] = shape;
    return copy;
  }
  reshape(copy: number, shape: number): void {
    this.shapes[copy] = shape;
    this.setGeometryIdAt(copy, shape);
  }

  override onBeforeRender(...[renderer, scene, camera, ...rest]: Parameters<BatchedMesh['onBeforeRender']>) {
    super.onBeforeRender(renderer, scene, sight.lens ?? camera, ...rest);
  }
  override onBeforeShadow(
    ...[renderer, object, camera, light, ...rest]: Parameters<BatchedMesh['onBeforeShadow']>
  ) {
    const { shapes, shades } = this;
    for (let i = 0; i < shapes.length; i++) {
      const shade = shades.get(shapes[i]!);
      if (shade !== undefined) this.setGeometryIdAt(i, shade);
    }
    super.onBeforeShadow(renderer, object, camera, sight.shadows ?? light, ...rest);
    for (let i = 0; i < shapes.length; i++) if (shades.has(shapes[i]!)) this.setGeometryIdAt(i, shapes[i]!);
  }
}

/** One material with every model that has it. */
interface Batch {
  mesh: Seen;
  used: number;
}

/** A part of a model in its batch, by the numbers of its shapes. */
interface PlacedPart {
  readonly batch: Batch;
  readonly near: number;
  readonly far: number;
}

/**
 * Many different models with a few copies each, such as furniture. All models that share a material
 * are one draw call together, where a flock takes one for each model. Make one with `stage.assortment`.
 */
export class Assortment<Id extends string> {
  readonly object = new Group();
  private readonly batches = new Map<Material, Batch>();
  /** Where the parts of each model are. */
  private readonly models = new Map<Id, PlacedPart[]>();
  /** Every copy of every part, to change its shape. */
  private readonly copies: { part: PlacedPart; instance: number }[] = [];
  private isFar = false;
  private readonly relief: Heights | null;
  /** The copies of every model that is in use. */
  private readonly used = new Map<Id, FreeCopies>();
  private readonly settlers: ((area: Area) => void)[] = [];

  /** `farCells` also makes a coarse shape of every model with that much detail left, see `lookFrom`. */
  constructor(
    models: ReadonlyMap<Id, readonly Part[]>,
    { room = 32, cast = true, farCells = 0 } = {},
    relief: Heights | null = null,
  ) {
    this.relief = relief;
    const shades = new Map<Part[0], Part[0] | null>();
    for (const [geometry] of [...models.values()].flat())
      if (cast) shades.set(geometry, shadeAlone(geometry));
    const farOf = (geometry: Part[0]) => (farCells ? coarse(geometry, farCells) : null);
    const sizes = new Map<Material, { corners: number; indices: number }>();
    for (const [geometry, material] of [...models.values()].flat()) {
      const size = sizes.get(material) ?? { corners: 0, indices: 0 };
      for (const shape of [geometry, farOf(geometry), shades.get(geometry)]) {
        size.corners += shape?.getAttribute('position').count ?? 0;
        size.indices += shape?.index?.count ?? 0;
      }
      sizes.set(material, size);
    }
    for (const [material, { corners, indices }] of sizes) {
      const mesh = new Seen(room, corners, indices, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.sortObjects = false;
      // Every copy is checked on its own.
      mesh.frustumCulled = false;
      this.batches.set(material, { mesh, used: 0 });
      this.object.add(mesh);
    }
    for (const [id, parts] of models)
      this.models.set(
        id,
        parts.map(([geometry, material]) => {
          const batch = this.batches.get(material)!;
          const near = batch.mesh.addGeometry(geometry);
          const far = farOf(geometry);
          const shade = shades.get(geometry);
          if (shade) batch.mesh.shades.set(near, batch.mesh.addGeometry(shade));
          return { batch, near, far: far ? batch.mesh.addGeometry(far) : near };
        }),
      );
  }

  /** Copies of one model, to use in the same way as a flock. */
  of(id: Id): FreeCopies {
    let copies = this.used.get(id);
    if (!copies) this.used.set(id, (copies = this.copiesOf(id)));
    return copies;
  }
  private copiesOf(id: Id): FreeCopies {
    const { relief } = this;
    /** Where every copy stands. */
    const spots: { x: number; z: number }[] = [];
    /** How high the middle of every copy is above that. */
    const lifts: number[] = [];
    const parts = this.models.get(id)!;
    const slots: number[][] = [];
    const free: number[] = [];
    const show = (slot: number, visible: boolean) =>
      parts.forEach(({ batch }, i) => batch.mesh.setVisibleAt(slots[slot]![i]!, visible));
    /** Puts a copy where `matrix` says. */
    const put = (slot: number, x: number, z: number) => {
      parts.forEach(({ batch }, i) => batch.mesh.setMatrixAt(slots[slot]![i]!, matrix));
      lifts[slot] = matrix.elements[13] - (relief?.height(x, z) ?? 0);
      show(slot, true);
      const spot = (spots[slot] ??= { x, z });
      spot.x = x;
      spot.z = z;
    };
    const set: Copies['set'] = (slot, x, y, z, turn = 0, size = 1, height = size) => {
      matrix.compose(
        position.set(x, y + (relief?.height(x, z) ?? 0), z),
        quaternion.setFromEuler(euler.set(0, turn, 0)),
        scale.set(size, height, size),
      );
      put(slot, x, z);
    };
    const pose: FreeCopies['pose'] = (slot, x, y, z, how) => {
      matrix.makeTranslation(x, y + (relief?.height(x, z) ?? 0), z).multiply(how);
      put(slot, x, z);
    };
    this.settlers.push(({ left, right, top, bottom }) =>
      spots.forEach(({ x, z }, slot) => {
        if (!relief || x < left || x > right || z < top || z > bottom) return;
        parts.forEach(({ batch }, i) => {
          batch.mesh.getMatrixAt(slots[slot]![i]!, matrix);
          matrix.elements[13] = lifts[slot]! + relief.height(x, z);
          batch.mesh.setMatrixAt(slots[slot]![i]!, matrix);
        });
      }),
    );
    return {
      set,
      pose,
      tint: (slot, color) => parts.forEach(({ batch }, i) => batch.mesh.setColorAt(slots[slot]![i]!, color)),
      add: (x, y, z, turn, size) => {
        let slot = free.pop();
        if (slot === undefined) slot = slots.push(parts.map((part) => this.instanceOf(part))) - 1;
        set(slot, x, y, z, turn, size);
        return slot;
      },
      hide: (slot) => show(slot, false),
      remove: (slot) => {
        show(slot, false);
        free.push(slot);
      },
    };
  }
  /** Puts what stands in a part of the world on the ground again, after that changed. */
  settle(area: Area): void {
    for (const settle of this.settlers) settle(area);
  }
  /** High up nobody sees the difference, and the whole of it is in view at once. */
  lookFrom(isFar: boolean): void {
    if (isFar === this.isFar) return;
    this.isFar = isFar;
    for (const { part, instance } of this.copies)
      part.batch.mesh.reshape(instance, isFar ? part.far : part.near);
  }
  private instanceOf(part: PlacedPart): number {
    const { mesh } = part.batch;
    if (part.batch.used === mesh.maxInstanceCount) mesh.setInstanceCount(mesh.maxInstanceCount * 2);
    part.batch.used += 1;
    const instance = mesh.addInstance(this.isFar ? part.far : part.near);
    this.copies.push({ part, instance });
    return instance;
  }
  dispose(): void {
    for (const { mesh } of this.batches.values()) mesh.dispose();
    this.object.clear();
  }
}
