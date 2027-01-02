import { Color, Group, Mesh, Vector3 } from 'three';
import type { PropId, RockKind } from '../../core/data';
import { Rng } from '../../core/rng';
import { bake, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { paint } from '../engine/paint';
import { palette } from '../palette';
import { block, shapes } from './block';
import { nugget, stone } from './formation';
import { lantern } from './lantern';
import { shapeOfSolid } from './solid';

/** One color of loose pieces, thrown on a heap. */
function heap(g: Group, kind: RockKind, spots: readonly Spot[], rng: Rng): void {
  for (const [x, y, z, size, of] of spots) {
    const mesh = new Mesh(nugget(kind, of, size, rng), paint);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rng.range(-0.5, 0.5), rng.next() * 6, rng.range(-0.5, 0.5));
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  }
}
type Triple = readonly [number, number, number];
type Spot = readonly [x: number, y: number, z: number, size: number, of: 'rock' | 'metal'];

// ---------- What miners left ----------

/** Height of the light above the ground, and how far it hangs from the middle. */
export const LAMP = { height: 1.9, out: 0.42 } as const;

export function propParts(models: Models, id: PropId, kind: RockKind): readonly Part[] {
  const g = new Group();
  const rng = new Rng(31);
  if (id === 'adit') {
    // Two piers and a lintel of the rock that the hill is made of, with the way in between them.
    const cliff = palette.adit;
    const boulder = (at: Triple, size: Triple, color: string) => {
      const mesh = new Mesh(
        shapeOfSolid(
          stone(new Vector3(), size, rng, 12),
          () => 0.09,
          (_kind, _p, out) => new Color(color).multiplyScalar(0.94 + 0.16 * out.y),
        ),
        paint,
      );
      mesh.position.set(...at);
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
    };
    boulder([-1.42, 0.5, -0.15], [0.62, 1.55, 0.8], cliff.rock[0]);
    boulder([1.45, 0.45, -0.15], [0.66, 1.4, 0.8], cliff.rock[1]);
    boulder([-0.45, 2.2, -0.3], [1.15, 0.62, 0.75], cliff.rock[1]);
    boulder([0.85, 2.15, -0.3], [0.85, 0.55, 0.75], cliff.rock[0]);
    boulder([-1.75, 0.1, 0.55], [0.4, 0.45, 0.4], cliff.rock[1]);
    boulder([1.8, 0.1, 0.5], [0.46, 0.5, 0.42], cliff.rock[0]);
    // It gets darker further in.
    for (const [i, color] of cliff.inside.entries())
      block(g, shapes.box, {
        color,
        at: [0, 0.95 - i * 0.08, 0.14 - i * 0.09 + (i === 0 ? 0 : 0.1)],
        size: [1.9 - i * 0.42, 1.9 - i * 0.2, 0.1],
        worn: 0,
        fade: 0,
      });
    // Thick timber, a little crooked.
    const beam = (at: Triple, size: Triple, lean: number) =>
      block(g, shapes.box, { color: palette.wood[0], at, size, turn: [0, 0, lean], worn: 0.05 });
    beam([-0.92, 0.95, 0.42], [0.26, 1.95, 0.28], -0.05);
    beam([0.92, 0.95, 0.42], [0.26, 1.95, 0.28], 0.06);
    beam([0, 1.98, 0.46], [2.45, 0.28, 0.34], 0.03);
    beam([-0.66, 1.66, 0.44], [0.6, 0.15, 0.18], 0.8);
    beam([0.66, 1.66, 0.44], [0.6, 0.15, 0.18], -0.8);
    heap(
      g,
      kind,
      [
        [-1.2, 0, 0.95, 0.24, 'metal'],
        [1.25, 0, 1.0, 0.27, 'rock'],
        [1.0, 0, 1.25, 0.15, 'metal'],
      ],
      rng,
    );
  }
  if (id === 'barrow') {
    g.add(models.make('barrow', 0.92));
    heap(
      g,
      kind,
      [
        [-0.2, 0.74, -0.06, 0.28, 'metal'],
        [0.2, 0.74, -0.02, 0.27, 'rock'],
        [-0.17, 0.74, 0.42, 0.26, 'rock'],
        [0.2, 0.76, 0.4, 0.28, 'metal'],
        [0.02, 0.95, 0.18, 0.3, 'metal'],
      ],
      rng,
    );
  }
  if (id === 'keg') g.add(models.make('minersKeg', 0.95));
  if (id === 'heap')
    heap(
      g,
      kind,
      [
        [-0.3, 0.1, -0.12, 0.46, 'rock'],
        [0.34, 0.08, -0.16, 0.42, 'metal'],
        [0.06, 0.08, 0.36, 0.4, 'rock'],
        [-0.42, 0.04, 0.4, 0.22, 'metal'],
        [0.55, 0.03, 0.36, 0.2, 'rock'],
        [0.02, 0.5, 0.02, 0.36, 'metal'],
      ],
      rng,
    );
  if (id === 'lamp') {
    block(g, shapes.cylinder, { color: palette.wood[0], at: [0, 1.15, 0], size: [0.09, 2.3, 0.09] });
    block(g, shapes.box, { color: palette.wood[0], at: [0, 2.16, LAMP.out / 2], size: [0.1, 0.1, 0.7] });
    g.add(lantern(models, [0, 2.1, LAMP.out], 0.55));
    heap(
      g,
      kind,
      [
        [0.17, 0.02, 0.08, 0.2, 'rock'],
        [-0.15, 0.02, 0.12, 0.17, 'rock'],
        [0, 0.02, -0.18, 0.22, 'rock'],
      ],
      rng,
    );
  }
  return bake(new Group().add(g));
}

// ---------- Powder ----------

/** Where the fuse ends, above the ground. */
export const FUSE_TOP = 1.02;
/** A small keg with red bands and a fuse that is already too short. */
export function powderKeg(): Group {
  const g = new Group();
  const { staves, band, cloth, fuse } = palette.powder;
  for (const [y, r] of [
    [0.13, 0.3],
    [0.38, 0.35],
    [0.63, 0.3],
  ] as const)
    block(g, shapes.cylinder, { color: staves[0], ends: staves[1], at: [0, y, 0], size: [r, 0.27, r] });
  for (const y of [0.1, 0.66])
    block(g, shapes.cylinder, { color: band, at: [0, y, 0], size: [0.325, 0.07, 0.325] });
  block(g, shapes.cylinder, { color: cloth, at: [0, 0.38, 0], size: [0.365, 0.15, 0.365] });
  // A flame on the front says what is in it.
  block(g, shapes.ball, { color: palette.fire, at: [0, 0.37, 0.35], size: [0.075, 0.09, 0.04], fade: 0 });
  block(g, shapes.ball, {
    color: palette.goldLight,
    at: [0, 0.35, 0.38],
    size: [0.035, 0.05, 0.03],
    fade: 0,
  });
  for (const [x, y, lean] of [
    [0.02, 0.82, -0.1],
    [0.07, 0.92, -0.6],
  ] as const)
    block(g, shapes.cylinder, { color: fuse, at: [x, y, 0], size: [0.035, 0.16, 0.035], turn: [0, 0, lean] });
  return g;
}
