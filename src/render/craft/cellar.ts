import { BufferAttribute, BufferGeometry, Color, Group } from 'three';
import { CASK, TUN } from '../../core/data';
import { Rng } from '../../core/rng';
import { bake, type Part } from '../engine/geometry';
import { paint } from '../engine/paint';
import { palette } from '../palette';
import { block, faceted, shapes, type Triple } from './block';
import { ConeGeometry, Mesh } from 'three';

/** What only the Rattling Cellar has. Casks of every size, and what holds them. */
export type CellarThing =
  | ('cask' | 'tun' | 'tunFoot' | 'rack' | 'great' | 'colossus')
  | ('lantern' | 'plate' | 'plateRing' | 'ramp' | 'step' | 'rib')
  | ('signGuard' | 'signRange' | 'shield' | 'target' | 'crack');

/** Triangles that know their color. Every one looks in its own way, as planks do. */
export class Shape {
  private readonly corners: number[] = [];
  private readonly colors: number[] = [];
  quad(a: Triple, b: Triple, c: Triple, d: Triple, color: Color): void {
    this.fan([a, b, c, d], color);
  }
  /** Any flat shape without dents, its corners against the clock. */
  fan(points: readonly Triple[], color: Color): void {
    for (let i = 1; i < points.length - 1; i++)
      for (const p of [points[0]!, points[i]!, points[i + 1]!]) {
        this.corners.push(...p);
        this.colors.push(color.r, color.g, color.b);
      }
  }
  done(): BufferGeometry {
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array(this.corners), 3));
    shape.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 3));
    shape.computeVertexNormals();
    return shape;
  }
}
export const shaded = (color: string, by: number) => new Color(color).multiplyScalar(by);

/** How wide a barrel is from one end to the other. */
const BULGE = [
  [-0.5, 0.82],
  [-0.27, 0.95],
  [0, 1],
  [0.27, 0.95],
  [0.5, 0.82],
] as const;
const bulgeAt = (t: number) => 1 - 0.72 * t * t;

