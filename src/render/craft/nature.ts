import {
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  OctahedronGeometry,
  SphereGeometry,
  Vector2,
} from 'three';
import { frame } from '../engine/frame';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import type { Models } from '../engine/models';
import { block, smooth } from './block';
import { blade } from './leaves';

const TURN = Math.PI * 2;

const slim = blade({
  outline: [
    [0, 0.16],
    [0.6, 0.27],
    [0.9, 0.2],
    [1, 0.05],
  ],
  rise: 0.35,
  droop: 0.3,
});
const wide = blade({
  outline: [
    [0, 0.12],
    [0.5, 0.46],
    [0.85, 0.44],
    [1, 0.16],
  ],
  rise: 0.5,
  droop: 0.36,
  fold: 0.25,
});
const cup = blade({
  outline: [
    [0, 0.2],
    [0.45, 0.5],
    [0.8, 0.42],
    [1, 0.02],
  ],
  rise: 1.5,
  droop: 0.5,
});
const stalk = new CylinderGeometry(0.7, 1, 1, 5, 1, true).translate(0, 0.5, 0);
const leaf = blade({
  outline: [
    [0, 0.05],
    [0.45, 0.2],
    [1, 0],
  ],
  rise: 1,
  droop: 0.45,
});
/** Half a ball, for the heart of a flower. */
const button = new SphereGeometry(1, 7, 3, 0, TURN, 0, Math.PI / 2);
const floret = smooth(new OctahedronGeometry(1));

function petals(g: Group, shape: BufferGeometry, n: number, y: number, long: number, color: string): void {
  for (let i = 0; i < n; i++)
    block(g, shape, { color, at: [0, y, 0], size: [long, long, long], turn: [0, (i / n) * TURN, 0] });
}
function green(g: Group, height: number): void {
  block(g, stalk, { color: palette.stem, at: [0, 0, 0], size: [0.021, height, 0.021] });
  for (const [turn, y] of [
    [0.6, 0.02],
    [3.5, 0.07],
  ] as const)
    block(g, leaf, { color: palette.stemLeaf, at: [0, y, 0], size: [0.17, 0.17, 0.2], turn: [0, turn, 0] });
}
/** Every color is a flower of its own: a daisy, a cosmos, a buttercup and a lupin. */
const FLOWERS: readonly ((g: Group, petal: string) => void)[] = [
  (g, petal) => {
    green(g, 0.36);
    petals(g, slim, 9, 0.35, 0.175, petal);
    block(g, button, { color: palette.flowerHeart, at: [0, 0.36, 0], size: [0.062, 0.05, 0.062] });
  },
  (g, petal) => {
    green(g, 0.37);
    petals(g, wide, 5, 0.36, 0.19, petal);
    block(g, button, { color: palette.flowerHeart, at: [0, 0.365, 0], size: [0.045, 0.045, 0.045] });
  },
  (g, petal) => {
    green(g, 0.27);
    petals(g, cup, 5, 0.26, 0.13, petal);
    block(g, button, { color: palette.flowerHeartOnYellow, at: [0, 0.28, 0], size: [0.045, 0.07, 0.045] });
  },
  (g, petal) => {
    green(g, 0.3);
    // Rings of small flowers, smaller towards the top.
    for (const [y, n, out, size] of [
      [0.24, 4, 0.052, 0.05],
      [0.32, 4, 0.042, 0.044],
      [0.4, 3, 0.028, 0.037],
      [0.47, 1, 0, 0.033],
    ] as const)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TURN + y * 9;
        block(g, floret, {
          color: petal,
          at: [Math.cos(a) * out, y, Math.sin(a) * out],
          size: [size, size * 0.95, size],
          fade: 0.3,
        });
      }
  },
];
/** `kind` is the number of its color in `palette.petals`. */
export function flower(kind: number): readonly Part[] {
  const g = new Group();
  FLOWERS[kind]!(g, palette.petals[kind]!);
  return bake(g);
}

/** A large one with a small one that leans against it. */
export function toadstool(models: Models): readonly Part[] {
  const g = new Group();
  const large = models.make('mushroom', 1.2);
  const small = models.make('mushroom', 0.68);
  small.position.set(0.2, 0, 0.12);
  small.rotation.set(0.12, 1.3, -0.2);
  return bake(g.add(large, small));
}

/** Stones in a ring with logs inside. */
export function hearth(models: Models): readonly Part[] {
  const logs = models.make('campfireLogs', 1.05);
  logs.position.y = 0.04;
  return bake(new Group().add(models.make('campfireRing'), logs));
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
  constructor(inGlow = false, flames: readonly string[] = palette.greatFire.home.flames) {
    const line = [0.62, 1, 0.92, 0.6, 0.24, 0].map((x, i) => new Vector2(x, i / 5));
    const material = new MeshBasicMaterial();
    this.object = new InstancedMesh(new LatheGeometry(line, 7), material, TONGUES.length + LICKS);
    this.object.frustumCulled = inGlow;
    material.transparent = inGlow;
    if (inGlow) this.object.renderOrder = 6;
    const color = new Color();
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
  constructor(color: string = palette.smoke[1], opacity = 0.13) {
    const material = new MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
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
