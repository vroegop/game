import { HALLS, TUN, type RankId } from '../data';
import { distance, type Vec2 } from '../math';
import type { Rng } from '../rng';
import type { Area, Fitting, Passage, Plan, Rect, Room, Side, Theme } from './plan';

const { cell: CELL } = HALLS;
/** Paces from the middle of a round room to the middle of its walls, for so many walls of one square. */
export const roundOf = (walls: number) => CELL / 2 / Math.tan(Math.PI / walls);
/** Walls around the stairs, around the channel and around the great vault. */
const ENTRY = roundOf(12);
const CHANNEL = roundOf(16);
const VAULT = roundOf(24);
const LONG = HALLS.corridor * CELL;

const square = (x: number, z: number, wide: number, deep: number): Rect => ({
  x0: x - wide / 2,
  z0: z - deep / 2,
  x1: x + wide / 2,
  z1: z + deep / 2,
});
const circle = (x: number, z: number, r: number): Area => ({
  ...square(x, z, r * 2, r * 2),
  round: { x, z, r },
});

/** The same room seen in a mirror. */
const flipped = <T extends Rect>({ x0, x1, ...rest }: T) => ({ ...rest, x0: -x1, x1: -x0 }) as T;
const mirrored = <T extends Vec2>(at: T): T => ({ ...at, x: -at.x });
function mirror({ rooms, passages }: Plan): Plan {
  const area = (one: Area): Area => ({ ...flipped(one), ...(one.round && { round: mirrored(one.round) }) });
  const other: Record<Side, Side> = { up: 'up', down: 'down', left: 'right', right: 'left' };
  return {
    rooms: rooms.map((room) => ({
      ...room,
      ...area(room),
      fittings: room.fittings.map((one) => ({ ...mirrored(one), turn: -one.turn })),
      ...(room.walk && { walk: room.walk.map(area) }),
      ...(room.casks && { casks: room.casks.map(mirrored) }),
      ...(room.plates && { plates: room.plates.map(mirrored) }),
    })),
    passages: passages.map((one) => ({
      ...one,
      side: other[one.side],
      hall: flipped(one.hall),
      out: mirrored(one.out),
      in: mirrored(one.in),
    })),
  };
}

/** A corridor that goes up from a place on a wall, or to the right. */
function corridor(from: number, to: number, out: Vec2, side: 'up' | 'right', long: number): Passage {
  const into = side === 'up' ? { x: out.x, z: out.z - long } : { x: out.x + long, z: out.z };
  const hall =
    side === 'up' ? square(out.x, out.z - long / 2, CELL, long) : square(out.x + long / 2, out.z, long, CELL);
  return { from, to, side, hall, out, in: into };
}

const fit = (id: Fitting['id'], x: number, z: number, r: number, turn = 0): Fitting => ({
  id,
  x,
  z,
  r,
  turn,
});
const pillar = (x: number, z: number) => fit('pillar', x, z, HALLS.pillar);

const GUARDS: readonly RankId[] = ['minion', 'minion', 'minion', 'minion', 'minion'];
const ARCHERS: readonly RankId[] = ['archer', 'minion', 'archer', 'archer'];
const CROWD: readonly RankId[] = [
  ...(['minion', 'minion', 'minion', 'minion'] as const),
  ...(['archer', 'minion', 'minion', 'minion'] as const),
];

/**
 * The Rattling Cellar, which goes deeper with every room. Its idea are casks: first one that only has to be pushed, then
 * a lane where they roll into a crowd, then one that has to cross a channel, and at last the great ones around Grumm.
 *
 * Seen from above, with the way on at the top. A phone is high and narrow, so what belongs together lies ahead and not
 * beside each other:
 *
 *       5 round room with the channel   6 vault of Grumm
 *       4 the long lane   7 hidden
 *   2 guard room   3 shooting range, one of the two
 *       1 racks, with the first cask
 *       0 stairs
 */
