import { BatchedMesh, Euler, Group, type Material, Matrix4, Quaternion, Vector3 } from 'three';
import type { Copies } from './flock';
import type { Part } from './geometry';

const matrix = new Matrix4();
const position = new Vector3();
const euler = new Euler();
const quaternion = new Quaternion();
const scale = new Vector3();

/** One material with every model that has it. */
interface Batch {
  mesh: BatchedMesh;
  used: number;
}

/**
 * Many different models with a few copies each, such as furniture. All models that share a material
 * are one draw call together, where a flock takes one for each model. Make one with `stage.assortment`.
 */
export class Assortment<Id extends string> {
  readonly object = new Group();
  private readonly batches = new Map<Material, Batch>();
  /** Where the parts of each model are. */
  private readonly models = new Map<Id, { batch: Batch; geometry: number }[]>();

  constructor(models: ReadonlyMap<Id, readonly Part[]>, { room = 32, cast = true } = {}) {
    const sizes = new Map<Material, { corners: number; indices: number }>();
    for (const [geometry, material] of [...models.values()].flat()) {
      const size = sizes.get(material) ?? { corners: 0, indices: 0 };
      size.corners += geometry.getAttribute('position').count;
      size.indices += geometry.index?.count ?? 0;
      sizes.set(material, size);
    }
    for (const [material, { corners, indices }] of sizes) {
      const mesh = new BatchedMesh(room, corners, indices, material);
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
          return { batch, geometry: batch.mesh.addGeometry(geometry) };
        }),
      );
  }

  /** Copies of one model, to use in the same way as a flock. */
  of(id: Id): Copies {
    const parts = this.models.get(id)!;
    const slots: number[][] = [];
    const free: number[] = [];
    const show = (slot: number, visible: boolean) =>
      parts.forEach(({ batch }, i) => batch.mesh.setVisibleAt(slots[slot]![i]!, visible));
    const set: Copies['set'] = (slot, x, y, z, turn = 0, size = 1, height = size) => {
      matrix.compose(
        position.set(x, y, z),
        quaternion.setFromEuler(euler.set(0, turn, 0)),
        scale.set(size, height, size),
      );
      parts.forEach(({ batch }, i) => batch.mesh.setMatrixAt(slots[slot]![i]!, matrix));
      show(slot, true);
    };
    return {
      set,
      add: (x, y, z, turn, size) => {
        let slot = free.pop();
        if (slot === undefined)
          slot = slots.push(parts.map(({ batch, geometry }) => instanceOf(batch, geometry))) - 1;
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
  dispose(): void {
    for (const { mesh } of this.batches.values()) mesh.dispose();
    this.object.clear();
  }
}

function instanceOf(batch: Batch, geometry: number): number {
  const { mesh } = batch;
  if (batch.used === mesh.maxInstanceCount) mesh.setInstanceCount(mesh.maxInstanceCount * 2);
  batch.used += 1;
  return mesh.addInstance(geometry);
}
