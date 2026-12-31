import {
  Color,
  ConeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Vector2,
} from 'three';
import { Rng } from '../../core/rng';
import { frame } from '../engine/frame';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, shapes } from './block';

const TURN = Math.PI * 2;

export function flower(petal: string): readonly Part[] {
  const g = new Group();
  const heart = petal === palette.flowerHeart ? palette.flowerHeartOnYellow : palette.flowerHeart;
  block(g, shapes.cylinder, { color: palette.stem, at: [0, 0.17, 0], size: [0.022, 0.34, 0.022] });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TURN;
    block(g, shapes.box, {
      color: petal,
      at: [Math.cos(a) * 0.085, 0.36, Math.sin(a) * 0.085],
      size: [0.11, 0.04, 0.09],
      turn: [0, -a, 0],
    });
  }
  block(g, shapes.box, { color: heart, at: [0, 0.38, 0], size: [0.09, 0.05, 0.09] });
  return bake(g);
}

export function toadstool(): readonly Part[] {
  const g = new Group();
  const { stem, cap } = palette.toadstool;
  block(g, shapes.cylinder, { color: stem, at: [0, 0.12, 0], size: [0.06, 0.24, 0.06] });
  block(g, new ConeGeometry(1, 1, 8), { color: cap, at: [0, 0.32, 0], size: [0.2, 0.2, 0.2] });
  return bake(g);
}

/** Stones in a ring with logs inside. */
export function hearth(): readonly Part[] {
  const g = new Group();
  const rng = new Rng(3);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TURN;
    block(g, shapes.box, {
      color: palette.stone[i % 3]!,
      at: [Math.cos(a) * 0.72, 0.13, Math.sin(a) * 0.72],
      size: [0.34, 0.3, 0.3],
      turn: [rng.range(0, 0.4), rng.range(0, 3), rng.range(0, 0.4)],
    });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 4 + 0.3;
    block(g, shapes.cylinder, {
      color: palette.wood[i % 3]!,
      ends: palette.woodEnd,
      at: [Math.cos(a) * 0.12, 0.22, Math.sin(a) * 0.12],
      size: [0.09, 0.95, 0.09],
      turn: [Math.PI / 2 - 0.25, 0, a],
    });
  }
  return bake(g);
}

/** Two cones of light that lick upward. */
export class Flame {
  readonly object = new Group();
  constructor() {
    for (const [color, radius, y] of [
      [palette.flames[0], 0.36, 0.55],
      [palette.flames[1], 0.2, 0.46],
    ] as const) {
      const material = new MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
      const cone = new Mesh(new ConeGeometry(radius, radius * 2.8, 7), material);
      cone.position.y = y;
      this.object.add(cone);
    }
  }
  dispose(): void {
    for (const cone of this.object.children as Mesh<ConeGeometry, MeshBasicMaterial>[]) {
      cone.geometry.dispose();
      cone.material.dispose();
    }
  }
  update(): void {
    const { time } = frame;
    this.object.children.forEach((cone, i) => {
      cone.scale.set(
        1 + Math.sin(time * 13 + i) * 0.1,
        1 + Math.sin(time * 9 + i * 2) * 0.16 + Math.sin(time * 17) * 0.08,
        1 + Math.cos(time * 11 + i) * 0.1,
      );
      cone.rotation.y = time * 2 + i;
      cone.rotation.z = Math.sin(time * 5 + i) * 0.07;
    });
  }
}

