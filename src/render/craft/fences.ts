import { Group } from 'three';
import { LIVESTOCK_IDS, type LivestockId } from '../../core/data';
import { bake, build, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { egg } from './barns';
import { block, shapes } from './block';

/** Parts of a fence, in a kind of its own for every animal. Rails come in three, so that no two look alike. */
export type PenLook =
  | `${LivestockId}Post`
  | `${LivestockId}Rail${0 | 1 | 2}`
  | `${LivestockId}Gate`
  | `${LivestockId}Leaf`
  | `nest${1 | 2 | 3}`;
export const NESTS = 3;
/** Where the leaf of a gate turns, from the middle of its side of the square, and how wide it is. */
export const HINGE = -0.62;
const LEAF = 1.2;
/** How high the posts are. Hens have low pickets, and cows the strongest rails. */
const HIGH = { hen: 0.62, sheep: 0.8, cow: 0.98 } as const satisfies Record<LivestockId, number>;
const RAILS = {
  hen: [0.2, 0.46],
  sheep: [0.28, 0.6],
  cow: [0.24, 0.52, 0.8],
} as const satisfies Record<LivestockId, readonly number[]>;
/** Side to side, and up and down: every rail lies a little different. */
const LEANS = [
  [0.014, -0.022, 0.01],
  [-0.02, 0.012, -0.016],
  [0.008, 0.02, -0.006],
] as const;

const { wood, woodEnd, post, barns } = palette;

const made = (fill: (g: Group) => void): readonly Part[] => {
  const g = new Group();
  fill(g);
  return bake(g);
};

function upright(g: Group, who: LivestockId, x: number, more = 0): void {
  const height = HIGH[who] + more;
  if (who === 'hen') {
    block(g, shapes.box, {
      color: barns.trim,
      at: [x, height / 2, 0],
      size: [0.15, height, 0.15],
      worn: 0.03,
    });
    block(g, shapes.box, {
      color: barns.white,
      at: [x, height + 0.03, 0],
      size: [0.2, 0.07, 0.2],
      worn: 0.025,
    });
    return;
  }
  const r = who === 'cow' ? 0.105 : 0.09;
  block(g, shapes.cylinder, {
    color: post,
    ends: woodEnd,
    at: [x, height / 2, 0],
    size: [r, height, r],
    worn: 0.025,
  });
}
function rails(g: Group, who: LivestockId, from: number, to: number, kind: number): void {
  const long = to - from;
  RAILS[who].forEach((y, i) => {
    const lean = (LEANS[kind]![i]! * 2) / long;
    block(g, shapes.box, {
      color: who === 'hen' ? barns.trim : wood[(i + kind) % wood.length]!,
      at: [(from + to) / 2, y, who === 'hen' ? -0.03 : i % 2 ? 0.03 : -0.03],
      size: [long, who === 'hen' ? 0.08 : who === 'cow' ? 0.15 : 0.12, 0.06],
      turn: [0, 0, who === 'hen' ? 0 : lean],
    });
  });
  if (who === 'hen') pickets(g, from, to, kind);
}
/** Upright boards with a point, each a little higher or lower. */
function pickets(g: Group, from: number, to: number, kind: number): void {
  const n = Math.max(1, Math.round((to - from) / 0.3) - 1);
  for (let i = 1; i <= n; i++) {
    const x = from + ((to - from) * i) / (n + 1);
    const height = 0.56 + ((i * 7 + kind * 5) % 4) * 0.018;
    block(g, shapes.box, {
      color: barns.white,
      at: [x, height / 2 + 0.05, 0.03],
      size: [0.14, height, 0.05],
    });
  }
}

/** The leaf of a gate, which hangs on its left side. */
function leaf(g: Group, who: LivestockId): void {
  const high = HIGH[who];
  const color = who === 'hen' ? barns.hen[0] : woodEnd;
  const [low, top] = [0.14, high - 0.06];
  for (const x of [0.07, LEAF - 0.07])
    block(g, shapes.box, {
      color,
      at: [x, (low + top) / 2, 0],
      size: [0.1, top - low + 0.08, 0.08],
      worn: 0.02,
    });
  for (const y of [low + 0.06, top - 0.04])
    block(g, shapes.box, { color, at: [LEAF / 2, y, 0], size: [LEAF - 0.1, 0.1, 0.06] });
  const [dx, dy] = [LEAF - 0.24, top - low - 0.14];
  block(g, shapes.box, {
    color,
    at: [LEAF / 2, (low + top) / 2, 0.01],
    size: [Math.hypot(dx, dy), 0.09, 0.05],
    turn: [0, 0, Math.atan2(dy, dx)],
  });
  // The latch.
  block(g, shapes.box, { color: barns.dark, at: [LEAF - 0.05, top - 0.14, 0.05], size: [0.16, 0.06, 0.05] });
}

/** Some straw with so many eggs in it. */
function nest(g: Group, n: number): void {
  const { shell } = palette.egg;
  block(g, shapes.ball, { color: barns.straw[1], at: [0, 0.03, 0], size: [0.34, 0.07, 0.3], fade: 0.2 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    block(g, shapes.box, {
      color: barns.straw[i % barns.straw.length]!,
      at: [Math.cos(a) * 0.27, 0.07, Math.sin(a) * 0.24],
      size: [0.24, 0.07, 0.07],
      turn: [0.2, -a + Math.PI / 2 + 0.3, (i % 2) * 0.2],
    });
  }
  const places = [
    [-0.08, 0.02, 0.3],
    [0.1, -0.03, -0.32],
    [0.02, 0.11, 0.05],
  ] as const;
  for (const [i, [x, z, lean]] of places.slice(0, n).entries())
    egg(g, shell[i]!, [x, 0.05, z], [0.1, i, lean], 0.56);
}

/** A corner of a pen with its gate, for the picture of it. */
export function penCorner(): Group {
  const g = new Group();
  const part = (turn: number, x: number, z: number, fill: (into: Group) => void) => {
    const side = new Group();
    fill(side);
    side.position.set(x, 0, z);
    side.rotation.y = turn;
    g.add(side);
  };
  part(Math.PI / 2, -1, 0, (side) => {
    upright(side, 'sheep', 1);
    rails(side, 'sheep', -1, 1, 1);
  });
  part(0, 0, -1, (side) => {
    upright(side, 'sheep', -1);
    upright(side, 'sheep', 1);
    rails(side, 'sheep', -1, 1, 0);
  });
  part(0, 0, 1, (side) => {
    for (const x of [-0.7, 0.7]) upright(side, 'sheep', x, 0.24);
    rails(side, 'sheep', -1, -0.7, 0);
  });
  part(0.75, HINGE, 1, (side) => leaf(side, 'sheep'));
  return build(bake(g));
}

export function penLooks(): [PenLook, readonly Part[]][] {
  return [
    ...LIVESTOCK_IDS.flatMap((who): [PenLook, readonly Part[]][] => [
      [`${who}Post`, made((g) => upright(g, who, 0))],
      ...([0, 1, 2] as const).map((kind): [PenLook, readonly Part[]] => [
        `${who}Rail${kind}`,
        made((g) => rails(g, who, -1, 1, kind)),
      ]),
      [
        `${who}Gate`,
        made((g) => {
          for (const side of [-1, 1]) {
            upright(g, who, side * 0.7, 0.24);
            const [a, b] = side < 0 ? [-1, -0.7] : [0.7, 1];
            rails(g, who, a, b, 0);
          }
        }),
      ],
      [`${who}Leaf`, made((g) => leaf(g, who))],
    ]),
    ...([1, 2, 3] as const).map((n): [PenLook, readonly Part[]] => [`nest${n}`, made((g) => nest(g, n))]),
  ];
}