interface Barrel {
  r: number;
  long: number;
  planks: number;
  /** Only the half that looks to +z and the end there, for one that lies in a wall. */
  end?: boolean;
  /** One hoop is enough for a small one in a rack. */
  plain?: boolean;
}
/** A barrel that lies along z, around its middle. */
function barrel({ r, long, planks, end: isEnd = false, plain = false }: Barrel): BufferGeometry {
  const shape = new Shape();
  const [light, dark, iron] = palette.barrelWood;
  const rng = new Rng(planks);
  const spot = (i: number, t: number, by = 1): Triple => {
    const a = (i / planks) * Math.PI * 2;
    const wide = r * bulgeAt(t) * by;
    return [Math.cos(a) * wide, Math.sin(a) * wide, t * long];
  };
  const bands = (plain ? [0.45] : isEnd ? [0.33, 0.47] : [-0.47, -0.25, 0.25, 0.47]) as readonly number[];
  for (let i = 0; i < planks; i++) {
    const color = shaded(i % 2 ? light : dark, rng.range(0.92, 1.12));
    for (let k = isEnd ? 2 : 0; k < 4; k++) {
      const [from, to] = [BULGE[k]![0], BULGE[k + 1]![0]];
      shape.quad(spot(i, from), spot(i + 1, from), spot(i + 1, to), spot(i, to), color);
    }
    const metal = shaded(iron, 1);
    for (const t of bands) {
      const [a, b] = [t - 0.035, t + 0.035];
      shape.quad(spot(i, a, 1.035), spot(i + 1, a, 1.035), spot(i + 1, b, 1.035), spot(i, b, 1.035), metal);
      // Its edge that looks to the end.
      const at = t > 0 ? b : a;
      const [p, q] = t > 0 ? [i, i + 1] : [i + 1, i];
      shape.quad(spot(p, at, 1.035), spot(q, at, 1.035), spot(q, at, 0.96), spot(p, at, 0.96), metal);
    }
  }
  // The ends lie a little inside, with a rim around them.
  for (const side of isEnd ? [1] : [1, -1]) {
    const rim = side * 0.5;
    const inside = side * 0.45;
    for (let i = 0; i < planks; i++) {
      const [p, q] = side > 0 ? [i, i + 1] : [i + 1, i];
      const edge = shaded(light, 1.25);
      shape.quad(spot(p, rim), spot(q, rim), spot(q, rim, 0.88), spot(p, rim, 0.88), edge);
      shape.quad(
        spot(p, rim, 0.88),
        spot(q, rim, 0.88),
        spot(q, inside, 0.88),
        spot(p, inside, 0.88),
        shaded(dark, 0.6),
      );
    }
    // Planks from the top to the bottom.
    const wide = r * bulgeAt(0.45) * 0.88;
    const count = Math.max(5, Math.round(planks / 2.6));
    for (let i = 0; i < count; i++) {
      const [x0, x1] = [(i / count) * 2 - 1, ((i + 1) / count) * 2 - 1].map((x) => x * wide) as [
        number,
        number,
      ];
      const high = (x: number) => Math.sqrt(Math.max(0, wide * wide - x * x));
      const z = inside * long;
      const middle = (x0 + x1) / 2;
      const points: Triple[] = [
        [x0, -high(x0), z],
        [middle, -high(middle), z],
        [x1, -high(x1), z],
        [x1, high(x1), z],
        [middle, high(middle), z],
        [x0, high(x0), z],
      ];
      shape.fan(side > 0 ? points : points.reverse(), shaded(i % 2 ? light : dark, rng.range(1, 1.2)));
    }
  }
  return shape.done();
}
export function put(
  group: Group,
  shape: BufferGeometry,
  at: Triple = [0, 0, 0],
  turn: Triple = [0, 0, 0],
): void {
  const mesh = new Mesh(shape, paint);
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}
/** A beam across an end, so that it does not look like a wheel. */
function batten(g: Group, [x, y, z]: Triple, r: number): void {
  const at = [x, y, z] as const;
  block(g, shapes.box, { color: palette.barrelWood[1], at, size: [r * 1.5, r * 0.2, 0.1] });
}
function tap(g: Group, [x, y, z]: Triple, size: number): void {
  const color = palette.gold;
  const round = shapes.cylinder;
  block(g, round, {
    color,
    at: [x, y, z + 0.16 * size],
    size: [0.07, 0.4, 0.07].map((s) => s * size) as [number, number, number],
    turn: [Math.PI / 2, 0, 0],
  });
  block(g, shapes.box, {
    color,
    at: [x, y + 0.13 * size, z + 0.24 * size],
    size: [0.26 * size, 0.07 * size, 0.08 * size],
  });
  block(g, round, {
    color,
    at: [x, y - 0.1 * size, z + 0.34 * size],
    size: [0.06 * size, 0.2 * size, 0.06 * size],
  });
}

