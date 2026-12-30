import { Group } from 'three';
import type { BoatId } from '../../core/data';
import { bake, build, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { palette } from '../palette';
import { block, shapes } from './block';
import { raft, RAFT_TOP } from './raft';
import { sailboat, SAILBOAT_DECK, sheet, type Point } from './sailboat';

/** The brig is a larger sailboat with a second mast. */
const BRIG = 1.25;
/** Height of every deck in its model. */
export const DECKS: Record<BoatId, number> = {
  raft: RAFT_TOP,
  sailboat: SAILBOAT_DECK,
  brig: SAILBOAT_DECK * BRIG,
};
const { wood, post, sail, rock, styles, blade, brig } = palette;

/** Where supplies stand on deck: one more with every upgrade. The captain in the middle stays free. */
const CARGO: Record<
  BoatId,
  readonly (readonly [what: 'crate' | 'barrel', x: number, z: number, size: number])[]
> = {
  raft: [
    ['crate', 0.95, 1.1, 0.6],
    ['barrel', -0.95, 1.2, 0.34],
    ['crate', 1, 0.2, 0.5],
  ],
  sailboat: [
    ['crate', 0.6, -1.6, 0.6],
    ['barrel', -0.65, -1.6, 0.36],
    ['crate', -0.6, 2.2, 0.55],
    ['barrel', 0.8, 0.9, 0.34],
  ],
  brig: [
    ['crate', 0.8, -2.2, 0.75],
    ['barrel', -0.85, -2.1, 0.45],
    ['crate', -0.8, 2.6, 0.7],
    ['barrel', 1, 1.2, 0.42],
    ['crate', -1.05, 1.3, 0.6],
  ],
};

/** A boat as it looks after so many upgrades. The front points to +z. */
export function ship(models: Models, id: BoatId, level: number): Part[] {
  const g = new Group();
  if (id === 'raft') g.add(build(raft()));
  else if (id === 'sailboat')
    g.add(build(sailboat(sailsOf(id, level), level > 1 ? blade.copper[0] : undefined)));
  else {
    const hull = build(sailboat(sailsOf(id, level), brig.hull));
    hull.scale.setScalar(BRIG);
    g.add(hull);
    secondMast(g, sailsOf(id, level));
  }
  for (const [what, x, z, size] of CARGO[id].slice(0, level + 1)) {
    const thing = models.make(what, size);
    thing.position.set(x, DECKS[id], z);
    thing.rotation.y = x * 0.4;
    g.add(thing);
  }
  if (id === 'raft') dressRaft(g, level);
  if (id === 'brig') dressBrig(g, level);
  return bake(g);
}
function sailsOf(id: 'sailboat' | 'brig', level: number): { cloth: string; stripe: string } {
  if (id === 'sailboat') return level > 2 ? { cloth: sail.cloth, stripe: styles.blossom.petals[1] } : sail;
  return { cloth: sail.cloth, stripe: level > 1 ? palette.gold : brig.stripe };
}

function dressRaft(g: Group, level: number): void {
  // A second sail in front of the mast.
  if (level > 0) {
    const [high, low, back]: Point[] = [
      [0, 3.5, -0.75],
      [0, 0.75, 2],
      [0, 1.05, -0.4],
    ];
    const mix = (a: Point, b: Point, k: number, out = 0): Point => [
      a[0] + (b[0] - a[0]) * k - out,
      a[1] + (b[1] - a[1]) * k,
      a[2] + (b[2] - a[2]) * k,
    ];
    const rows = [0.03, 0.4, 0.7, 1].map((down) =>
      [0, 0.5, 1].map((k) => mix(mix(high!, low!, down), mix(high!, back!, down), k, k === 0.5 ? 0.3 : 0)),
    );
    for (let i = 1; i < rows.length; i++)
      block(g, sheet([rows[i - 1]!, rows[i]!], true), {
        color: i % 2 ? sail.cloth : sail.stripe,
        at: [0, 0, 0],
        size: [1, 1, 1],
      });
  }
  if (level > 1)
    for (let i = 0; i < 7; i++)
      block(g, shapes.box, {
        color: wood[i % 3]!,
        at: [0, RAFT_TOP + 0.02, -1.95 + i * 0.65],
        size: [2.9, 0.08, 0.6],
      });
}

/** It stands behind the captain, with a sail along the ship. */
function secondMast(g: Group, { cloth, stripe }: { cloth: string; stripe: string }): void {
  const [z, top] = [-2.2, 6.2];
  block(g, shapes.cylinder, { color: post, at: [0, (top + 1) / 2, z], size: [0.13, top - 1, 0.13] });
  const at = (up: number, k: number): Point => [
    -Math.sin(k * Math.PI) * 0.4 * Math.sin(up * Math.PI),
    3.1 + up * 2.7,
    z - 0.15 - k * (2.1 - up * 1.5),
  ];
  const rows = [0, 0.25, 0.5, 0.75, 1].map((up) => [1, 0.66, 0.33, 0].map((k) => at(up, k)));
  for (let i = 1; i < rows.length; i++)
    block(g, sheet([rows[i]!, rows[i - 1]!], true), {
      color: i % 2 ? cloth : stripe,
      at: [0, 0, 0],
      size: [1, 1, 1],
    });
  block(g, shapes.box, { color: stripe, at: [0, top + 0.1, z - 0.4], size: [0.03, 0.3, 0.8] });
}
function dressBrig(g: Group, level: number): void {
  // Iron ribs up the sides.
  if (level > 0)
    for (const side of [-1, 1])
      for (const [z, half] of [
        [-1.6, 1.72],
        [-0.3, 1.92],
        [1.1, 1.88],
        [2.4, 1.6],
      ] as const)
        block(g, shapes.box, {
          color: rock.iron[0],
          at: [side * half, 0.95, z],
          size: [0.12, 1.5, 0.22],
          turn: [0, 0, side * -0.16],
        });
  const [y, z] = [2.05 * BRIG, 4.3 * BRIG];
  // An edge of iron at the bow, for the ice in the north.
  if (level > 2)
    block(g, shapes.box, {
      color: blade.iron[0],
      at: [0, 1.15, z - 0.35],
      size: [0.24, 2.5, 0.4],
      turn: [0.22, 0, 0],
    });
  if (level > 3) {
    block(g, shapes.ball, { color: palette.gold, at: [0, y - 0.1, z + 0.45], size: [0.34, 0.4, 0.34] });
    block(g, shapes.box, { color: palette.goldLight, at: [0, y + 0.3, z + 0.4], size: [0.5, 0.12, 0.12] });
  }
}
