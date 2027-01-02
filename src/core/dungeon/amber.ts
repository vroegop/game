import type { RankId } from '../data';
import type { Rng } from '../rng';
import { circle, corridor, fit, LONG, mirror, pillar, Rooms, roundOf, square } from './made';
import type { LensPlace, Plan, Rect } from './plan';

const SOLAR = roundOf(24);
const SCARAB = roundOf(32);
/** Half of the hole in the middle of the shaft. */
export const WELL = 8;

const GUARDS: readonly RankId[] = [
  ...(['minion', 'bulwark', 'minion', 'warrior', 'bulwark'] as const),
  ...(['minion', 'mage', 'bulwark'] as const),
];
const SCRIBES: readonly RankId[] = [
  ...(['mage', 'minion', 'mage', 'mage', 'minion'] as const),
  ...(['mage', 'drummer', 'mage'] as const),
];
const SOLARS: readonly RankId[] = [
  ...(['minion', 'bulwark', 'minion', 'minion', 'bulwark'] as const),
  ...(['warrior', 'minion', 'bulwark', 'minion'] as const),
];
const THIEVES: readonly RankId[] = [
  ...(['archer', 'minion', 'archer', 'archer', 'minion'] as const),
  ...(['archer', 'archer', 'bulwark', 'archer'] as const),
];

/**
 * The Amber Vaults. Its idea is a beam of sunlight that lenses lead through the halls. It opens locks, melts amber that
 * lies in the way, and burns skeletons. Grumm wears a coat of amber here, which only the light takes off.
 *
 *       9 Grumm, below the scarab in the wall
 *       8 the hoard, full of archers
 *       7 the shaft, a ring around a deep well
 *       6 a campfire
 *       5 the solar, with a lens in the middle
 *       4 the gallery       10 hidden
 *   2 guards   3 library, one of the two
 *       1 the prism
 *       0 stairs
 */