/** Four barrels that lie in a frame, as large as a wall. */
function rack(): readonly Part[] {
  const g = new Group();
  const [wood, ,] = palette.crateWood;
  const end = barrel({ r: 0.9, long: 1.5, planks: 11, end: true, plain: true });
  for (const [x, y] of [
    [-0.96, 1.14],
    [0.96, 1.14],
    [-0.96, 3.06],
    [0.96, 3.06],
  ] as const) {
    put(g, end, [x, y, -0.25], [0, 0, x * 0.3]);
    batten(g, [x, y, 0.46], 0.9);
  }
  tap(g, [-0.96, 0.62, 0.45], 0.9);
  tap(g, [0.96, 2.54, 0.45], 0.9);
  block(g, shapes.box, { color: palette.dark, at: [0, 2, -0.3], size: [3.96, 4, 0.3], worn: 0, fade: 0 });
  for (const x of [-1.94, 1.94]) block(g, shapes.box, { color: wood, at: [x, 2, 0.1], size: [0.24, 4, 0.9] });
  for (const y of [0.1, 2.08, 3.95])
    block(g, shapes.box, { color: palette.crateWood[1], at: [0, y, 0.12], size: [4, 0.22, 1] });
  return bake(g);
}
/** One barrel as large as a wall. */
function great(stone: string): readonly Part[] {
  const g = new Group();
  put(g, barrel({ r: 1.78, long: 2.2, planks: 18, end: true }), [0, 2.05, -0.35]);
  batten(g, [0, 2.05, 0.68], 1.78);
  tap(g, [0, 1.1, 0.62], 1.5);
  const color = `#${shaded(stone, 0.55).getHexString()}`;
  block(g, shapes.box, { color, at: [0, 2, -0.3], size: [4, 4, 0.4], worn: 0 });
  for (const x of [-1.86, 1.86])
    block(g, shapes.box, { color: stone, at: [x, 2, 0.05], size: [0.34, 4, 0.9] });
  for (const y of [0.14, 3.88])
    block(g, shapes.box, { color: stone, at: [0, y, 0.1], size: [4, 0.28, 1.05] });
  return bake(g);
}
/** The pride of the cellar, above the chest of Grumm. It is as high as a house, and somebody carved a face in it. */
const COLOSSUS = 5.4;
function colossus(): readonly Part[] {
  const g = new Group();
  put(g, barrel({ r: COLOSSUS, long: 4, planks: 36, end: true }), [0, COLOSSUS, -1]);
  const [light, dark] = palette.hallBones;
  const face = 0.86;
  const at = (x: number, y: number, z: number): Triple => [x, COLOSSUS + y, face + z];
  block(g, shapes.ball, { color: light, at: at(0, 0.7, 0), size: [2.1, 1.9, 0.5] });
  block(g, shapes.box, { color: light, at: at(0, -1.15, 0), size: [2, 1.1, 0.6] });
  for (const x of [-0.6, 0, 0.6])
    block(g, shapes.box, { color: palette.dark, at: at(x, -1.35, 0.28), size: [0.1, 0.7, 0.1], worn: 0 });
  for (const x of [-0.85, 0.85]) {
    block(g, shapes.ball, { color: palette.dark, at: at(x, 0.5, 0.35), size: [0.6, 0.62, 0.25], fade: 0 });
    block(g, shapes.ball, { color: palette.wayOn, at: at(x, 0.5, 0.52), size: [0.2, 0.24, 0.12], fade: 0 });
  }
  block(g, spike, { color: palette.dark, at: at(0, -0.25, 0.42), size: [0.22, 0.45, 0.12], fade: 0 });
  for (const side of [-1, 1])
    block(g, shapes.cylinder, {
      color: dark,
      at: at(0, -2.55, -0.02),
      size: [0.2, 4.6, 0.2],
      turn: [0, 0, side * 1.15],
    });
  tap(g, [0, 0.9, 0.9], 3);
  return bake(g);
}
const spike = faceted(new ConeGeometry(1, 1, 4));

/** It hangs from a chain that goes up into the dark. */
function lantern([fire, glow]: readonly [string, string]): readonly Part[] {
  const g = new Group();
  const [dark, light] = palette.hallBars;
  for (let i = 0; i < 9; i++)
    block(g, shapes.box, {
      color: i % 2 ? dark : light,
      at: [0, 1.1 + i * 0.42, 0],
      size: i % 2 ? [0.14, 0.44, 0.05] : [0.05, 0.44, 0.14],
      worn: 0,
    });
  block(g, shapes.box, { color: glow, at: [0, 0.35, 0], size: [0.5, 0.62, 0.5], fade: 0, worn: 0.05 });
  block(g, shapes.box, { color: fire, at: [0, 0.25, 0], size: [0.54, 0.3, 0.54], fade: 0, worn: 0 });
  for (const x of [-0.29, 0.29])
    for (const z of [-0.29, 0.29])
      block(g, shapes.box, { color: dark, at: [x, 0.35, z], size: [0.08, 0.74, 0.08], worn: 0 });
  block(g, spike, { color: light, at: [0, 0.9, 0], size: [0.56, 0.38, 0.56], turn: [0, Math.PI / 4, 0] });
  block(g, shapes.box, { color: light, at: [0, -0.03, 0], size: [0.72, 0.1, 0.72] });
  return bake(g);
}

