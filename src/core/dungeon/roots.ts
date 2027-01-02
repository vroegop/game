import type { RankId } from '../data';
import type { Rng } from '../rng';
import { circle, corridor, fit, LONG, mirror, pillar, Rooms, roundOf, square } from './made';
import type { Plan } from './plan';

/** Walls around the stairs, the dark grove, the hollow and the heart of the tree. */
const ENTRY = roundOf(12);
const GROVE = roundOf(16);
const HOLLOW = roundOf(20);
const HEART = roundOf(28);
/** Both sides of the hollow, in paces from the middle of its room. */
export const BANKS = { near: 1.5, far: -3.5 } as const;

const GUARDS: readonly RankId[] = ['minion', 'minion', 'archer', 'minion', 'minion', 'minion'];
const MAGES: readonly RankId[] = ['mage', 'minion', 'mage', 'minion', 'mage'];
const SHADOWS: readonly RankId[] = [
  ...(['minion', 'minion', 'mage', 'minion'] as const),
  ...(['minion', 'archer', 'minion', 'mage'] as const),
];

/**
 * The Hollow Roots, caves below one great tree. Its idea is light, which somebody carries from flower to flower. Roots
 * flee from it: first thorns that only have to go, then a thicket where one light has to wait outside, and at last
 * bridges of roots that are gone in the light. Skitter cannot see anything when it lands in it.
 *
 *       7 the heart of the tree
 *       6 the hollow, with two bridges
 *       5 the dark grove
 *       4 the thicket   8 hidden
 *   2 guards   3 mages, one of the two
 *       1 the glade, with the first light
 *       0 stairs
 */