export function amberPlan(rng: Rng): Plan {
  const made = new Rooms();
  const { passages } = made;

  // 0. The stairs.
  made.add(square(0, 0, 20, 16), 'entry', {
    step: 0,
    level: 0,
    floor: 0,
    fittings: [
      fit('stairs', 0, 8 - 1.6, 0, Math.PI),
      fit('crate', -8.6, 6.4, 0.55, 1),
      fit('crate', -8.5, 5.1, 0.55, 0.3),
      fit('barrel', 8.5, 6.3, 0.55, 0.4),
    ],
  });
  passages.push(corridor(0, 1, { x: 0, z: -8 }, 'up', LONG));

  // 1. Two lenses. Each of them needs one or two blows.
  const prism = -8 - LONG - 12;
  const [lensA, lensB, lock] = [
    { x: -5, z: prism + 3 },
    { x: 6, z: prism + 3 },
    { x: 0, z: prism - 8.4 },
  ];
  made.add(square(0, prism, 24, 24), 'puzzle', {
    step: 1,
    level: 0,
    floor: -2,
    theme: 'prism',
    suns: [{ x: -11.4, z: prism + 3, to: lensA }],
    lenses: [
      { ...lensA, to: [{ x: -5, z: prism - 12 }, lensB, { x: 1, z: prism + 12 }] },
      {
        ...lensB,
        to: [{ x: 12, z: prism - 2 }, { x: 9, z: prism + 12 }, lock],
        at: rng.int(0, 1),
      },
    ],
    locks: [lock],
  });

  // 2 and 3. Two doors, and the signs above them tell who lives there.
  const fight = prism - 12 - LONG - 10;
  const [guard, library] = rng.chance(0.5) ? [16, -16] : [-16, 16];
  const ofFight = { step: 2, level: 1, floor: -4 } as const;
  made.add(square(guard, fight, 28, 20), 'room', {
    ...ofFight,
    theme: 'guard',
    company: GUARDS,
    prize: 'coins',
    fittings: [
      pillar(guard - 6, fight + 2.6),
      pillar(guard + 6, fight - 2.6),
      fit('crate', guard + Math.sign(guard) * 12.4, fight - 8.4, 0.55, 1),
      fit('barrel', guard + Math.sign(guard) * 12.4, fight + 8.4, 0.55, 0.3),
    ],
  });
  made.add(square(library, fight, 28, 20), 'room', {
    ...ofFight,
    theme: 'library',
    company: SCRIBES,
    prize: 'hearts',
    fittings: [
      pillar(library - 7, fight),
      pillar(library, fight + 2.6),
      pillar(library + 7, fight),
      fit('crate', library + Math.sign(library) * 12.4, fight + 8.3, 0.55, 0.5),
    ],
  });
  for (const [to, x] of [
    [2, guard],
    [3, library],
  ] as const)
    passages.push({
      ...corridor(1, to, { x: Math.sign(x) * 4, z: prism - 12 }, 'up', LONG),
      isChoice: true,
    });

  // 4. Light goes over the rails, and the hero does not. So amber has to melt first.
  const gallery = fight - 10 - LONG - 16;
  const strip = (from: number, to: number): Rect => ({
    x0: -14,
    x1: 14,
    z0: gallery + from,
    z1: gallery + to,
  });
  const seam = (x: number, z: number): Rect => ({
    x0: x - 1.9,
    x1: x + 1.9,
    z0: gallery + z - 1.7,
    z1: gallery + z + 1.7,
  });
  const [near, far] = [
    { x: -2, z: gallery + 9 },
    { x: 8, z: gallery - 1 },
  ];
  // The second piece of amber lies in the way of the light to the lock.
  const top = { x: -4, z: gallery - 13 };
  made.add(square(0, gallery, 28, 32), 'puzzle', {
    step: 3,
    level: 1,
    floor: -6,
    theme: 'gallery',
    walk: [strip(5, 16), strip(-6, 2), strip(-16, -9)],
    hedges: [strip(2, 5), strip(-9, -6)],
    seams: [seam(-8, 3.5), seam(1.5, -7.5)],
    suns: [{ x: -13.4, z: gallery + 9, to: near }],
    lenses: [
      {
        ...near,
        to: [{ x: -6, z: gallery + 16 }, { x: -8, z: gallery + 3.5 }, far, { x: 14, z: gallery + 9 }],
      },
      {
        ...far,
        to: [{ x: 14, z: gallery - 4 }, { x: 11, z: gallery + 16 }, { x: -14, z: gallery - 1 }, top],
      },
    ],
    locks: [top],
  });
  for (const [from, x] of [
    [2, guard],
    [3, library],
  ] as const)
    passages.push(corridor(from, 4, { x: Math.sign(x) * 4, z: fight - 10 }, 'up', LONG));

  // 5. Daylight falls on one large lens, and its light swings through whoever comes.
  const solar = gallery - 16 - LONG - SOLAR;
  made.add(circle(0, solar, SOLAR), 'room', {
    step: 4,
    level: 2,
    floor: -8,
    theme: 'solar',
    company: SOLARS,
    fittings: [0, 1, 2, 3].map((n) => {
      const angle = Math.PI / 4 + (n * Math.PI) / 2;
      return pillar(Math.sin(angle) * 11, solar + Math.cos(angle) * 11);
    }),
    lenses: [{ x: 0, z: solar, isSun: true }],
  });
  passages.push(corridor(4, 5, { x: 0, z: gallery - 16 }, 'up', LONG));

  // 6. Somebody made a fire here. It is the only place where nothing happens.
  const camp = solar - SOLAR - LONG - 8;
  made.add(square(0, camp, 20, 16), 'camp', {
    step: 5,
    level: 2,
    floor: -9,
    theme: 'camp',
    fittings: [fit('fire', 0, camp - 0.5, 0.95)],
  });
  passages.push(corridor(5, 6, { x: 0, z: solar - SOLAR }, 'up', LONG));

  // 7. A ring around a deep well. One lens sends light two ways, over the well and along its side.
  const shaft = camp - 8 - LONG - 18;
  const across = 13;
  const lenses = shaftLenses(shaft, across);
  made.add(square(0, shaft, 36, 36), 'puzzle', {
    step: 6,
    level: 2,
    floor: -11,
    theme: 'shaft',
    walk: [
      { x0: -18, x1: 18, z0: shaft + WELL, z1: shaft + 18 },
      { x0: -18, x1: -WELL, z0: shaft - 3.4, z1: shaft + 18 },
      { x0: WELL, x1: 18, z0: shaft - 3.4, z1: shaft + 18 },
      { x0: -18, x1: 18, z0: shaft - 18, z1: shaft - WELL },
    ],
    seams: [-across, across].map((x) => ({ x0: x - 5, x1: x + 5, z0: shaft - WELL, z1: shaft - 3.4 })),
    suns: [{ x: 0, z: shaft, to: lenses[0]! }],
    lenses,
    locks: [
      { x: -4.4, z: shaft - 13.4 },
      { x: 4.4, z: shaft - 13.4 },
    ],
  });
  passages.push(corridor(6, 7, { x: 0, z: camp - 8 }, 'up', LONG));

  // 8. Archers between piles of gold.
  const hoard = shaft - 18 - LONG - 12;
  made.add(square(0, hoard, 36, 24), 'room', {
    step: 7,
    level: 3,
    floor: -14,
    theme: 'hoard',
    company: THIEVES,
    prize: 'hearts',
    fittings: [
      ...[-11, 0, 11].map((x) => pillar(x, hoard + 3.4)),
      ...[-5.5, 5.5].map((x) => pillar(x, hoard - 3.4)),
      fit('crate', -16.4, hoard + 10.3, 0.55, 0.5),
      fit('crate', -15.1, hoard + 10.4, 0.55, 0.1),
      fit('barrel', 16.4, hoard + 10.3, 0.55, 0.5),
    ],
  });
  passages.push(corridor(7, 8, { x: 0, z: shaft - 18 }, 'up', LONG));

  // 9. Grumm.
  const scarab = hoard - 12 - LONG - SCARAB;
  made.add(circle(0, scarab, SCARAB), 'throne', {
    step: 8,
    level: 4,
    floor: -18,
    theme: 'scarab',
    company: ['bulwark', 'minion', 'archer', 'minion'],
    fittings: [
      fit('chest', 0, scarab - 14.6, 1, 0),
      ...[0, 1, 2, 3, 4, 5].map((n) => {
        const angle = ((n + 0.5) / 6) * Math.PI * 2;
        return pillar(Math.sin(angle) * 14.2, scarab + Math.cos(angle) * 14.2);
      }),
    ],
    lenses: [
      { x: -6.5, z: scarab + 1, isSun: true },
      { x: 6.5, z: scarab + 1, isSun: true },
    ],
  });
  passages.push(corridor(8, 9, { x: 0, z: hoard - 12 }, 'up', LONG));

  // 10. Behind amber at the side of the gallery.
  const out = { x: 14, z: gallery + 9 };
  const nook = square(out.x + 4 + 6, out.z, 12, 12);
  made.add(nook, 'hidden', {
    step: 3,
    level: 1,
    floor: -6,
    fittings: [
      fit('crate', nook.x1 - 1.3, nook.z0 + 1.3, 0.55, 0.3),
      fit('barrel', nook.x1 - 1.4, nook.z1 - 1.4, 0.55, 1),
    ],
  });
  passages.push({ ...corridor(4, 10, out, 'right', 4), isCracked: true, isSealed: true });

  const plan = { rooms: made.rooms, passages };
  return rng.chance(0.5) ? plan : mirror(plan);
}
/** The first one splits the light. Its second half goes over the well. */
function shaftLenses(z: number, x: number): LensPlace[] {
  const [low, high] = [z + 3, z - 13.4];
  return [
    {
      ...{ x: -x, z: low, splits: -Math.PI / 2 },
      to: [
        { x: -x, z: z + 18 },
        { x: -18, z: low },
        { x: -x, z: z - 18 },
      ],
    },
    {
      ...{ x, z: low },
      to: [
        { x: 18, z: low },
        { x: x - 4, z: z + 18 },
        { x, z: high },
      ],
    },
    {
      ...{ x: -x, z: high },
      to: [
        { x: -18, z: high },
        { x: -x + 4, z: z - 18 },
        { x: -4.4, z: high },
      ],
    },
    {
      ...{ x, z: high },
      to: [
        { x: x - 4, z: z - 18 },
        { x: 18, z: high },
        { x: 4.4, z: high },
      ],
    },
  ];
}