/** A stone ring in the floor, and what sinks in it. It has to be seen from across the room. */
function plateRing(stone: string): readonly Part[] {
  const g = new Group();
  const count = 10;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    block(g, shapes.box, {
      color: `#${shaded(stone, i % 2 ? 1.25 : 1.1).getHexString()}`,
      at: [Math.cos(a) * 1.12, 0.05, Math.sin(a) * 1.12],
      size: [0.34, 0.2, 0.68],
      turn: [0, -a, 0],
    });
  }
  return bake(g);
}
function plate(): readonly Part[] {
  const g = new Group();
  const [dark, light] = palette.hallBars;
  const disc = (color: string, r: number, y: number, high: number) =>
    block(g, shapes.cylinder, { color, at: [0, y, 0], size: [r, high, r] });
  disc(dark, 0.94, 0.05, 0.14);
  disc(palette.gold, 0.74, 0.1, 0.1);
  disc(light, 0.58, 0.13, 0.08);
  // The end of a barrel, so nobody has to ask what belongs there.
  for (const x of [-0.24, 0, 0.24])
    block(g, shapes.box, {
      color: palette.barrelWood[x ? 0 : 1],
      at: [x, 0.19, 0],
      size: [0.22, 0.06, x ? 0.62 : 0.86],
      worn: 0,
    });
  block(g, shapes.box, { color: palette.gold, at: [0, 0.22, 0], size: [0.74, 0.05, 0.12], worn: 0 });
  return bake(g);
}
/** Planks up to the edge of the channel. A cask that is fast enough flies from here. */
function ramp(): readonly Part[] {
  const g = new Group();
  for (let i = 0; i < 4; i++)
    block(g, shapes.box, {
      color: palette.crateWood[i % 2]!,
      at: [0.55, 0.17, (i - 1.5) * 0.48],
      size: [1.5, 0.1, 0.45],
      turn: [0, 0, 0.2],
    });
  for (const z of [-0.8, 0.8])
    block(g, shapes.box, { color: palette.barrelWood[1], at: [1.12, 0.12, z], size: [0.22, 0.34, 0.16] });
  return bake(g);
}

/** A target with an arrow in it, for a place where archers live. */
export const targetSign = (red: string): readonly Part[] =>
  sign((g) => {
    rings(g, 0.72, 0.1, red);
    dart(g, [0.1, 0.05, 0.25], 0.7);
  });
