import { BufferAttribute, Color, MeshLambertMaterial } from 'three';
import type { Part } from './geometry';

/**
 * The one material of everything made in code, and of KayKit models that carry their colors in their corners
 * (`painted` in tools/assets/manifest.ts). Whatever shares it can be baked into one mesh. How soft or sharp an
 * edge looks is up to the shape.
 */
export const paint = new MeshLambertMaterial({ name: 'paint', vertexColors: true });

const at = new Color();
/** Other colors for a painted model. `change` gets the color of a corner, and changes it. */
export const dye = (parts: readonly Part[], change: (color: Color) => void): Part[] =>
  parts.map(([geometry, material]) => {
    const color = geometry.getAttribute('color');
    if (!color) return [geometry, material];
    const dyed = new Float32Array(color.count * 3);
    for (let i = 0; i < color.count; i++) {
      change(at.setRGB(color.getX(i), color.getY(i), color.getZ(i)));
      at.toArray(dyed, i * 3);
    }
    const copy = geometry.clone();
    copy.setAttribute('color', new BufferAttribute(dyed, 3));
    return [copy, material];
  });
