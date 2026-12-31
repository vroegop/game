import { ConeGeometry, Group } from 'three';
import type { PieceRole, StyleId } from '../../core/data';
import { bake, type Part } from '../engine/geometry';
import { palette } from '../palette';
import { block, faceted, shapes } from './block';
import { WALL_HEIGHT } from './timber';

/** Styles of a house that are not made of logs. */
export type MadeStyle = Exclude<StyleId, 'timber'>;

const HALF_DOOR = 0.64;
/** Floors are as thick as the wooden one of KayKit, because furniture stands on both. */
const FLOOR = 0.13;
const spike = faceted(new ConeGeometry(1, 1, 5));

/** Rows of blocks between two points along the wall. The joints of every other row lie elsewhere. */
function rows(g: Group, from: number, to: number, count: number, depth: number, colors: readonly string[]) {
  const height = WALL_HEIGHT / count;
  const width = to - from;
  for (let row = 0; row < count; row++) {
    const cuts = width < 1 ? [0, 1] : row % 2 ? [0, 0.2, 0.56, 0.84, 1] : [0, 0.36, 0.7, 1];
    for (let i = 1; i < cuts.length; i++) {
      const [a, b] = [from + width * cuts[i - 1]!, from + width * cuts[i]!];
      const n = row * 2 + i;
      block(g, shapes.box, {
        color: colors[n % colors.length]!,
        at: [(a + b) / 2, height * (row + 0.5), 0],
        size: [b - a - 0.03, height - 0.03, depth + (n % 3) * 0.035],
      });
    }
  }
  // Fills the joints.
  block(g, shapes.box, {
    color: colors[0]!,
    at: [(from + to) / 2, WALL_HEIGHT / 2, 0],
    size: [width, WALL_HEIGHT - 0.02, depth - 0.05],
    worn: 0,
  });
}
/** What stands at both ends of a wall, so that corners are closed. */
function pillars(g: Group, color: string, width: number, height: number, at = 1): void {
  for (const x of [-at, at])
    block(g, shapes.box, { color, at: [x, height / 2, 0], size: [width, height, width] });
}
const lintel = (g: Group, color: string, length: number, y: number, height: number, depth: number) =>
  block(g, shapes.box, { color, at: [0, y, 0], size: [length, height, depth] });
/** Slabs on a base that shows in the joints. */
function slabs(g: Group, base: string, colors: readonly string[], columns: number, lines: number): void {
  block(g, shapes.box, { color: base, at: [0, FLOOR * 0.4, 0], size: [2, FLOOR * 0.8, 2], worn: 0 });
  const [w, d] = [2 / columns, 2 / lines];
  for (let i = 0; i < columns * lines; i++) {
    const [column, line] = [i % columns, Math.floor(i / columns)];
    block(g, shapes.box, {
      color: colors[(column + line) % colors.length]!,
      at: [-1 + w * (column + 0.5), FLOOR / 2, -1 + d * (line + 0.5)],
      size: [w - 0.05, FLOOR, d - 0.05],
    });
  }
}