/** A board on two chains. `thing` is drawn on it. */
export function sign(thing: (g: Group) => void): readonly Part[] {
  const g = new Group();
  const [wood, light] = palette.crateWood;
  block(g, shapes.box, { color: light, at: [0, 0, 0], size: [1.9, 1.75, 0.14] });
  for (const y of [-0.82, 0.82])
    block(g, shapes.box, { color: wood, at: [0, y, 0.05], size: [2.05, 0.18, 0.2] });
  for (const x of [-0.95, 0.95])
    block(g, shapes.box, { color: wood, at: [x, 0, 0.05], size: [0.18, 1.8, 0.2] });
  for (const x of [-0.7, 0.7])
    block(g, shapes.box, { color: palette.hallBars[1], at: [x, 1.2, 0], size: [0.08, 0.7, 0.08], worn: 0 });
  thing(g);
  return bake(g);
}
export function roundShield(g: Group, r: number, z: number, [cloth, trim]: readonly [string, string]): void {
  const flat = [Math.PI / 2, 0, 0] as const;
  const disc = (color: string, wide: number, at: number, high: number) =>
    block(g, shapes.cylinder, { color, at: [0, 0, z + at], size: [wide, high, wide], turn: flat });
  disc(palette.hallBars[1], r, 0, 0.1);
  disc(cloth, r * 0.86, 0.04, 0.1);
  block(g, shapes.box, { color: trim, at: [0, 0, z + 0.1], size: [r * 0.24, r * 1.66, 0.05], worn: 0 });
  block(g, shapes.box, { color: trim, at: [0, 0, z + 0.1], size: [r * 1.66, r * 0.24, 0.05], worn: 0 });
  block(g, shapes.ball, { color: palette.hallBars[1], at: [0, 0, z + 0.1], size: [r * 0.3, r * 0.3, 0.16] });
}
function rings(g: Group, r: number, z: number, red: string): void {
  const colors = [red, palette.hallBones[0], red, palette.hallBones[0], palette.gold];
  colors.forEach((color, i) =>
    block(g, shapes.cylinder, {
      color,
      at: [0, 0, z + i * 0.03],
      size: [r * (1 - i * 0.21), 0.08, r * (1 - i * 0.21)],
      turn: [Math.PI / 2, 0, 0],
      worn: 0,
    }),
  );
}
function dart(g: Group, [x, y, z]: Triple, long = 0.9): void {
  const turn = [Math.PI / 2 - 0.25, 0, 0.2] as const;
  block(g, shapes.cylinder, {
    color: palette.barrelWood[1],
    at: [x, y + 0.1, z + long / 2],
    size: [0.045, long, 0.045],
    turn,
  });
  block(g, shapes.box, {
    color: palette.hallBones[0],
    at: [x - 0.08, y + 0.2, z + long * 0.9],
    size: [0.2, 0.05, 0.2],
    worn: 0,
  });
}
export function target(red: string): readonly Part[] {
  const g = new Group();
  const wood = palette.crateWood[0];
  const butt = new Group();
  rings(butt, 1.15, 0.5, red);
  for (const at of [
    [0.35, 0.3, 0.6],
    [-0.25, -0.35, 0.6],
    [0.1, 0.05, 0.6],
  ] as const)
    dart(butt, at);
  butt.position.y = 1.75;
  g.add(butt);
  for (const x of [-0.8, 0.8])
    block(g, shapes.box, {
      color: wood,
      at: [x, 1.1, 0.35],
      size: [0.17, 2.3, 0.17],
      turn: [0, 0, x * -0.18],
    });
  return bake(g);
}

/** It goes up from a wall and leans over the hall, so that one feels the roof without seeing it. */
function rib(stone: string): readonly Part[] {
  const g = new Group();
  const count = 6;
  for (let i = 0; i < count; i++) {
    const [a, b] = [i / count, (i + 1) / count].map((k) => [(k * Math.PI) / 2.3]) as [[number], [number]];
    const at = ([angle]: readonly [number]) => [7 * (1 - Math.cos(angle)), 8.5 * Math.sin(angle)] as const;
    const [[z0, y0], [z1, y1]] = [at(a), at(b)];
    block(g, shapes.box, {
      color: `#${shaded(stone, 0.95 - i * 0.09).getHexString()}`,
      at: [0, (y0 + y1) / 2, 0.3 + (z0 + z1) / 2],
      size: [0.95, Math.hypot(y1 - y0, z1 - z0) + 0.2, 0.95],
      turn: [Math.atan2(z1 - z0, y1 - y0), 0, 0],
    });
  }
  return bake(g);
}

/** Stones that somebody piled up in a door. What is behind them shines through. */
function crack(stone: string): readonly Part[] {
  const g = new Group();
  const rng = new Rng(8);
  block(g, shapes.box, {
    color: palette.wayOn,
    at: [0, 1.3, -0.16],
    size: [1.7, 2.3, 0.05],
    worn: 0,
    fade: 0,
  });
  const rows = 6;
  for (let row = 0; row < rows; row++) {
    const y = ((row + 0.5) / rows) * 2.66;
    let x = -1.02;
    while (x < 0.98) {
      const wide = Math.min(rng.range(0.42, 0.85), 1.04 - x);
      block(g, shapes.box, {
        color: `#${shaded(stone, rng.range(0.85, 1.25)).getHexString()}`,
        at: [x + wide / 2, y, rng.range(0, 0.1)],
        size: [wide - 0.06, 0.39, 0.44],
        turn: [0, rng.range(-0.09, 0.09), rng.range(-0.07, 0.07)],
      });
      x += wide;
    }
  }
  return bake(g);
}

