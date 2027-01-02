import { Group, TorusGeometry } from 'three';
import type { CurioId } from '../../core/data';
import { palette } from '../palette';
import { block, shapes, smooth, type Triple } from './block';

const { curios } = palette;
const [brass, brassDeep, brassLight] = curios.brass;
const [silver, silverDeep, silverLight] = curios.silver;
const hoop = smooth(new TorusGeometry(1, 0.14, 6, 22));
const UP: Triple = [Math.PI / 2, 0, 0];

/** Each stands or leans so that one can tell what it is from the front. */
const MAKE: Record<CurioId, (g: Group) => void> = {
  compass: (g) => {
    // The lid is open behind it.
    block(g, shapes.cylinder, { color: brass, ends: brassDeep, at: [0, 0.12, 0.12], size: [0.5, 0.2, 0.5] });
    block(g, hoop, { color: brassLight, at: [0, 0.22, 0.12], size: [0.45, 0.45, 0.4], turn: UP });
    block(g, shapes.cylinder, {
      color: curios.face,
      at: [0, 0.215, 0.12],
      size: [0.41, 0.03, 0.41],
      fade: 0,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      block(g, shapes.box, {
        color: brassDeep,
        at: [Math.sin(a) * 0.34, 0.24, 0.12 + Math.cos(a) * 0.34],
        size: [0.03, 0.02, i % 2 ? 0.05 : 0.1],
        turn: [0, a, 0],
        worn: 0,
      });
    }
    for (const [side, color] of [
      [1, curios.needle[0]],
      [-1, curios.needle[1]],
    ] as const)
      block(g, shapes.cone, {
        color,
        at: [Math.sin(0.7) * 0.14 * side, 0.27, 0.12 - Math.cos(0.7) * 0.14 * side],
        size: [0.07, 0.3, 0.03],
        turn: [(-Math.PI / 2) * side, 0, -0.7],
        fade: 0,
      });
    block(g, shapes.ball, { color: brassLight, at: [0, 0.29, 0.12], size: [0.045, 0.04, 0.045] });
    block(g, shapes.cylinder, {
      color: brass,
      ends: brassLight,
      at: [0, 0.62, -0.44],
      size: [0.5, 0.09, 0.5],
      turn: [Math.PI / 2 - 0.25, 0, 0],
    });
    block(g, hoop, { color: brassDeep, at: [0, 1.15, -0.58], size: [0.11, 0.11, 0.2], turn: [-0.25, 0, 0] });
  },
  woodenhorse: (g) => {
    const [main, deep, light] = curios.horse;
    block(g, shapes.ball, { color: main, at: [0, 0.68, 0], size: [0.46, 0.27, 0.24] });
    for (const x of [-0.27, 0.27])
      for (const z of [-0.13, 0.13])
        block(g, shapes.cylinder, {
          color: deep,
          at: [x, 0.32, z],
          size: [0.075, 0.5, 0.075],
          turn: [0, 0, x * 0.4],
        });
    block(g, shapes.cylinder, {
      color: main,
      at: [0.42, 0.95, 0],
      size: [0.14, 0.52, 0.13],
      turn: [0, 0, -0.55],
    });
    block(g, shapes.ball, {
      color: main,
      at: [0.68, 1.16, 0],
      size: [0.25, 0.14, 0.14],
      turn: [0, 0, -0.45],
    });
    block(g, shapes.ball, { color: light, at: [0.84, 1.08, 0], size: [0.1, 0.1, 0.115] });
    // One ear is shorter than the other.
    for (const [z, tall] of [
      [0.08, 0.2],
      [-0.08, 0.1],
    ] as const)
      block(g, shapes.cone, { color: deep, at: [0.56, 1.27 + tall / 3, z], size: [0.055, tall, 0.05] });
    for (let i = 0; i < 5; i++)
      block(g, shapes.ball, {
        color: curios.mane,
        at: [0.5 - i * 0.075, 1.27 - i * 0.1, 0],
        size: [0.09, 0.1, 0.06],
      });
    block(g, shapes.ball, {
      color: curios.mane,
      at: [-0.5, 0.66, 0],
      size: [0.09, 0.26, 0.08],
      turn: [0, 0, -0.5],
    });
    block(g, shapes.box, { color: curios.saddle, at: [0, 0.85, 0], size: [0.3, 0.16, 0.44], worn: 0.06 });
    block(g, shapes.ball, { color: curios.mane, at: [0.72, 1.2, 0.125], size: [0.03, 0.035, 0.02] });
    // On four wheels, as a toy has.
    block(g, shapes.box, { color: deep, at: [0, 0.14, 0], size: [0.9, 0.08, 0.36] });
    for (const x of [-0.32, 0.32])
      for (const z of [-0.22, 0.22])
        block(g, shapes.cylinder, {
          color: curios.saddle,
          ends: light,
          at: [x, 0.13, z],
          size: [0.14, 0.07, 0.14],
          turn: UP,
        });
  },
  silverlocket: (g) => {
    // A heart of two halves, open like a book.
    for (const side of [-1, 1]) {
      const leaf = new Group();
      for (const s of [-1, 1])
        block(leaf, shapes.ball, { color: silver, at: [s * 0.15, 0.68, 0], size: [0.2, 0.2, 0.07] });
      block(leaf, shapes.ball, { color: silver, at: [0, 0.5, 0], size: [0.27, 0.27, 0.07] });
      block(leaf, shapes.cone, {
        color: silver,
        at: [0, 0.3, 0],
        size: [0.24, 0.4, 0.07],
        turn: [Math.PI, 0, 0],
      });
      block(leaf, shapes.ball, {
        color: curios.face,
        at: [0, 0.56, 0.055],
        size: [0.19, 0.2, 0.03],
        fade: 0,
      });
      block(leaf, shapes.ball, {
        color: curios.horse[0],
        at: [0, 0.6, 0.085],
        size: [0.075, 0.085, 0.02],
        fade: 0,
      });
      block(leaf, shapes.ball, {
        color: side < 0 ? curios.saddle : curios.ribbon,
        at: [0, 0.47, 0.082],
        size: [0.11, 0.08, 0.02],
        fade: 0,
      });
      leaf.position.set(side * 0.33, 0, 0.1);
      leaf.rotation.y = -side * 0.4;
      g.add(leaf);
    }
    for (const y of [0.45, 0.68])
      block(g, shapes.cylinder, { color: silverDeep, at: [0, y, 0], size: [0.045, 0.12, 0.045] });
    for (let i = 0; i < 11; i++) {
      const a = -0.95 + i * 0.19;
      block(g, shapes.ball, {
        color: i % 2 ? silverLight : silverDeep,
        at: [Math.sin(a) * 0.5, 0.62 + Math.cos(a) * 0.55, -0.08],
        size: [0.05, 0.05, 0.05],
      });
    }
  },
  spyglass: (g) => {
    const tube = new Group();
    const part = (color: string, x: number, r: number, long: number, ends?: string) =>
      block(tube, shapes.cylinder, {
        color,
        ends,
        at: [x, 0, 0],
        size: [r, long, r],
        turn: [0, 0, Math.PI / 2],
      });
    part(curios.leather, -0.36, 0.2, 0.62);
    part(brassLight, -0.69, 0.235, 0.09, palette.glassBlue);
    part(brass, -0.03, 0.215, 0.07);
    part(brass, 0.18, 0.155, 0.36);
    part(brassLight, 0.37, 0.175, 0.06);
    part(brassDeep, 0.54, 0.12, 0.3);
    part(brassLight, 0.71, 0.15, 0.07, curios.needle[1]);
    tube.position.set(0, 0.5, 0);
    tube.rotation.set(0, 0.55, 0.42, 'YXZ');
    g.add(tube);
    // A small stand of sticks.
    for (const s of [-1, 1])
      block(g, shapes.cylinder, {
        color: curios.horse[1],
        at: [0, 0.2, s * 0.14],
        size: [0.04, 0.48, 0.04],
        turn: [-s * 0.5, 0, 0],
      });
  },
  tinwhistle: (g) => {
    const pipe = new Group();
    block(pipe, shapes.cylinder, { color: silver, at: [0, 0.75, 0], size: [0.11, 1.3, 0.11] });
    block(pipe, shapes.cylinder, { color: curios.saddle, at: [0, 1.38, 0], size: [0.135, 0.3, 0.135] });
    block(pipe, shapes.box, { color: curios.mane, at: [0, 1.2, 0.115], size: [0.1, 0.05, 0.04], worn: 0 });
    for (let i = 0; i < 6; i++)
      block(pipe, shapes.ball, {
        color: curios.mane,
        at: [0, 0.32 + i * 0.13, 0.1],
        size: [0.035, 0.035, 0.03],
      });
    for (const y of [0.16, 1.05])
      block(pipe, shapes.cylinder, { color: silverDeep, at: [0, y, 0], size: [0.125, 0.05, 0.125] });
    pipe.position.set(0.42, 0.05, 0);
    pipe.rotation.z = 0.6;
    g.add(pipe);
    block(g, hoop, {
      color: curios.ribbon,
      at: [0.2, 0.47, 0],
      size: [0.15, 0.15, 0.3],
      turn: [1.2, 0.6, 0],
    });
    for (const s of [0, 1])
      block(g, shapes.box, {
        color: curios.ribbon,
        at: [0.28 + s * 0.14, 0.28, 0.12],
        size: [0.07, 0.36, 0.03],
        turn: [0, 0, 0.15 + s * 0.35],
      });
  },
  brasskey: (g) => {
    const key = new Group();
    for (const [x, y] of [
      [0, 1.28],
      [-0.2, 1.02],
      [0.2, 1.02],
    ] as const)
      block(key, hoop, { color: brass, at: [x, y, 0], size: [0.18, 0.18, 0.45] });
    block(key, shapes.cylinder, { color: brassDeep, at: [0, 0.84, 0], size: [0.12, 0.1, 0.12] });
    block(key, shapes.cylinder, { color: brass, at: [0, 0.48, 0], size: [0.07, 0.8, 0.07] });
    block(key, shapes.cylinder, { color: brassDeep, at: [0, 0.1, 0], size: [0.1, 0.07, 0.1] });
    block(key, shapes.box, { color: brass, at: [0.17, 0.2, 0], size: [0.26, 0.1, 0.08] });
    block(key, shapes.box, { color: brass, at: [0.14, 0.38, 0], size: [0.2, 0.09, 0.08] });
    block(key, shapes.box, { color: brass, at: [0.27, 0.27, 0], size: [0.07, 0.15, 0.08] });
    block(key, shapes.ball, {
      color: curios.saddle,
      at: [0, 1.1, 0.02],
      size: [0.07, 0.07, 0.07],
      fade: 0.2,
    });
    key.rotation.z = -0.5;
    key.position.x = -0.3;
    g.add(key);
  },
};
export function curio(id: CurioId): Group {
  const g = new Group();
  MAKE[id](g);
  return g;
}
