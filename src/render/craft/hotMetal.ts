import { Box3, Color, Group, Mesh, MeshLambertMaterial, TorusGeometry, Vector3 } from 'three';
import { isArmourSlot, itemInfo, type ItemId } from '../../core/data';
import { bake, isSolidMesh, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { palette } from '../palette';
import { itemModel } from './gear';
import { block, shapes } from './block';

/** How long something is on the anvil, and how thick at most. */
const LONG = 1.15;
const TALL = 0.58;
const WIDE = 0.66;
/** What part of a tool is its handle, from below. The smith puts that on at the end. */
const HANDLE: Partial<Record<string, number>> = { sword: 0.2, axe: 0.55, pick: 0.62, hoe: 0.66 };

const ramp = palette.hotMetal.map((color) => new Color(color));
const skin = new Color(palette.coldMetal);

/** Metal that glows by its own heat. The shape of it stays visible, because its edges are brighter than its sides. */
export class HotMaterial extends MeshLambertMaterial {
  private readonly cut = { value: -100 };

  constructor() {
    super({ name: 'hot' });
    this.onBeforeCompile = (shader) => {
      shader.uniforms.cut = this.cut;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float high;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nhigh = position.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float high;\nuniform float cut;')
        .replace('#include <clipping_planes_fragment>', 'if (high < cut) discard;')
        // Cooler where it faces away, as thin edges lose their heat first.
        .replace(
          '#include <emissivemap_fragment>',
          'totalEmissiveRadiance *= 0.7 + 0.42 * dot(normalize(vNormal), normalize(vec3(-0.35, 0.8, 0.5)));',
        );
    };
    this.customProgramCacheKey = () => 'hot';
  }
  /** Leaves out what is below this height of the shape. */
  from(height: number): void {
    this.cut.value = height;
  }
  /** 0 is dark, and 1 is gold. */
  glow(heat: number): void {
    const at = heat * (ramp.length - 1);
    const i = Math.min(ramp.length - 2, Math.floor(at));
    this.emissive.lerpColors(ramp[i]!, ramp[i + 1]!, at - i);
    this.color.copy(skin).multiplyScalar(1 - heat * 0.8);
  }
}

/** Lies along x with its middle at 0 and its lowest side at 0, as large as fits on an anvil. */
function laidDown(parts: readonly Part[], from: number, isFlat: boolean, longest = LONG): Group {
  const box = new Box3();
  const point = new Vector3();
  for (const [geometry] of parts) {
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      if (point.y >= from) box.expandByPoint(point);
    }
  }
  const size = box.getSize(new Vector3());
  const middle = box.getCenter(new Vector3());
  const shape = new Group();
  for (const [geometry, material] of parts) shape.add(new Mesh(geometry, material));
  shape.position.copy(middle).negate();
  const turned = new Group().add(shape);
  // A blade lies on its side. What is worn stands, as on a smith's block.
  if (isFlat) {
    const isThinZ = size.z < size.x;
    turned.rotation.set(isThinZ ? -Math.PI / 2 : 0, 0, isThinZ ? 0 : -Math.PI / 2);
    if (isThinZ) turned.rotation.z = -Math.PI / 2;
  }
  const thick = isFlat ? Math.min(size.x, size.z) : size.y;
  const long = isFlat ? Math.max(size.y, size.x, size.z) : Math.max(size.x, size.z);
  const [, wide] = [size.x, size.y, size.z].sort((a, b) => b - a) as [number, number, number];
  const by = Math.min(longest / long, TALL / thick, WIDE / wide);
  const all = new Group().add(turned);
  all.scale.setScalar(by);
  turned.position.y = thick / 2;
  return new Group().add(all);
}

/** The thing itself, lying where its hot metal lay. */
export function cooled(models: Models, id: ItemId): Group {
  return laidDown(bake(itemModel(models, id)), -100, !isArmourSlot(itemInfo(id).slot));
}
/** Of these only the fittings are metal: a band for a bow or a staff, and studs with a buckle for leather. */
const isFitted = (id: ItemId): boolean => {
  const { slot, make } = itemInfo(id);
  return slot === 'bow' || slot === 'staff' || slot === 'rod' || make === 'leather' || make === 'cloth';
};
function fittings(): readonly Part[] {
  const g = new Group();
  const ring = new TorusGeometry(1, 0.3, 5, 16);
  block(g, ring, {
    color: palette.white,
    at: [-0.16, 0.07, 0],
    size: [0.18, 0.18, 0.2],
    turn: [Math.PI / 2, 0, 0],
  });
  block(g, shapes.box, { color: palette.white, at: [0.2, 0.05, 0], size: [0.32, 0.08, 0.14] });
  for (const x of [0.1, 0.3])
    block(g, shapes.ball, { color: palette.white, at: [x, 0.11, 0], size: [0.04, 0.035, 0.04] });
  return bake(g);
}

/** What lies on the anvil after so many blows: a bar, the rough shape, and the thing itself without a handle. */
export function hotStages(models: Models, id: ItemId, material: HotMaterial) {
  const { slot } = itemInfo(id);
  const fitted = isFitted(id);
  const parts = fitted ? fittings() : bake(itemModel(models, id));
  const isFlat = !fitted && !isArmourSlot(slot);
  let low = Infinity;
  let high = -Infinity;
  for (const [geometry] of parts) {
    geometry.computeBoundingBox();
    low = Math.min(low, geometry.boundingBox!.min.y);
    high = Math.max(high, geometry.boundingBox!.max.y);
  }
  const handle = HANDLE[slot];
  const from = handle ? low + (high - low) * handle : -100;
  const all = fitted ? 0.62 : LONG;
  const done = laidDown(
    parts.map(([geometry]) => [geometry, material] as const),
    from,
    isFlat,
    all,
  );
  const bar = new Group();
  block(bar, shapes.box, { color: palette.white, at: [0, 0.1, 0], size: [0.62, 0.2, 0.26], worn: 0.05 });
  bar.traverse((node) => {
    if (isSolidMesh(node)) node.material = material;
  });
  return { bar, done, from };
}