/** Everything that only the cellar has, in the colors of its hall. */
export function cellarParts(): ReadonlyMap<CellarThing, readonly Part[]> {
  const { stone, floor, flame, cloth } = palette.halls.cellar;
  const alone = (shape: BufferGeometry, turn: Triple = [0, 0, 0], at: Triple = [0, 0, 0]) => {
    const g = new Group();
    put(g, shape, at, turn);
    return bake(g);
  };
  const [light, dark] = palette.crateWood;
  const foot = new Group();
  const ring = 8;
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2;
    block(foot, shapes.box, {
      color: i % 2 ? light : dark,
      at: [Math.cos(a) * TUN.radius * 0.95, 0.12, Math.sin(a) * TUN.radius * 0.95],
      size: [0.4, 0.3, TUN.radius * 0.8],
      turn: [0, -a, 0],
    });
  }
  const step = new Group();
  block(step, shapes.box, { color: floor, at: [0, -0.24, 0], size: [3.5, 0.5, 0.56] });
  // A light edge, so that somebody who looks down the stairs can count them.
  block(step, shapes.box, {
    color: `#${shaded(floor, 1.25).getHexString()}`,
    at: [0, 0, 0.24],
    size: [3.5, 0.06, 0.13],
    worn: 0,
  });
  return new Map<CellarThing, readonly Part[]>([
    // Along x, so that it rolls around that.
    ['cask', alone(barrel({ r: CASK.radius, long: 1.62, planks: 12 }), [0, Math.PI / 2, 0])],
    ['tun', alone(barrel({ r: TUN.radius, long: 4.4, planks: 20 }), [-Math.PI / 2, 0, 0], [0, 2.35, 0])],
    ['tunFoot', bake(foot)],
    ['rack', rack()],
    ['great', great(stone)],
    ['colossus', colossus()],
    ['lantern', lantern(flame)],
    ['plate', plate()],
    ['plateRing', plateRing(stone)],
    ['ramp', ramp()],
    ['step', bake(step)],
    ['rib', rib(stone)],
    ['signGuard', sign((g) => roundShield(g, 0.72, 0.12, cloth))],
    ['signRange', targetSign(cloth[0])],
    [
      'shield',
      bake(
        (() => {
          const g = new Group();
          roundShield(g, 0.95, 0, cloth);
          return g;
        })(),
      ),
    ],
    ['target', target(cloth[0])],
    ['crack', crack(stone)],
  ]);
}

// ---------- Floors of round rooms ----------

interface Paving {
  /** Paces from the middle to its edge. */
  r: number;
  /** A channel from one side to the other, as a range of x. */
  gap?: readonly [from: number, to: number];
  /** A star in the middle, as large as this. */
  star?: number;
  hall?: 'cellar' | 'chapel';
}
const DEEP = 1.5;
type Flat = readonly [x: number, z: number];
/** What is left of a flat shape on one side of a line along z. */
function cutAt(points: readonly Flat[], line: number, keep: 1 | -1): Flat[] {
  const out: Flat[] = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!;
    const [inA, inB] = [(a[0] - line) * keep >= 0, (b[0] - line) * keep >= 0];
    if (inA) out.push(a);
    if (inA !== inB) out.push([line, a[1] + ((line - a[0]) / (b[0] - a[0])) * (b[1] - a[1])]);
  });
  return out;
}
/** Lays flat stones in a shape. Each one has a worn edge that is darker than its top. */
const layer =
  (shape: Shape, joint: Color, gap?: Paving['gap']) =>
  (points: readonly Flat[], color: Color): void => {
    for (const part of gap ? [cutAt(points, gap[0], -1), cutAt(points, gap[1], 1)] : [points]) {
      if (part.length < 3) continue;
      const mx = part.reduce((sum, [x]) => sum + x, 0) / part.length;
      const mz = part.reduce((sum, [, z]) => sum + z, 0) / part.length;
      // A stone has a worn edge, darker than its top.
      const top = part.map(([x, z]): Triple => {
        const d = Math.hypot(x - mx, z - mz) || 1;
        const k = 1 - 0.07 / d;
        return [mx + (x - mx) * k, 0, mz + (z - mz) * k];
      });
      const low = part.map(([x, z]): Triple => [x, -0.07, z]);
      shape.fan(top, color);
      part.forEach((_, i) => {
        const j = (i + 1) % part.length;
        shape.quad(top[i]!, low[i]!, low[j]!, top[j]!, joint);
      });
    }
  };
