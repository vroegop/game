import type { RankId } from '../data';
import type { Rng } from '../rng';
import { circle, corridor, fit, LONG, mirror, pillar, Rooms, roundOf, square } from './made';
import { BELL_SIGNS, type BellPlace, type Plan, type Rect } from './plan';

const CHOIR = roundOf(20);
/** How far the sides of the last halls lie below the water, in paces from their walls. */
const AISLE = { nave: 5, belfry: 6 } as const;

const GUARDS: readonly RankId[] = ['warrior', 'minion', 'minion', 'warrior', 'archer', 'warrior', 'minion'];
const ARCHERS: readonly RankId[] = ['archer', 'minion', 'archer', 'minion', 'archer', 'archer'];
const SINGERS: readonly RankId[] = ['mage', 'minion', 'mage', 'minion', 'mage', 'warrior', 'mage'];
const MARCH: readonly RankId[] = [
  ...(['minion', 'drummer', 'minion', 'warrior', 'minion'] as const),
  ...(['archer', 'drummer', 'minion', 'minion'] as const),
];

/**
 * The Sunken Chapel. Its idea is bells, which somebody strikes in the order that tall windows show. Some of them let
 * water in or out, and then other ways are open. In a fight a bell makes everybody stand still, and the copies of
 * Whisper fall apart.
 *
 *       8 the great bell
 *       7 the nave, with drummers
 *       6 the rose, with four banks
 *       5 the choir
 *       4 the cistern   9 hidden
 *   2 guards   3 archers, one of the two
 *       1 the chime, with the first song
 *       0 stairs
 */