export function cellarPlan(rng: Rng): Plan {
  const rooms: Room[] = [];
  const passages: Passage[] = [];
  const add = (
    area: Area,
    kind: Room['kind'],
    about: {
      step: number;
      level: number;
      floor: number;
      theme?: Theme;
      fittings?: Fitting[];
    } & Partial<Room>,
  ) => rooms.push({ ...area, kind, ...about, fittings: about.fittings ?? [] });

  // 0. The stairs.
  add(circle(0, 0, ENTRY), 'entry', {
    step: 0,
    level: 0,
    floor: 0,
    fittings: [
      fit('stairs', 0, ENTRY - 1.6, 0, Math.PI),
      fit('barrel', -4.9, 2.9, 0.55, 1),
      fit('barrel', -5.4, 1.5, 0.55, 2),
      fit('crate', 5.1, 2.4, 0.55, 0.4),
    ],
  });

  // 1. Racks up to the roof, one cask and one plate. Nothing can go wrong here.
  const racks = { z: -ENTRY - LONG - 8, wide: 20, deep: 16 };
  const first = rng.pick([
    { cask: { x: -3.4, z: 1.6 }, plate: { x: 3.6, z: -1.2 } },
    { cask: { x: 3.2, z: 2 }, plate: { x: -2.8, z: -2 } },
    { cask: { x: 0, z: 1.4 }, plate: { x: 4.6, z: -2.2 } },
  ]);
  add(square(0, racks.z, racks.wide, racks.deep), 'puzzle', {
    step: 1,
    level: 0,
    floor: -1.6,
    theme: 'racks',
    casks: [{ x: first.cask.x, z: racks.z + first.cask.z }],
    plates: [{ x: first.plate.x, z: racks.z + first.plate.z }],
  });
  passages.push(corridor(0, 1, { x: 0, z: -ENTRY }, 'up', LONG));

  // 2 and 3. Two doors, and the signs above them tell who lives there.
  const top = racks.z - racks.deep / 2;
  const fight = { z: top - LONG - 10, wide: 20, deep: 20 };
  const swapped = rng.chance(0.5);
  const sideOf = (one: 'guard' | 'range') => ((one === 'guard') === swapped ? 12 : -12);
  const [guard, range] = [sideOf('guard'), sideOf('range')];
  add(square(guard, fight.z, fight.wide, fight.deep), 'room', {
    step: 2,
    level: 1,
    floor: -1.6,
    theme: 'guard',
    company: GUARDS,
    prize: 'coins',
    fittings: [
      pillar(guard - 5, fight.z),
      pillar(guard + 5, fight.z),
      fit('barrel', guard + Math.sign(guard) * 8.4, fight.z - 8.4, 0.55, 1),
      fit('crate', guard + Math.sign(guard) * 8.4, fight.z + 8.4, 0.55, 0.3),
      fit('crate', guard + Math.sign(guard) * 8.3, fight.z + 7, 0.55, 1.1),
    ],
  });
  add(square(range, fight.z, fight.wide, fight.deep), 'room', {
    step: 2,
    level: 1,
    floor: -1.6,
    theme: 'range',
    company: ARCHERS,
    prize: 'hearts',
    fittings: [
      // On the side away from both doors, and one can walk between them.
      ...[
        [0.5, 2.6],
        [3.4, 3.4],
        [5.8, -2.6],
        [2.2, -3],
      ].map(([x, z]) => fit('crate', range + Math.sign(range) * x!, fight.z + z!, 0.55, x)),
      fit('barrel', range + Math.sign(range) * 8.4, fight.z + 8.4, 0.55, 1),
    ],
  });
  for (const [to, x] of [
    [2, guard],
    [3, range],
  ] as const)
    // Close together, so that both signs are in one picture.
    passages.push({ ...corridor(1, to, { x: Math.sign(x) * 4, z: top }, 'up', LONG), isChoice: true });

  // 4. The lane, narrow and long. Casks lie ready at its foot, and the crowd comes from the other end.
  const lane = { z: fight.z - 10 - LONG - 18, wide: 12, deep: 36 };
  add(square(0, lane.z, lane.wide, lane.deep), 'room', {
    step: 3,
    level: 2,
    floor: -3.6,
    theme: 'lane',
    company: CROWD,
    casks: [
      { x: -3, z: lane.z + 9.6 },
      { x: 0, z: lane.z + 8.6 },
      { x: 3, z: lane.z + 9.6 },
      { x: 0, z: lane.z - 5 },
    ],
  });
  for (const [from, x] of [
    [2, guard],
    [3, range],
  ] as const)
    passages.push(corridor(from, 4, { x: Math.sign(x) * 4, z: fight.z - 10 }, 'up', LONG));

  // 5. One plate close by, and one behind a channel that only a rolling cask crosses.
  const ring = lane.z - lane.deep / 2 - LONG - CHANNEL;
  const [near, far] = rng.pick([
    [{ x: -5.6, z: 1.2 }, 1],
    [{ x: -4.6, z: 4.6 }, -1.6],
    [{ x: 4.8, z: 4.4 }, 2],
  ] as const);
  const walk = { ...circle(0, ring, CHANNEL), z0: ring - BANKS.near };
  add(circle(0, ring, CHANNEL), 'puzzle', {
    step: 4,
    level: 2,
    floor: -5.6,
    theme: 'channel',
    walk: [walk],
    casks: [
      { x: -2.2, z: ring + 1 },
      { x: 2, z: ring + 2.4 },
    ],
    plates: [
      { x: near.x, z: ring + near.z },
      { x: far, z: ring - 7 },
    ],
  });
  passages.push(corridor(4, 5, { x: 0, z: lane.z - lane.deep / 2 }, 'up', LONG));

  // 6. Grumm, between casks as large as houses.
  const vault = { x: CHANNEL + LONG + VAULT, z: ring };
  const turned = rng.range(-0.12, 0.12);
  add(circle(vault.x, vault.z, VAULT), 'throne', {
    step: 5,
    level: 3,
    floor: -8.4,
    theme: 'vault',
    casks: [
      { x: vault.x - VAULT + 5, z: vault.z - 3.6 },
      { x: vault.x - VAULT + 5, z: vault.z + 3.6 },
    ],
    fittings: [
      fit('chest', vault.x + VAULT - 2.6, vault.z, 1, -Math.PI / 2),
      ...[0.3, 0.7, 1.3, 1.7].map((part) => {
        const angle = part * Math.PI + turned;
        const at = { x: vault.x + Math.cos(angle) * 9, z: vault.z + Math.sin(angle) * 9 };
        return fit('tun', at.x, at.z, TUN.radius, Math.PI / 2 - angle);
      }),
    ],
  });
  passages.push(corridor(5, 6, { x: CHANNEL, z: ring }, 'right', LONG));

  // 7. Behind a crack at one end of the lane.
  const crack = { x: lane.wide / 2, z: lane.z - 4 };
  const nook = square(crack.x + CELL + 6, crack.z, 12, 12);
  add(nook, 'hidden', {
    step: 3,
    level: 2,
    floor: -3.6,
    fittings: [
      fit('crate', nook.x1 - 1.3, nook.z0 + 1.3, 0.55, 0.3),
      fit('barrel', nook.x1 - 1.4, nook.z1 - 1.4, 0.55, 1),
      fit('crate', nook.x0 + 1.4, nook.z1 - 1.3, 0.55, 1),
    ],
  });
  passages.push({ ...corridor(4, 7, crack, 'right', CELL), isCracked: true });

  const plan = { rooms, passages };
  return rng.chance(0.5) ? plan : mirror(plan);
}
/** Both sides of the channel, in paces from the middle of its room. */
export const BANKS = { near: 1.9, far: 4.6 } as const;

/** The closest of a few places. */
export const closest = <T extends Vec2>(list: readonly T[], to: Vec2): T | undefined =>
  [...list].sort((a, b) => distance(a, to) - distance(b, to))[0];