/** Stones in rings around the middle of a round room, and the channel through it. */
export function paving({ r, gap, star = 0, hall = 'cellar' }: Paving): readonly Part[] {
  const { floor, stone } = palette.halls[hall];
  const shape = new Shape();
  const rng = new Rng(Math.round(r * 10));
  const joint = shaded(floor, 0.45);
  const lay = layer(shape, joint, gap);
  const rings = Math.ceil(r / 1.55);
  const wide = r / rings;
  for (let ring = 0; ring < rings; ring++) {
    const [inner, outer] = [ring * wide, (ring + 1) * wide];
    const count = ring ? Math.max(8, Math.round(((inner + outer) * Math.PI) / 2.3 / 4) * 4) : 1;
    const shift = ring % 2 ? 0.5 : 0;
    // Every third ring has the color of the walls, so that the floor leads to its middle.
    const isBand = ring === rings - 1 || (ring % 4 === 2 && ring > 1);
    for (let i = 0; i < count; i++) {
      const color = shaded(isBand ? stone : floor, rng.range(0.82, 1.08) * (isBand ? 0.95 : 1));
      if (!ring) {
        lay(
          Array.from({ length: 12 }, (_, k): Flat => [
            Math.cos((-k * Math.PI) / 6) * outer,
            Math.sin((-k * Math.PI) / 6) * outer,
          ]),
          color,
        );
        continue;
      }
      const [a, b] = [i, i + 1].map((k) => ((k + shift) / count) * Math.PI * 2) as [number, number];
      const middle = (a + b) / 2;
      const at = (angle: number, far: number): Flat => [Math.cos(angle) * far, Math.sin(angle) * far];
      lay([at(a, outer), at(a, inner), at(b, inner), at(b, outer), at(middle, outer)], color);
    }
  }
  const g = new Group();
  if (gap) {
    // Both sides of the channel, and the water in it.
    const [from, to] = gap;
    const sides = shaded(stone, 0.7);
    const long = Math.ceil(r);
    for (let z = -long; z < long; z += 2) {
      const tone = sides.clone().multiplyScalar(rng.range(0.85, 1.15));
      shape.quad([from, -0.07, z + 2], [from, -DEEP, z + 2], [from, -DEEP, z], [from, -0.07, z], tone);
      shape.quad([to, -0.07, z], [to, -DEEP, z], [to, -DEEP, z + 2], [to, -0.07, z + 2], tone);
    }
    const water = new Color(palette.hallWater);
    const surface = (x0: number, x1: number, color: Color) =>
      shape.quad([x0, -0.75, -r], [x0, -0.75, r], [x1, -0.75, r], [x1, -0.75, -r], color);
    // Lighter where it touches the stones.
    surface(from, from + 0.16, water.clone().multiplyScalar(2.6));
    surface(from + 0.16, from + 0.55, water.clone().multiplyScalar(1.5));
    surface(from + 0.55, to - 0.55, water);
    surface(to - 0.55, to - 0.16, water.clone().multiplyScalar(1.5));
    surface(to - 0.16, to, water.clone().multiplyScalar(2.6));
  }
  if (star) {
    // Never red, because that is where a blow falls.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const tip = i % 2 ? star * 0.62 : star;
      const side = 0.2;
      const color = shaded(i % 2 ? floor : palette.gold, i % 2 ? 1.3 : 0.78);
      const at = (angle: number, far: number): Triple => [
        Math.cos(angle) * far,
        0.012,
        Math.sin(angle) * far,
      ];
      shape.fan([at(a, tip), at(a - side, star * 0.34), at(a + side, star * 0.34)], color);
    }
  }
  put(g, shape.done());
  return bake(g);
}

