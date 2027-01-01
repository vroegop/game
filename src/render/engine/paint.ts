import { BufferAttribute, type BufferGeometry, Color, MeshLambertMaterial } from 'three';
import { detailed } from './detail';
import type { Part } from './geometry';

/**
 * The one material of everything made in code, and of KayKit models that carry their colors in their corners
 * (`painted` in tools/assets/manifest.ts). Whatever shares it can be baked into one mesh. How soft or sharp an
 * edge looks is up to the shape.
 */
export const paint = detailed(new MeshLambertMaterial({ name: 'paint', vertexColors: true }));

/** The same for stones in a mesh of their own, which show their grain from close by as everything in a flock does. */
export const stonework = detailed(new MeshLambertMaterial({ name: 'stonework', vertexColors: true }));
stonework.defines = { GRAIN: '' };

const at = new Color();
const to = new Color();
const bright = (c: Color) => 0.3 * c.r + 0.6 * c.g + 0.1 * c.b;
/**
 * A painted model in other colors. `pick` gets the color of a corner, and says which one it becomes, or null to
 * leave it. The light and dark places of the old color stay.
 */
export function dye(parts: readonly Part[], pick: (color: Color) => string | null): Part[] {
  const read = (geometry: BufferGeometry, i: number) => {
    const color = geometry.getAttribute('color');
    return at.setRGB(color.getX(i), color.getY(i), color.getZ(i));
  };
  // What becomes one color is measured by the brightest corner of it.
  const brightest = new Map<string, number>();
  for (const [geometry] of parts)
    for (let i = 0; i < geometry.getAttribute('color').count; i++) {
      const picked = pick(read(geometry, i));
      if (picked) brightest.set(picked, Math.max(brightest.get(picked) ?? 0, bright(at)));
    }
  return parts.map(([geometry, material]) => {
    const { count } = geometry.getAttribute('color');
    const dyed = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const picked = pick(read(geometry, i));
      if (picked) at.copy(to.set(picked).multiplyScalar(bright(at) / brightest.get(picked)!));
      at.toArray(dyed, i * 3);
    }
    const copy = geometry.clone();
    copy.setAttribute('color', new BufferAttribute(dyed, 3));
    return [copy, material];
  });
}
