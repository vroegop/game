import {
  ConeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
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
    this.object = new InstancedMesh(new IcosahedronGeometry(1, 2), material, PUFFS);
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