export function rootsPlan(rng: Rng): Plan {
  const made = new Rooms();
  const { rooms, passages } = made;

  // 0. The stairs.
  made.add(circle(0, 0, ENTRY), 'entry', {
    step: 0,
    level: 0,
    floor: 0,
    fittings: [
      fit('stairs', 0, ENTRY - 1.6, 0, Math.PI),
      fit('barrel', -5, 2.7, 0.55, 1),
      fit('crate', 5.1, 2.4, 0.55, 0.4),
    ],
  });

  // 1. One light and one flower. Nothing can go wrong here.
  const glade = { z: -ENTRY - LONG - 8, wide: 20, deep: 16 };
  const first = rng.pick([
    { from: { x: -4.6, z: 2 }, to: { x: 4.8, z: -2.4 } },
    { from: { x: 4.4, z: 2.6 }, to: { x: -5, z: -2 } },
  ]);
  made.add(square(0, glade.z, glade.wide, glade.deep), 'puzzle', {
    step: 1,
    level: 0,
    floor: -2,
    theme: 'glade',
    blooms: [
      { x: first.from.x, z: glade.z + first.from.z, lit: true },
      { x: first.to.x, z: glade.z + first.to.z, goal: true },
    ],
  });
  passages.push(corridor(0, 1, { x: 0, z: -ENTRY }, 'up', LONG));

  // 2 and 3. Two doors, and the signs above them tell who lives there.
  const top = glade.z - glade.deep / 2;
  const fight = { z: top - LONG - 10, size: 20 };
  const swapped = rng.chance(0.5);
  const [guard, library] = swapped ? [12, -12] : [-12, 12];
  const ofFight = { step: 2, level: 1, floor: -2 } as const;
  made.add(square(guard, fight.z, fight.size, fight.size), 'room', {
    ...ofFight,
    theme: 'guard',
    company: GUARDS,
    prize: 'coins',
    fittings: [
      pillar(guard - 4.5, fight.z + 2.5),
      pillar(guard + 4.5, fight.z - 2.5),
      fit('barrel', guard + Math.sign(guard) * 8.4, fight.z - 8.4, 0.55, 1),
      fit('crate', guard + Math.sign(guard) * 8.4, fight.z + 8.4, 0.55, 0.3),
    ],
  });
  made.add(square(library, fight.z, fight.size, fight.size), 'room', {
    ...ofFight,
    theme: 'library',
    company: MAGES,
    prize: 'hearts',
    fittings: [
      pillar(library - 5, fight.z - 3),
      pillar(library + 5, fight.z - 3),
      fit('crate', library + Math.sign(library) * 8.3, fight.z + 8.3, 0.55, 0.5),
    ],
  });
  for (const [to, x] of [
    [2, guard],
    [3, library],
  ] as const)
    passages.push({ ...corridor(1, to, { x: Math.sign(x) * 4, z: top }, 'up', LONG), isChoice: true });

  // 4. Two lights for two flowers at the door, and one of them lies behind thorns. The other has to wait outside.
  const thicket = fight.z - 10 - LONG - 10;
  const at = (x: number, z: number) => ({ x, z: thicket + z });
  made.add(square(0, thicket, 20, 20), 'puzzle', {
    step: 3,
    level: 1,
    floor: -4,
    theme: 'thicket',
    walk: [
      { x0: -10, z0: thicket - 3, x1: 10, z1: thicket + 10 },
      { x0: -10, z0: thicket - 10, x1: 2, z1: thicket + 10 },
      { x0: 3, z0: thicket - 10, x1: 10, z1: thicket - 4 },
    ],
    hedges: [
      { x0: 2, z0: thicket - 9.6, x1: 3, z1: thicket - 3 },
      { x0: 3, z0: thicket - 4, x1: 5.1, z1: thicket - 3 },
      { x0: 7.9, z0: thicket - 4, x1: 9.7, z1: thicket - 3 },
    ],
    gates: [{ kind: 'thorns', by: 1, x0: 5, z0: thicket - 6.5, x1: 8, z1: thicket - 0.5 }],
    blooms: [
      { ...at(-7, 3), lit: true },
      at(2.4, 0.4),
      { ...at(6.6, -8), lit: true },
      { ...at(-0.8, -7), goal: true },
      { ...at(-7.2, -7), goal: true },
      // Whoever still carries light around after that finds what else it opens.
      at(7.4, 7.8),
    ],
  });
  for (const [from, x] of [
    [2, guard],
    [3, library],
  ] as const)
    passages.push(corridor(from, 4, { x: Math.sign(x) * 4, z: fight.z - 10 }, 'up', LONG));

  // 5. It is dark, and everybody in it is only a pair of eyes until a bud opens.
  const x = -4;
  const grove = thicket - 10 - LONG - GROVE;
  const turned = rng.range(-0.2, 0.2);
  const around = (n: number, of: number, far: number, z: number, start = 0) => {
    const angle = start + (n / of) * Math.PI * 2;
    return { x: x + Math.sin(angle) * far, z: z + Math.cos(angle) * far };
  };
  const trunks = [0, 1, 2].map((n) => around(n, 3, 5.6, grove, Math.PI / 3 + turned));
  made.add(circle(x, grove, GROVE), 'room', {
    step: 4,
    level: 2,
    floor: -6,
    theme: 'grove',
    company: SHADOWS,
    fittings: trunks.map((trunk) => pillar(trunk.x, trunk.z)),
    blooms: [
      { x, z: grove, bud: true },
      ...[0, 1, 2].map((n) => ({ ...around(n, 3, 6.6, grove, (Math.PI * 2) / 3 + turned), bud: true })),
    ],
  });
  passages.push(corridor(4, 5, { x, z: thicket - 10 }, 'up', LONG));

  // 6. Stone with thorns on it, which one light opens, and roots, which the other one drives away.
  const hollow = grove - GROVE - LONG - HOLLOW;
  const whole = circle(x, hollow, HOLLOW);
  const bridge = (side: number) => ({
    x0: x + side * 4 - 1.7,
    x1: x + side * 4 + 1.7,
    z0: hollow + BANKS.far - 2.2,
    z1: hollow + BANKS.near + 2.2,
  });
  made.add(whole, 'puzzle', {
    step: 5,
    level: 2,
    floor: -8,
    theme: 'hollow',
    walk: [
      { ...whole, z0: hollow + BANKS.near },
      { ...whole, z1: hollow + BANKS.far },
    ],
    gates: [
      { kind: 'thorns', by: 0, ...bridge(1) },
      { kind: 'bridge', by: 1, ...bridge(-1) },
    ],
    blooms: [
      { x: x + 7.4, z: hollow + 4.8, lit: true },
      { x: x - 7.4, z: hollow + 4.8, lit: true },
      { x: x - 5.4, z: hollow - 7.3, goal: true },
      { x: x + 5.4, z: hollow - 7.3, goal: true },
    ],
  });
  passages.push(corridor(5, 6, { x, z: grove - GROVE }, 'up', LONG));

  // 7. Skitter, in front of the heart of the tree.
  const heart = hollow - HOLLOW - LONG - HEART;
  made.add(circle(x, heart, HEART), 'throne', {
    step: 6,
    level: 3,
    floor: -11,
    theme: 'heart',
    fittings: [
      fit('chest', x, heart - HEART + 2.6, 1, 0),
      ...[0, 1, 2, 3].map((n) => {
        const post = around(n, 4, 11.6, heart, Math.PI / 4 + turned / 2);
        return pillar(post.x, post.z);
      }),
    ],
    blooms: [0, 1, 2, 3, 4].map((n) => ({ ...around(n, 5, 7.4, heart, Math.PI + turned), bud: true })),
  });
  passages.push(corridor(6, 7, { x, z: hollow - HOLLOW }, 'up', LONG));

  // 8. Behind thorns in a corner of the thicket.
  const out = { x: 10, z: thicket + 4 };
  const nook = square(out.x + 4 + 6, out.z, 12, 12);
  made.add(nook, 'hidden', {
    step: 3,
    level: 1,
    floor: -4,
    fittings: [
      fit('crate', nook.x1 - 1.3, nook.z0 + 1.3, 0.55, 0.3),
      fit('barrel', nook.x1 - 1.4, nook.z1 - 1.4, 0.55, 1),
    ],
  });
  passages.push({ ...corridor(4, 8, out, 'right', 4), isCracked: true, litBy: 5 });

  const plan = { rooms, passages };
  return rng.chance(0.5) ? plan : mirror(plan);
}