type Tongue = readonly [color: number, height: number, wide: number, out: number, turn: number];
/** Deep orange in the middle, and lower and lighter towards the outside, as in a drawing. */
const TONGUES: readonly Tongue[] = [
  [0, 1, 0.3, 0, 0],
  ...[0, 1, 2, 3, 4].map((i): Tongue => [i % 2, 0.76 + (i % 2) * 0.08, 0.2, 0.15, i * 1.257]),
  ...[0, 1, 2, 3, 4, 5].map((i): Tongue => [1 + (i % 2), 0.52 + (i % 3) * 0.07, 0.17, 0.23, 0.4 + i * 1.047]),
  ...[0, 1, 2, 3, 4, 5, 6].map((i): Tongue => [2, 0.34 + (i % 2) * 0.08, 0.13, 0.29, i * 0.898]),
  ...[0, 1, 2, 3, 4, 5].map((i): Tongue => [3, 0.2 + (i % 2) * 0.05, 0.1, 0.33, 0.2 + i * 1.047]),
];
/** Bits of flame that come loose at the top. */
const LICKS = 4;
const tongue = new Object3D();
/** A fire as tall as 1, of many tongues. One draw call. */
export class GreatFlame {
  readonly object: InstancedMesh;
  /** `inGlow` draws it in front of its own light. A small orange flame is lost in there. */
  constructor(inGlow = false) {
    const line = [0.62, 1, 0.92, 0.6, 0.24, 0].map((x, i) => new Vector2(x, i / 5));
    const material = new MeshBasicMaterial();
    this.object = new InstancedMesh(new LatheGeometry(line, 7), material, TONGUES.length + LICKS);
    this.object.frustumCulled = inGlow;
    material.transparent = inGlow;
    if (inGlow) this.object.renderOrder = 6;
    const color = new Color();
    const { flames } = palette.greatFire;
    for (let i = 0; i < this.object.count; i++)
      this.object.setColorAt(i, color.set(flames[TONGUES[i]?.[0] ?? i % 2]!));
    this.update();
  }
  update(): void {
    const { time } = frame;
    for (let i = 0; i < TONGUES.length; i++) {
      const [, height, wide, out, turn] = TONGUES[i]!;
      const a = turn + Math.sin(time * 1.3 + i) * 0.2;
      const high = height * (1 + Math.sin(time * 8.5 + i * 2.1) * 0.1 + Math.sin(time * 15 + i) * 0.06);
      tongue.position.set(Math.cos(a) * out, 0, Math.sin(a) * out);
      tongue.rotation.set(
        Math.sin(time * 5.2 + i * 1.7) * 0.08 - Math.sin(a) * out * 0.5,
        time + i,
        Math.cos(time * 4.6 + i * 1.3) * 0.08 + Math.cos(a) * out * 0.5,
      );
      tongue.scale.set(wide, high, wide);
      tongue.updateMatrix();
      this.object.setMatrixAt(i, tongue.matrix);
    }
    for (let i = 0; i < LICKS; i++) {
      // 0 where it comes loose, 1 where it is gone.
      const k = (time * 0.9 + i / LICKS) % 1;
      const small = 0.075 * Math.min(1, k * 6) * (1 - k);
      tongue.position.set(Math.sin(i * 2.4 + time) * 0.12, 0.72 + k * 0.62, Math.cos(i * 2.4 + time) * 0.12);
      tongue.rotation.set(0, time * 3 + i, Math.sin(time * 6 + i) * 0.3);
      tongue.scale.set(small, small * 2.6, small);
      tongue.updateMatrix();
      this.object.setMatrixAt(TONGUES.length + i, tongue.matrix);
    }
    this.object.instanceMatrix.needsUpdate = true;
  }
  dispose(): void {
    this.object.geometry.dispose();
    (this.object.material as MeshBasicMaterial).dispose();
    this.object.dispose();
  }
}

const PUFFS = 30;
const puff = new Object3D();
/** A tall column of smoke that the wind bends. It shows from far away where someone is. One draw call. */
export class Smoke {
  readonly object: InstancedMesh;
  constructor() {
    const material = new MeshBasicMaterial({
      color: palette.smoke[1],
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    });
    this.object = new InstancedMesh(new IcosahedronGeometry(1, 1), material, PUFFS);
    this.object.frustumCulled = false;
    this.update();
  }
  update(): void {
    for (let i = 0; i < PUFFS; i++) {
      // 0 at the fire, 1 where it is gone.
      const k = (frame.time * 0.11 + i / PUFFS) % 1;
      puff.position.set(k * k * 3.4 + Math.sin(k * 9 + i) * 0.16, k * 11, -k * k * 3.4);
      puff.scale.setScalar((0.22 + k * 1.1) * Math.min(1, (1 - k) * 2.5));
      puff.updateMatrix();
      this.object.setMatrixAt(i, puff.matrix);
    }
    this.object.instanceMatrix.needsUpdate = true;
  }
  dispose(): void {
    this.object.geometry.dispose();
    (this.object.material as MeshBasicMaterial).dispose();
    this.object.dispose();
  }
}