export function chapelPlan(rng: Rng): Plan {
  const made = new Rooms();
  const { rooms, passages } = made;
  const song = (x: number, z: number): BellPlace => ({ x, z, does: 'song' });
  const tide = (x: number, z: number): BellPlace => ({ x, z, does: 'tide' });
  const alarm = (x: number, z: number): BellPlace => ({ x, z, does: 'alarm' });
  /** Every bell of a song gets a sign of its own, another one on every visit. */
  const signed = (bells: BellPlace[]): BellPlace[] => {
    const signs = rng.shuffle(BELL_SIGNS);
    let n = 0;
    return bells.map((bell) => (bell.does === 'song' ? { ...bell, sign: signs[n++]! } : bell));
  };

  // 0. The stairs.
  made.add(square(0, 0, 20, 16), 'entry', {
    step: 0,
    level: 0,
    floor: 0,
    fittings: [
      fit('stairs', 0, 8 - 1.6, 0, Math.PI),
      fit('barrel', -8.6, 6.4, 0.55, 1),
      fit('crate', 8.5, 6.3, 0.55, 0.4),
    ],
  });

  // 1. Three bells and three windows. Never from left to right, or nobody would look up.
  const chime = -8 - LONG - 10;
  made.add(square(0, chime, 20, 20), 'puzzle', {
    step: 1,
    level: 0,
    floor: -2,
    theme: 'chime',
    bells: signed([song(-5.6, chime + 0.5), song(0, chime - 3), song(5.6, chime + 0.5)]),
    song: rng.pick([
      [1, 0, 2],
      [1, 2, 0],
      [0, 2, 1],
      [2, 0, 1],
    ]),
  });
  passages.push(corridor(0, 1, { x: 0, z: -8 }, 'up', LONG));

  // 2 and 3. Two doors, and the signs above them tell who lives there.
  const fight = chime - 10 - LONG - 10;
  const [guard, range] = rng.chance(0.5) ? [14, -14] : [-14, 14];
  const ofFight = { step: 2, level: 1, floor: -3 } as const;
  made.add(square(guard, fight, 24, 20), 'room', {
    ...ofFight,
    theme: 'guard',
    company: GUARDS,
    prize: 'coins',
    fittings: [
      pillar(guard - 5, fight + 3),
      pillar(guard + 5, fight - 3),
      fit('barrel', guard + Math.sign(guard) * 10.4, fight - 8.4, 0.55, 1),
      fit('crate', guard + Math.sign(guard) * 10.4, fight + 8.4, 0.55, 0.3),
    ],
  });
  made.add(square(range, fight, 24, 20), 'room', {
    ...ofFight,
    theme: 'range',
    company: ARCHERS,
    prize: 'hearts',
    fittings: [
      pillar(range - 6, fight - 1),
      pillar(range, fight + 2.4),
      pillar(range + 6, fight - 1),
      fit('crate', range + Math.sign(range) * 10.4, fight + 8.3, 0.55, 0.5),
    ],
  });
  for (const [to, x] of [
    [2, guard],
    [3, range],
  ] as const)
    passages.push({ ...corridor(1, to, { x: Math.sign(x) * 4, z: chime - 10 }, 'up', LONG), isChoice: true });

  // 4. Planks float at high water, and stones lie dry at low water. One bell of the song on each side.
  const cistern = fight - 10 - LONG - 14;
  const across = (x: number, z0: number, z1: number) => ({ x0: x - 1.8, x1: x + 1.8, z0, z1 });
  const strip = (z: number, from: number, to: number, x0 = -14, x1 = 14): Rect => ({
    x0,
    x1,
    z0: z + from,
    z1: z + to,
  });
  made.add(square(0, cistern, 28, 28), 'puzzle', {
    step: 3,
    level: 1,
    floor: -5,
    theme: 'cistern',
    walk: [strip(cistern, 4, 14), strip(cistern, -5, 1), strip(cistern, -14, -8)],
    water: { areas: [strip(cistern, 1, 4), strip(cistern, -8, -5)], isHigh: true },
    crossings: [
      { kind: 'raft', ...across(5, cistern - 1.5, cistern + 6.5) },
      { kind: 'ford', ...across(-5, cistern - 10.5, cistern - 2.5) },
    ],
    bells: signed([
      tide(-5.6, cistern + 8),
      tide(1, cistern - 2.2),
      song(-10, cistern - 2),
      song(7, cistern - 11),
    ]),
    song: [2, 3],
  });
  for (const [from, x] of [
    [2, guard],
    [3, range],
  ] as const)
    passages.push(corridor(from, 4, { x: Math.sign(x) * 4, z: fight - 10 }, 'up', LONG));

  // 5. Mages around a bell.
  const choir = cistern - 14 - LONG - CHOIR;
  made.add(circle(0, choir, CHOIR), 'room', {
    step: 4,
    level: 2,
    floor: -7,
    theme: 'choir',
    company: SINGERS,
    fittings: [0, 1, 2, 3].map((n) => {
      const angle = Math.PI / 4 + (n * Math.PI) / 2;
      return pillar(Math.sin(angle) * 7.4, choir + Math.cos(angle) * 7.4);
    }),
    bells: [alarm(0, choir)],
  });
  passages.push(corridor(4, 5, { x: 0, z: cistern - 14 }, 'up', LONG));

  // 6. Two islands between two banks, and the water only ever lets somebody go to one of them.
  const rose = choir - CHOIR - LONG - 16;
  const [one, other] = rng.chance(0.5) ? [2, 4] : [4, 2];
  made.add(square(0, rose, 28, 32), 'puzzle', {
    step: 5,
    level: 2,
    floor: -9,
    theme: 'rose',
    walk: [strip(rose, 7, 16), strip(rose, -6, 3, -14, -3), strip(rose, -6, 3, 3, 14), strip(rose, -16, -10)],
    water: {
      areas: [strip(rose, 3, 7), strip(rose, -10, -6), strip(rose, -6, 3, -3, 3)],
    },
    crossings: [
      { kind: 'raft', ...across(-8, rose + 0.5, rose + 9.5) },
      { kind: 'ford', ...across(8, rose + 0.5, rose + 9.5) },
      { kind: 'ford', ...across(-8, rose - 12.5, rose - 3.5) },
      { kind: 'raft', ...across(8, rose - 12.5, rose - 3.5) },
    ],
    bells: signed([
      tide(0, rose + 9.6),
      tide(-11.6, rose - 1.5),
      song(-5.2, rose - 1.5),
      tide(11.6, rose - 1.5),
      song(5.2, rose - 1.5),
      song(-11, rose + 11),
      song(4.6, rose - 13),
    ]),
    song: [one, 5, other, 6],
  });
  passages.push(corridor(5, 6, { x: 0, z: choir - CHOIR }, 'up', LONG));

  // 7. A long hall with water at both sides.
  const nave = rose - 16 - LONG - 20;
  made.add(square(0, nave, 28, 40), 'room', {
    step: 6,
    level: 2,
    floor: -11,
    theme: 'nave',
    company: MARCH,
    prize: 'hearts',
    walk: [{ x0: -14 + AISLE.nave, x1: 14 - AISLE.nave, z0: nave - 20, z1: nave + 20 }],
    water: {
      areas: [strip(nave, -20, 20, -14, -14 + AISLE.nave), strip(nave, -20, 20, 14 - AISLE.nave, 14)],
      isHigh: true,
    },
    fittings: [-10, 0, 10].flatMap((z) => [pillar(-6.4, nave + z), pillar(6.4, nave + z)]),
    bells: [alarm(0, nave + 3), alarm(0, nave - 11)],
  });
  passages.push(corridor(6, 7, { x: 0, z: rose - 16 }, 'up', LONG));

  // 8. Whisper, below the hole that the great bell made.
  const belfry = nave - 20 - LONG - 18;
  const side = 18 - AISLE.belfry;
  made.add(square(0, belfry, 36, 36), 'throne', {
    step: 7,
    level: 3,
    floor: -14,
    theme: 'belfry',
    walk: [{ x0: -side, x1: side, z0: belfry - 12, z1: belfry + 18 }],
    water: {
      areas: [
        strip(belfry, -18, 18, -18, -side),
        strip(belfry, -18, 18, side, 18),
        strip(belfry, -18, -12, -side, side),
      ],
      isHigh: true,
    },
    fittings: [
      fit('chest', 0, belfry - 9.8, 1, 0),
      ...[-6, 6].flatMap((z) => [pillar(-9.4, belfry + z), pillar(9.4, belfry + z)]),
    ],
    bells: [alarm(-6.5, belfry + 1), alarm(6.5, belfry + 1), alarm(0, belfry + 9)],
  });
  passages.push(corridor(7, 8, { x: 0, z: nave - 20 }, 'up', LONG));

  // 9. Behind falling water beside the cistern.
  const out = { x: 14, z: cistern + 8 };
  const nook = square(out.x + 4 + 6, out.z, 12, 12);
  made.add(nook, 'hidden', {
    step: 3,
    level: 1,
    floor: -5,
    fittings: [
      fit('crate', nook.x1 - 1.3, nook.z0 + 1.3, 0.55, 0.3),
      fit('barrel', nook.x1 - 1.4, nook.z1 - 1.4, 0.55, 1),
    ],
  });
  passages.push({ ...corridor(4, 9, out, 'right', 4), isCracked: true, isDrowned: true });

  const plan = { rooms, passages };
  return rng.chance(0.5) ? plan : mirror(plan);
}
