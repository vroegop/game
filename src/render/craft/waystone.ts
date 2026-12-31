import { CylinderGeometry, Group } from 'three';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes } from './block';

/** Five-sided and narrow at the top, as if someone broke it out of a cliff. */
const slab = new CylinderGeometry(0.62, 1, 1, 5);
/** How high its sign is, for the light around it. */
export const SIGN_HEIGHT = 2;

/** An old standing stone with a sign on the sides that the camera sees. The sign shines once it is awake. */
export function waystone(awake: boolean): readonly Part[] {
  const g = new Group();
  const { rock, moss, asleep, awake: light } = palette.waystone;
  block(g, slab, { color: rock[0]!, at: [0, 1.65, 0], size: [0.72, 3.3, 0.5], turn: [0.03, 0.8, -0.04] });
  block(g, slab, { color: moss, at: [0.02, 3.28, 0], size: [0.5, 0.12, 0.36], turn: [0.03, 0.8, -0.04] });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.2;
    const size = 0.26 + (i % 3) * 0.07;
    block(g, shapes.ball, {
      color: i % 3 === 1 ? moss : rock[i % 3]!,
      at: [Math.cos(a) * 0.85, 0.08, Math.sin(a) * 0.85],
      size: [size, size * 0.8, size],
      turn: [i, i * 2, 0],
    });
  }
  // A small sun over a road, on the side of the camera.
  const sign = new Group();
  const color = awake ? light : asleep;
  const line = (x: number, y: number, long: number, turn = 0) =>
    block(sign, shapes.box, { color, at: [x, y, 0], size: [0.09, long, 0.08], turn: [0, 0, turn] });
  for (const k of [-1, 1]) {
    line(k * 0.13, 0.36, 0.28, k * 0.78);
    line(k * 0.13, 0.17, 0.28, k * -0.78);
  }
  line(0, -0.26, 0.5);
  line(-0.13, -0.42, 0.26, -0.9);
  line(0.13, -0.42, 0.26, 0.9);
  sign.position.set(0.3, SIGN_HEIGHT, 0.3);
  sign.rotation.set(-0.06, Math.PI / 4, 0, 'YXZ');
  g.add(sign);
  return bake(g);
}
