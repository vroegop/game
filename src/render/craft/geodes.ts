import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Vector3,
} from 'three';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, faceted, shapes } from './block';

const { geodes } = palette;
export type GeodeId = 'dawn' | 'sea' | 'dusk' | 'ember';
export const GEODE_IDS: readonly GeodeId[] = ['dawn', 'sea', 'dusk', 'ember'];

/** A plain round stone with knobs. Half of one is cut off flat at the top. */
function crust(isHalf: boolean, detail = 2): BufferGeometry {
  const ball = new IcosahedronGeometry(1, detail);
  const at = ball.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    const k = 1 + Math.sin(v.x * 5 + 1) * Math.sin(v.y * 4.4) * Math.sin(v.z * 5.3 + 2) * 0.13;
    v.multiplyScalar(k);
    at.setXYZ(i, v.x, isHalf ? Math.min(0, v.y) : v.y, v.z);
  }
  const shape = faceted(ball);
  const colors = new Float32Array(shape.getAttribute('position').count * 3);
  const tints = geodes.crust.map((c) => new Color(c));
  for (let i = 0; i < colors.length / 3; i++) tints[(Math.floor(i / 3) * 7) % 3]!.toArray(colors, i * 3);
  shape.setAttribute('color', new BufferAttribute(colors, 3));
  return shape;
}
const [whole, half] = [crust(false, 1), crust(true)];
/** A crystal with six sides and a point, one pace long. */
const crystal = (() => {
  const shape = new CylinderGeometry(0.62, 1, 1, 6, 2);
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i);
    if (y > 0.4) at.setXYZ(i, 0.1, 0.5, 0);
    else if (Math.abs(y) < 0.1) at.setXYZ(i, at.getX(i) * 1.15, 0.2, at.getZ(i) * 1.15);
  }
  return faceted(shape.translate(0, 0.5, 0));
})();

/** It gives itself away by a seam that glitters. */
export function geode(id: GeodeId = 'dusk'): readonly Part[] {
  const g = new Group();
  for (let i = 0; i < 9; i++) {
    const a = -0.55 + i * 0.3;
    block(g, shapes.lump, {
      color: geodes[id][i % 3]!,
      at: [Math.sin(a) * 0.415, 0.47 + Math.sin(i * 1.3) * 0.05, Math.cos(a) * 0.395],
      size: [0.085, 0.07 + (i % 2) * 0.025, 0.085],
      turn: [i, i, 0],
      fade: 0.2,
    });
  }
  block(g, whole, { color: geodes.crust[0], at: [0, 0.4, 0], size: [0.5, 0.42, 0.47], turn: [0, 0.4, 0.1] });
  return bake(g);
}

function opened(id: GeodeId): Group {
  const g = new Group();
  const tints = geodes[id];
  const size = [0.56, 0.5, 0.52] as const;
  block(g, half, { color: geodes.crust[0], at: [0, 0, 0], size });
  // Bands from the crust to the middle, each a little deeper.
  const bands = [
    [0.96, geodes.band[0]],
    [0.86, geodes.band[1]],
    [0.79, geodes.band[0]],
    [0.72, tints[0]],
  ] as const;
  bands.forEach(([r, color], i) =>
    block(g, disc, {
      color,
      at: [0, 0.006 + i * 0.006, 0],
      size: [size[0] * r, 0.012, size[2] * r],
      turn: [0, 0.3, 0],
      fade: 0,
    }),
  );
  for (let i = 0; i < 20; i++) {
    const k = Math.sqrt((i + 0.4) / 20);
    const a = i * 2.4;
    const r = k * 0.33;
    // Long ones at the edge lean in, and short ones fill the middle.
    const long = 0.13 + k * 0.13 + (i % 3) * 0.035;
    block(g, crystal, {
      color: tints[i % 5 === 0 ? 2 : i % 2 ? 1 : 0],
      at: [Math.sin(a) * r * 1.04, 0, Math.cos(a) * r * 0.97],
      size: [0.062 + k * 0.014, long, 0.062 + k * 0.014],
      turn: [-Math.cos(a) * k * 0.62, i, Math.sin(a) * k * 0.62],
      fade: 0.28,
    });
  }
  return g;
}
const disc = new CylinderGeometry(1, 1, 1, 18);

/** Two halves that fell apart. One lies back and shows what is in it, the other leans on it. */
export function openGeode(id: GeodeId): readonly Part[] {
  const g = new Group();
  const [front, back] = [opened(id), opened(id)];
  front.position.set(0.34, 0.42, 0.28);
  front.rotation.set(0.62, 0, -0.12);
  back.position.set(-0.52, 0.52, -0.26);
  back.rotation.set(1.05, 0.3, 0.1);
  back.scale.setScalar(0.96);
  g.add(back, front);
  block(g, shapes.lump, { color: geodes.crust[1], at: [0.95, 0.06, 0.5], size: [0.12, 0.09, 0.1] });
  block(g, shapes.lump, { color: geodes[id][1], at: [-0.25, 0.05, 0.72], size: [0.08, 0.08, 0.07] });
  return bake(g);
}