const { oak, willow, amberwood, stone, blossom, golden, ice, frostpine, starwood } = palette.styles;
const LOOKS: Record<MadeStyle, Record<PieceRole, (g: Group) => void>> = {
  // Dark beams with light plaster between them.
  oak: {
    wall(g) {
      block(g, shapes.box, { color: oak.plaster, at: [0, 1.2, 0], size: [2, 1.7, 0.18], worn: 0 });
      for (let i = 0; i < 2; i++)
        block(g, shapes.box, { color: oak.beam[i]!, at: [0, 0.15 + i * 0.27, 0], size: [2, 0.26, 0.3] });
      for (const side of [-1, 1])
        block(g, shapes.box, {
          color: oak.beam[1],
          at: [side * 0.5, 1.25, 0],
          size: [0.14, 1.5, 0.25],
          turn: [0, 0, side * 0.55],
        });
      block(g, shapes.box, { color: oak.beam[0], at: [0, 1.25, 0], size: [0.16, 1.5, 0.27] });
      lintel(g, oak.beam[0], 2, WALL_HEIGHT - 0.1, 0.2, 0.3);
      pillars(g, oak.beam[1], 0.3, WALL_HEIGHT + 0.12);
    },
    door(g) {
      pillars(g, oak.beam[1], 0.3, WALL_HEIGHT + 0.12);
      for (const x of [-0.75, 0.75])
        block(g, shapes.box, {
          color: oak.beam[0],
          at: [x, WALL_HEIGHT / 2, 0],
          size: [0.22, WALL_HEIGHT, 0.26],
        });
      lintel(g, oak.beam[0], 2.2, WALL_HEIGHT - 0.08, 0.24, 0.36);
      for (const side of [-1, 1])
        block(g, shapes.box, {
          color: oak.beam[1],
          at: [side * 0.48, WALL_HEIGHT - 0.34, 0],
          size: [0.12, 0.5, 0.2],
          turn: [0, 0, side * 0.8],
        });
    },
    floor: (g) => slabs(g, oak.beam[1], [oak.beam[0], oak.beam[2]], 1, 4),
  },
  // Branches, woven between thin posts.
  willow: {
    wall(g) {
      weave(g, -1, 1);
      lintel(g, willow.post, 2.1, WALL_HEIGHT - 0.05, 0.12, 0.26);
      pillars(g, willow.post, 0.22, WALL_HEIGHT + 0.14);
    },
    door(g) {
      for (const side of [-1, 1]) weave(g, side < 0 ? -1 : HALF_DOOR, side < 0 ? -HALF_DOOR : 1);
      pillars(g, willow.post, 0.22, WALL_HEIGHT + 0.14);
      pillars(g, willow.post, 0.12, WALL_HEIGHT, HALF_DOOR);
      lintel(g, willow.post, 2.1, WALL_HEIGHT - 0.05, 0.14, 0.28);
      lintel(g, willow.weave[1], 1.3, WALL_HEIGHT - 0.24, 0.2, 0.18);
    },
    floor: (g) => slabs(g, willow.post, willow.weave, 4, 4),
  },
  // Red boards that overlap, with white trim.
  amberwood: {
    wall(g) {
      boards(g, -1, 1);
      lintel(g, amberwood.trim, 2, WALL_HEIGHT - 0.07, 0.14, 0.3);
      lintel(g, amberwood.trim, 2, 0.07, 0.14, 0.34);
      pillars(g, amberwood.trim, 0.26, WALL_HEIGHT + 0.08);
    },
    door(g) {
      for (const side of [-1, 1]) boards(g, side < 0 ? -1 : HALF_DOOR, side < 0 ? -HALF_DOOR : 1);
      pillars(g, amberwood.trim, 0.26, WALL_HEIGHT + 0.08);
      pillars(g, amberwood.trim, 0.16, WALL_HEIGHT, HALF_DOOR);
      lintel(g, amberwood.trim, 1.9, WALL_HEIGHT - 0.1, 0.24, 0.34);
    },
    floor: (g) => slabs(g, amberwood.roof[1], [amberwood.board[0], amberwood.board[2]], 1, 5),
  },
  stone: {
    wall(g) {
      rows(g, -1, 1, 5, 0.34, stone.wall);
      pillars(g, stone.trim, 0.42, WALL_HEIGHT + 0.1);
    },
    door(g) {
      for (const side of [-1, 1])
        rows(g, side < 0 ? -1 : HALF_DOOR, side < 0 ? -HALF_DOOR : 1, 5, 0.36, stone.wall);
      pillars(g, stone.trim, 0.42, WALL_HEIGHT + 0.1);
      lintel(g, stone.trim, 1.7, WALL_HEIGHT - 0.1, 0.32, 0.48);
      block(g, shapes.box, {
        color: stone.wall[2],
        at: [0, WALL_HEIGHT - 0.08, 0],
        size: [0.34, 0.42, 0.56],
      });
    },
    floor: (g) => slabs(g, stone.trim, stone.wall, 2, 2),
  },
  blossom: {
    wall(g) {
      for (let i = 0; i < 3; i++)
        block(g, shapes.box, {
          color: blossom.plank[i % 2]!,
          at: [0, 0.16 + i * 0.29, 0],
          size: [2, 0.27, 0.26],
        });
      block(g, shapes.box, { color: blossom.wall, at: [0, 1.4, 0], size: [2, 1.1, 0.16], worn: 0 });
      for (const x of [-0.34, 0.34])
        block(g, shapes.box, { color: blossom.trim, at: [x, 1.4, 0], size: [0.09, 1.1, 0.22] });
      block(g, shapes.box, { color: blossom.trim, at: [0, 1.42, 0], size: [2, 0.09, 0.22] });
      for (const y of [0.92, WALL_HEIGHT - 0.06]) lintel(g, blossom.trim, 2, y, 0.13, 0.3);
      pillars(g, blossom.trim, 0.24, WALL_HEIGHT + 0.12);
      petals(g, 1);
    },
    door(g) {
      pillars(g, blossom.trim, 0.24, WALL_HEIGHT + 0.12);
      for (const x of [-0.7, 0.7])
        block(g, shapes.box, {
          color: blossom.plank[0],
          at: [x, WALL_HEIGHT / 2, 0],
          size: [0.2, WALL_HEIGHT, 0.26],
        });
      lintel(g, blossom.trim, 1.9, WALL_HEIGHT - 0.34, 0.12, 0.2);
      lintel(g, blossom.plank[0], 2.2, WALL_HEIGHT - 0.04, 0.18, 0.36);
      petals(g, 0.7);
    },
    floor: (g) => slabs(g, blossom.trim, blossom.plank, 1, 5),
  },
  golden: {
    wall(g) {
      rows(g, -1, 1, 4, 0.32, golden.wall);
      for (const y of [0.1, WALL_HEIGHT - 0.1]) lintel(g, golden.trim, 2, y, 0.2, 0.46);
      block(g, shapes.box, {
        color: golden.trim,
        at: [0, 1.05, 0],
        size: [0.36, 0.36, 0.46],
        turn: [0, 0, Math.PI / 4],
      });
      pillars(g, golden.wall[0], 0.4, WALL_HEIGHT + 0.06);
      balls(g);
    },
    door(g) {
      pillars(g, golden.wall[0], 0.4, WALL_HEIGHT + 0.06);
      for (const x of [-0.72, 0.72])
        block(g, shapes.cylinder, {
          color: golden.wall[2],
          at: [x, WALL_HEIGHT / 2, 0],
          size: [0.13, WALL_HEIGHT, 0.13],
        });
      lintel(g, golden.trim, 1.9, WALL_HEIGHT - 0.1, 0.22, 0.46);
      balls(g);
    },
    floor: (g) => slabs(g, golden.edge, [golden.wall[2], golden.trim], 2, 2),
  },
  ice: {
    wall(g) {
      rows(g, -1, 1, 3, 0.36, ice.wall);
      spikes(g);
    },
    door(g) {
      for (const side of [-1, 1])
        rows(g, side < 0 ? -1 : HALF_DOOR, side < 0 ? -HALF_DOOR : 1, 3, 0.38, ice.wall);
      lintel(g, ice.trim, 1.8, WALL_HEIGHT - 0.1, 0.24, 0.46);
      for (const [x, length] of [
        [-0.42, 0.26],
        [-0.16, 0.16],
        [0.2, 0.3],
        [0.46, 0.18],
      ] as const)
        block(g, spike, {
          color: ice.cap,
          at: [x, WALL_HEIGHT - 0.22 - length / 2, 0],
          size: [0.07, length, 0.07],
          turn: [Math.PI, 0, 0],
        });
      spikes(g);
    },
    floor: (g) => slabs(g, ice.trim, [ice.wall[2], ice.wall[0]], 2, 2),
  },
  // Round logs that stick out at the corners, with snow on top.
  frostpine: {
    wall(g) {
      logs(g, -1, 1);
      pillars(g, frostpine.trim, 0.3, WALL_HEIGHT);
      snow(g);
    },
    door(g) {
      for (const side of [-1, 1]) logs(g, side < 0 ? -1 : HALF_DOOR, side < 0 ? -HALF_DOOR : 1);
      pillars(g, frostpine.trim, 0.3, WALL_HEIGHT);
      pillars(g, frostpine.trim, 0.14, WALL_HEIGHT, HALF_DOOR);
      lintel(g, frostpine.log[1], 2, WALL_HEIGHT - 0.12, 0.24, 0.32);
      snow(g);
    },
    floor: (g) => slabs(g, frostpine.trim, [frostpine.log[0], frostpine.log[2]], 1, 4),
  },
  // Boards that stand upright, dark as the night, with stars of gold.
  starwood: {
    wall(g) {
      uprights(g, -1, 1);
      for (const y of [0.09, WALL_HEIGHT - 0.09]) lintel(g, starwood.trim, 2, y, 0.18, 0.32);
      pillars(g, starwood.trim, 0.28, WALL_HEIGHT + 0.06);
      stars(g);
    },
    door(g) {
      for (const side of [-1, 1]) uprights(g, side < 0 ? -1 : HALF_DOOR, side < 0 ? -HALF_DOOR : 1);
      pillars(g, starwood.trim, 0.28, WALL_HEIGHT + 0.06);
      pillars(g, starwood.trim, 0.14, WALL_HEIGHT, HALF_DOOR);
      lintel(g, starwood.trim, 1.9, WALL_HEIGHT - 0.12, 0.26, 0.34);
      star(g, 0, WALL_HEIGHT - 0.12, 0.13, 0.4);
      stars(g);
    },
    floor: (g) => slabs(g, starwood.trim, [starwood.board[0], starwood.board[2]], 5, 1),
  },
};
/** Strands between two points of a wall, that go in front of one stake and behind the next. */
function weave(g: Group, from: number, to: number): void {
  const width = to - from;
  const stakes = Math.max(1, Math.round(width / 0.4));
  const lines = 8;
  const height = (WALL_HEIGHT - 0.1) / lines;
  for (let i = 0; i < stakes; i++)
    block(g, shapes.box, {
      color: willow.post,
      at: [from + (width / stakes) * (i + 0.5), WALL_HEIGHT / 2, 0],
      size: [0.1, WALL_HEIGHT - 0.1, 0.23],
      worn: 0,
    });
  for (let line = 0; line < lines; line++) {
    const y = height * (line + 0.5);
    const color = willow.weave[line % 2]!;
    block(g, shapes.box, { color, at: [(from + to) / 2, y, 0], size: [width, height - 0.04, 0.17], worn: 0 });
    for (let i = line % 2; i < stakes; i += 2)
      block(g, shapes.box, {
        color,
        at: [from + (width / stakes) * (i + 0.5), y, 0],
        size: [0.26, height - 0.03, 0.29],
        worn: 0,
      });
  }
}
function boards(g: Group, from: number, to: number): void {
  const lines = 7;
  const height = WALL_HEIGHT / lines;
  for (let i = 0; i < lines; i++)
    block(g, shapes.box, {
      color: amberwood.board[i % 3]!,
      at: [(from + to) / 2, height * (i + 0.5), 0],
      size: [to - from, height - 0.02, 0.24 - (i % 2) * 0.05],
    });
}
/** A little cloud of blossom on top of the posts. */
function petals(g: Group, at: number): void {
  for (const x of [-at, at])
    blossom.petals.forEach((color, i) => {
      const angle = i * 2.1 + x;
      block(g, shapes.ball, {
        color,
        at: [x + Math.cos(angle) * 0.13, WALL_HEIGHT + 0.16 + (i % 2) * 0.09, Math.sin(angle) * 0.13],
        size: [0.13, 0.12, 0.13],
      });
    });
}
function balls(g: Group): void {
  for (const x of [-1, 1])
    block(g, shapes.ball, { color: golden.trim, at: [x, WALL_HEIGHT + 0.16, 0], size: [0.19, 0.19, 0.19] });
}
function spikes(g: Group): void {
  pillars(g, ice.trim, 0.4, WALL_HEIGHT);
  for (const x of [-1, 1])
    block(g, spike, {
      color: ice.cap,
      at: [x, WALL_HEIGHT + 0.22, 0],
      size: [0.2, 0.46, 0.2],
      turn: [0, x, 0],
    });
}
function logs(g: Group, from: number, to: number): void {
  const lines = 5;
  const height = WALL_HEIGHT / lines;
  for (let i = 0; i < lines; i++)
    block(g, shapes.cylinder, {
      color: frostpine.log[i % 3]!,
      at: [(from + to) / 2, height * (i + 0.5), 0],
      size: [height * 0.54, to - from, height * 0.54],
      turn: [0, 0, Math.PI / 2],
    });
}
function snow(g: Group): void {
  lintel(g, frostpine.snow, 2, WALL_HEIGHT + 0.03, 0.1, 0.36);
  for (const x of [-1, 1])
    block(g, shapes.ball, {
      color: frostpine.snow,
      at: [x, WALL_HEIGHT + 0.04, 0],
      size: [0.25, 0.15, 0.25],
    });
}
function uprights(g: Group, from: number, to: number): void {
  const count = Math.max(1, Math.round((to - from) / 0.29));
  const width = (to - from) / count;
  for (let i = 0; i < count; i++)
    block(g, shapes.box, {
      color: starwood.board[i % 3]!,
      at: [from + width * (i + 0.5), WALL_HEIGHT / 2, 0],
      size: [width - 0.02, WALL_HEIGHT - 0.04, 0.24 - (i % 2) * 0.05],
      worn: 0,
    });
}
/** Two squares on top of each other, seen from both sides of the wall. */
function star(g: Group, x: number, y: number, size: number, depth: number): void {
  for (const turn of [0, Math.PI / 4])
    block(g, shapes.box, {
      color: starwood.star,
      at: [x, y, 0],
      size: [size, size, depth + turn * 0.01],
      turn: [0, 0, turn],
    });
}
function stars(g: Group): void {
  for (const x of [-1, 1]) star(g, x, WALL_HEIGHT + 0.16, 0.2, 0.2);
}

const made = new Map<string, readonly Part[]>();
/** A wall, doorway or floor in one of the styles, two paces wide like the ones of wood. */
export function styled(style: MadeStyle, role: PieceRole): readonly Part[] {
  const key = style + role;
  let parts = made.get(key);
  if (!parts) {
    const group = new Group();
    LOOKS[style][role](group);
    parts = bake(group);
    made.set(key, parts);
  }
  return parts;
}
