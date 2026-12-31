import { Group } from 'three';
import type { BoatId } from '../../core/data';
import { bake, build, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { palette } from '../palette';
import { block, shapes } from './block';
import { raft, RAFT_TOP } from './raft';
import { sailboat, SAILBOAT_DECK } from './sailboat';
import { loose, Rig, type Sail } from './sails';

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

/** A boat as it looks after so many upgrades, without its sails. The front points to +z. */
export function hullOf(models: Models, id: BoatId, level: number): Part[] {
  const g = new Group();
  if (id === 'raft') g.add(raft().hull);
  else if (id === 'sailboat')
    g.add(sailboat(sailsOf(id, level), level > 1 ? blade.copper[0] : undefined).hull);
  else {
    const { hull } = sailboat(sailsOf(id, level), brig.hull);
    hull.scale.setScalar(BRIG);
    g.add(hull);
    block(g, shapes.cylinder, {
      color: post,
      at: [0, (SECOND.top + 1) / 2, SECOND.z],
      size: [0.13, SECOND.top - 1, 0.13],
    });
    block(g, shapes.box, {
      color: sailsOf(id, level).stripe,
      at: [0, SECOND.top + 0.1, SECOND.z - 0.4],
      size: [0.03, 0.3, 0.8],
    });
  }
  for (const [what, x, z, size] of CARGO[id].slice(0, level + 1)) {
    const thing = models.make(what, size);
    thing.position.set(x, DECKS[id], z);
    thing.rotation.y = x * 0.4;
    g.add(thing);
  }
  if (id === 'raft' && level > 1) layDeck(g);
  if (id === 'brig') dressBrig(g, level);
  return bake(g);
}
/** The sails of that boat, which turn with the wind. */
export function rigOf(id: BoatId, level: number): Rig {
  if (id === 'raft') return new Rig(level > 0 ? [...raft().sails, RAFT_JIB] : raft().sails);
  const cloth = sailsOf(id, level);
  const { sails } = sailboat(cloth);
  if (id === 'sailboat') return new Rig(sails);
  // The second mast stands behind the captain.
  const { z, top } = SECOND;
  const at = (y: number, back: number) => [0, y / BRIG, (z - back) / BRIG] as const;
  const mizzen = loose(cloth, {
    low: at(3.1, 0),
    high: at(top - 0.3, 0),
    corner: at(3.3, 2.2),
    rows: 4,
    most: 1.3,
  });
  return new Rig([...sails, mizzen], BRIG);
}
/** The boat with its sails up and the wind from the side, for pictures and for boats that only pass by. */
export function ship(models: Models, id: BoatId, level: number): Group {
  const rig = rigOf(id, level);
  rig.update(1.9, 1, 1);
  return new Group().add(build(hullOf(models, id, level)), rig.object);
}
function sailsOf(id: 'sailboat' | 'brig', level: number): { cloth: string; stripe: string } {
  if (id === 'sailboat') return level > 2 ? { cloth: sail.cloth, stripe: styles.blossom.petals[1] } : sail;
  return { cloth: sail.cloth, stripe: level > 1 ? palette.gold : brig.stripe };
}

/** A second sail on the raft, on a line from the mast to the bow. */
const RAFT_JIB: Sail = loose(sail, {
  low: [0, 0.75, 2],
  high: [0, 3.5, -0.75],
  corner: [0, 1.05, -0.4],
  rows: 3,
  most: 0.6,
  swell: 0.3,
});
/** The second mast of the brig. */
const SECOND = { z: -2.2, top: 6.2 } as const;

function layDeck(g: Group): void {
  for (let i = 0; i < 7; i++)
    block(g, shapes.box, {
      color: wood[i % 3]!,
      at: [0, RAFT_TOP + 0.02, -1.95 + i * 0.65],
      size: [2.9, 0.08, 0.6],
    });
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