/** What the floor of a room with corners shows. */
export type FloorLook = 'plain' | 'square' | 'lanes' | 'rails';
/** Large stones in rows, with an edge in the color of the walls all around. */
export function slabs(wide: number, deep: number, look: FloorLook): readonly Part[] {
  const { floor, stone } = palette.halls.cellar;
  const shape = new Shape();
  const rng = new Rng(Math.round(wide * 7 + deep * 3 + look.length));
  const lay = layer(shape, shaded(floor, 0.45));
  const [w, d] = [wide / 2, deep / 2];
  const tile = (x0: number, z0: number, x1: number, z1: number, color: Color) =>
    lay(
      [
        [x0, z0],
        [x0, z1],
        [x1, z1],
        [x1, z0],
      ],
      color,
    );
  const edge = 1.4;
  const inEdge = () => shaded(stone, rng.range(0.8, 1.02));
  const across = Math.round(wide / 2);
  for (let i = 0; i < across; i++) {
    const [x0, x1] = [-w + i * 2, -w + (i + 1) * 2];
    tile(x0, -d, x1, -d + edge, inEdge());
    tile(x0, d - edge, x1, d, inEdge());
  }
  const down = Math.round((deep - edge * 2) / 2.2);
  const long = (deep - edge * 2) / down;
  for (let i = 0; i < down; i++) {
    const [z0, z1] = [-d + edge + i * long, -d + edge + (i + 1) * long];
    tile(-w, z0, -w + edge, z1, inEdge());
    tile(w - edge, z0, w, z1, inEdge());
  }
  /** Rows of stones from one corner to the other. */
  const rows = (x0: number, z0: number, x1: number, z1: number, colorAt: (x: number, z: number) => Color) => {
    const count = Math.max(1, Math.round((z1 - z0) / 1.5));
    const high = (z1 - z0) / count;
    for (let row = 0; row < count; row++) {
      const top = z0 + row * high;
      let x = x0;
      let size = row % 2 ? 1 : 2;
      while (x < x1 - 0.01) {
        const to = x1 - x - size < 0.7 ? x1 : x + size;
        tile(x, top, to, top + high, colorAt((x + to) / 2, top + high / 2));
        x = to;
        size = 2;
      }
    }
  };
  const usual = () => shaded(floor, rng.range(0.82, 1.08));
  const [right, bottom] = [w - edge, d - edge];
  if (look === 'square') {
    // A ring where the guards train, and a lighter floor inside.
    const [ring, inner] = [5.6, 4.4];
    rows(-right, -bottom, right, -ring, usual);
    rows(-right, ring, right, bottom, usual);
    rows(-right, -ring, -ring, ring, usual);
    rows(ring, -ring, right, ring, usual);
    for (let i = 0; i < 5; i++) {
      const [from, to] = [-ring + i * 2 * ((ring + inner) / 10), -ring + (i + 1) * 2 * ((ring + inner) / 10)];
      tile(from, -ring, to, -inner, inEdge());
      tile(-to, inner, -from, ring, inEdge());
      tile(-ring, -to, -inner, -from, inEdge());
      tile(inner, from, ring, to, inEdge());
    }
    rows(-inner, -inner, inner, inner, () => shaded(floor, rng.range(1.08, 1.26)));
  } else
    rows(-right, -bottom, right, bottom, (x, z) => {
      const isLane = look === 'lanes' && Math.abs(((x + 40) % 6) - 4) < 0.8;
      const isRail = look === 'rails' && Math.abs(Math.abs(z) - 2.2) < 0.7;
      return isLane ? shaded(floor, rng.range(1.15, 1.35)) : isRail ? inEdge() : usual();
    });
  const g = new Group();
  put(g, shape.done());
  return bake(g);
}
