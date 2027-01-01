import {
  BufferGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  type Group,
  LatheGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { IsleId } from '../../core/data';
import { Rng } from '../../core/rng';
import { palette } from '../palette';
import { block, faceted, shapes } from './block';
import { pole, pyre } from './ruins';

const TURN = Math.PI * 2;
const colors = palette.greatFire;
const { gold, steel, iron } = palette.blade;
type At = [number, number, number];
const ONE: At = [1, 1, 1];

/** What the Great Fires of the far islands get after their hearth, and what lies over their ruins. */
export const FAR_FIRES: Record<IsleId, (g: Group, step: number) => void> = {
  golden(g, step) {
    if (step < 1) sand(g);
    if (step >= 3) for (const a of SIDES) mast(g, a, step >= 6);
    if (step >= 4) sunBowl(g);
    if (step >= 5) pyre(g, palette.wood);
    if (step >= 6) pennants(g);
  },
  blossom(g, step) {
    if (step < 1) roots(g);
    if (step >= 3) for (const a of WINDS) gate(g, a);
    if (step >= 4) for (const a of SIDES) bough(g, a, step >= 6);
    if (step >= 5) {
      dish(g, iron);
      pyre(g, [palette.styles.blossom.plank[0], colors.bough[1], palette.styles.blossom.plank[1]]);
    }
  },
  frost(g, step) {
    if (step < 1) ice(g);
    if (step >= 3) crystals(g, step >= 6);
    if (step >= 4) crown(g);
    if (step >= 5) pyre(g, colors.frostWood);
  },
};
/** To the left and the right of the camera, so nothing tall stands between it and the flames. */
const SIDES = [0, 1, 2, 3].map((i) => (i / 4) * TURN);
/** Towards the camera and away from it. Only for what it can look through. */
const WINDS = SIDES.map((a) => a + Math.PI / 4);

/** A heap that lies over something, flat and round. */
function drift(g: Group, color: string, x: number, z: number, wide: number, high: number): void {
  block(g, shapes.ball, {
    color,
    at: [x, 0.02, z],
    size: [wide, high, wide * 0.86],
    turn: [0, x * 2, 0],
    fade: 0.06,
  });
}
/** A bent branch or rope that gets thinner. */
function bent(g: Group, color: string, points: readonly At[], radius: number, parts = 8): void {
  const line = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const tube = new TubeGeometry(line, parts, radius, 6);
  const position = tube.getAttribute('position');
  const spot = new Vector3();
  for (let i = 0; i < position.count; i++) {
    // Seven corners around every part of the tube.
    const k = Math.floor(i / 7) / parts;
    const middle = line.getPointAt(Math.min(1, k));
    spot
      .fromBufferAttribute(position, i)
      .sub(middle)
      .multiplyScalar(1 - k * 0.55)
      .add(middle);
    position.setXYZ(i, spot.x, spot.y, spot.z);
  }
  tube.computeVertexNormals();
  block(g, tube, { color, at: [0, 0, 0], size: ONE });
}
/** A rope that hangs through, with something at every step of it. */
function string(
  from: At,
  to: At,
  deep: number,
  n: number,
  hang: (at: At, i: number) => void,
  rope?: (points: At[]) => void,
): void {
  const at = (k: number): At => [
    from[0] + (to[0] - from[0]) * k,
    from[1] + (to[1] - from[1]) * k - Math.sin(k * Math.PI) * deep,
    from[2] + (to[2] - from[2]) * k,
  ];
  rope?.([at(0), at(0.25), at(0.5), at(0.75), at(1)]);
  for (let i = 1; i <= n; i++) hang(at(i / (n + 1)), i);
}

// ---------- The Sun Bowl ----------

const TO_MAST = 2.2;
const MAST_TOP = 5.1;

function sand(g: Group): void {
  const [light, dark] = colors.sand;
  drift(g, light, -0.5, -0.4, 1.75, 0.95);
  drift(g, dark, 1, 0.7, 1.25, 0.6);
  drift(g, light, -1, 1.2, 1.1, 0.5);
  drift(g, light, 1.3, -1.2, 0.95, 0.46);
}
/** A mast with a sail on the outside, which keeps the sand out. It opens when the fire burns. */
function mast(g: Group, a: number, isLit: boolean): void {
  const [x, z] = [Math.cos(a) * TO_MAST, Math.sin(a) * TO_MAST];
  block(g, shapes.cylinder, { color: colors.golden.stone[1], at: [x, 0.24, z], size: [0.36, 0.48, 0.36] });
  const lean = 1.06;
  pole(g, [x, 0.3, z], [x * lean, MAST_TOP, z * lean], 0.11, palette.wood[0]);
  for (const y of [1.1, 4.5])
    block(g, shapes.cylinder, {
      color: gold[1],
      at: [x * (1 + 0.06 * (y / MAST_TOP)), y, z * (1 + 0.06 * (y / MAST_TOP))],
      size: [0.16, 0.16, 0.16],
    });
  block(g, shapes.ball, { color: gold[0], at: [x * lean, MAST_TOP + 0.1, z * lean], size: [0.2, 0.2, 0.2] });
  // The yard lies along the edge, so that the sail shows its whole side.
  const [sx, sz] = [-Math.sin(a), Math.cos(a)];
  const along = (k: number, y: number, out = 0): At => [
    (x + Math.cos(a) * out) * lean + sx * k,
    y,
    (z + Math.sin(a) * out) * lean + sz * k,
  ];
  pole(g, along(-1.05, 4.25), along(1.05, 4.25), 0.07, palette.wood[1]);
  const foot = isLit ? 2.1 : 3.3;
  const wide = isLit ? 0.98 : 0.94;
  sail(g, (u, v) => {
    const belly = Math.sin(v * Math.PI) * (isLit ? 0.5 : 0.3) * (1 - Math.abs(u) * 0.4);
    return along(u * wide * (1 - v * 0.18), 4.22 - v * (4.22 - foot) + Math.abs(u) * v * 0.16, 0.1 + belly);
  });
}
/** A cloth with stripes that can be seen from both sides. `place` says where each corner goes. */
function sail(g: Group, place: (u: number, v: number) => At): void {
  const [across, down] = [5, 5];
  for (let stripe = 0; stripe < across; stripe++) {
    const points: number[] = [];
    for (let j = 0; j < down; j++) {
      const [u0, u1] = [(stripe / across) * 2 - 1, ((stripe + 1) / across) * 2 - 1];
      const [v0, v1] = [j / down, (j + 1) / down];
      const [p, q, r, s] = [place(u0, v0), place(u1, v0), place(u1, v1), place(u0, v1)];
      const back = [p, r, q, p, s, r].flatMap(([x, y, z]) => [x * 0.985, y, z * 0.985]);
      points.push(...p, ...q, ...r, ...p, ...r, ...s, ...back);
    }
    const cloth = new BufferGeometry();
    cloth.setAttribute('position', new Float32BufferAttribute(points, 3));
    cloth.computeVertexNormals();
    block(g, cloth, { color: colors.sail[stripe % 2]!, at: [0, 0, 0], size: ONE, fade: 0.05 });
  }
}
/** A wide golden bowl with rays all around, as children draw the sun. */
function sunBowl(g: Group): void {
  const line = [
    [0.5, 0.84],
    [1.05, 0.96],
    [1.5, 1.26],
    [1.74, 1.7],
    [1.6, 1.72],
    [1.34, 1.38],
    [0.9, 1.16],
    [0.01, 1.12],
  ].map(([x, y]) => new Vector2(x, y));
  block(g, new LatheGeometry(line, 22), { color: gold[0], at: [0, 0, 0], size: ONE });
  block(g, new TorusGeometry(1.68, 0.1, 6, 26).rotateX(Math.PI / 2), {
    color: gold[1],
    at: [0, 1.72, 0],
    size: ONE,
  });
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TURN;
    const long = i % 2 ? 0.44 : 0.74;
    block(g, faceted(new ConeGeometry(0.17, 1, 4)), {
      color: i % 2 ? gold[1] : gold[0],
      at: [Math.cos(a) * (1.72 + long * 0.36), 1.6 + long * 0.24, Math.sin(a) * (1.72 + long * 0.36)],
      size: [1, long, 0.7],
      turn: [0, -a, -0.95],
    });
  }
  coals(g);
}
function coals(g: Group): void {
  for (let i = 0; i < 6; i++)
    block(g, shapes.cylinder, {
      color: colors.coal,
      at: [Math.cos(i) * 0.4, 1.3, Math.sin(i) * 0.4],
      size: [0.12, 1.1, 0.12],
      turn: [Math.PI / 2 - 0.12, 0, i * 1.1],
    });
}
function pennants(g: Group): void {
  SIDES.forEach((a, side) => {
    const b = a + TURN / 4;
    const top = (k: number): At => [
      Math.cos(k) * TO_MAST * 1.05,
      MAST_TOP - 0.15,
      Math.sin(k) * TO_MAST * 1.05,
    ];
    string(
      top(a),
      top(b),
      0.5,
      7,
      ([x, y, z], i) =>
        block(g, new ConeGeometry(0.16, 0.36, 3), {
          color: colors.golden.cloths[(i + side) % 4]!,
          at: [x, y - 0.18, z],
          size: [1, 1, 0.2],
          turn: [Math.PI, a + TURN / 8, 0],
        }),
      (points) => bent(g, colors.rope, points, 0.025, 6),
    );
  });
}

// ---------- The Lantern Tree ----------

const TO_GATE = 2.15;

function roots(g: Group): void {
  const rng = new Rng(14);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TURN + rng.range(-0.2, 0.2);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const side = rng.range(-0.5, 0.5);
    const r = rng.range(1.9, 2.4);
    bent(
      g,
      rng.pick(colors.bough),
      [
        [c * 0.3, rng.range(0.9, 1.5), s * 0.3],
        [c * 1.1 - s * side, rng.range(0.7, 1.15), s * 1.1 + c * side],
        [c * 1.7, 0.45, s * 1.7],
        [c * r, 0, s * r],
      ],
      rng.range(0.13, 0.2),
    );
  }
  for (let i = 0; i < 8; i++) {
    const a = rng.range(0, TURN);
    const r = rng.range(0.4, 1.5);
    const size = rng.range(0.2, 0.34);
    block(g, shapes.ball, {
      color: palette.leaves[i % 2]!,
      at: [Math.cos(a) * r, 1.15 - r * 0.45, Math.sin(a) * r],
      size: [size, size * 0.6, size],
    });
  }
}
/** A red gate that somebody walks through on the way to the fire. */
function gate(g: Group, a: number): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const at = (k: number, y: number): At => [c * TO_GATE - s * k, y, s * TO_GATE + c * k];
  const [red, deep] = colors.gate;
  for (const side of [-0.72, 0.72]) {
    block(g, shapes.cylinder, {
      color: colors.blossom.stone[1],
      at: at(side, 0.14),
      size: [0.24, 0.28, 0.24],
    });
    pole(g, at(side, 0.2), at(side * 0.92, 2.5), 0.12, red);
  }
  const beam = (y: number, long: number, high: number, deepness: number, color: string, tilt = 0) => {
    for (const side of [-1, 1])
      block(g, shapes.box, {
        color,
        at: at((side * long) / 4, y + Math.abs(tilt) * long * 0.11),
        size: [long / 2 + 0.03, high, deepness],
        turn: [0, -a + Math.PI / 2, 0].map((t, i) => (i === 2 ? side * -tilt : t)) as At,
      });
  };
  beam(2, 1.74, 0.16, 0.13, deep);
  beam(2.5, 2.1, 0.17, 0.2, red, 0.1);
  beam(2.66, 2.36, 0.13, 0.32, colors.roof[0], 0.1);
  block(g, shapes.box, {
    color: gold[0],
    at: at(0, 2.25),
    size: [0.26, 0.34, 0.08],
    turn: [0, -a + Math.PI / 2, 0],
  });
}
/** One of four boughs around the fire, which together are the crown of a tree with the flames as its trunk. */
function bough(g: Group, a: number, isLit: boolean): void {
  const rng = new Rng(40 + Math.round(a * 10));
  const out = (r: number, y: number, side = 0): At => [Math.cos(a + side) * r, y, Math.sin(a + side) * r];
  const [dark, light] = colors.bough;
  bent(g, dark, [out(2, 0), out(1.86, 1.4), out(2.05, 3), out(2.75, 4.5), out(3.3, 5.1)], 0.19, 12);
  const tips: At[] = [out(3.3, 5.1)];
  for (const side of [-1, 1]) {
    bent(g, light, [out(2.02, 2.8), out(2.3, 3.8, side * 0.2), out(2.75, 4.5, side * 0.4)], 0.1, 7);
    tips.push(out(2.75, 4.5, side * 0.4));
  }
  for (const [x, y, z] of tips)
    for (let i = 0; i < 3; i++) {
      const size = rng.range(0.4, 0.5);
      block(g, shapes.ball, {
        color: rng.pick(colors.petals),
        at: [x + rng.range(-0.4, 0.4), y + rng.range(0.05, 0.4), z + rng.range(-0.4, 0.4)],
        size: [size, size * 0.72, size],
      });
    }
  for (const [i, [x, y, z]] of tips.entries()) {
    lantern(g, [x, y - 0.95, z], 0.3, i, isLit);
    block(g, shapes.cylinder, { color: colors.rope, at: [x, y - 0.35, z], size: [0.018, 0.6, 0.018] });
  }
  // A string of small ones to the next bough.
  string(
    out(2.55, 4.15),
    out(2.55, 4.15, TURN / 4),
    0.55,
    4,
    ([x, y, z], i) => lantern(g, [x, y - 0.16, z], 0.17, i + 1, isLit),
    (points) => bent(g, colors.rope, points, 0.025, 6),
  );
}
function lantern(g: Group, [x, y, z]: At, size: number, i: number, isLit: boolean): void {
  const paper = isLit ? colors.lanternLit : colors.lantern;
  block(g, shapes.ball, {
    color: paper[i % paper.length]!,
    at: [x, y, z],
    size: [size, size * 1.15, size],
    fade: isLit ? 0 : 0.12,
  });
  for (const side of [-1, 1])
    block(g, shapes.cylinder, {
      color: colors.gate[1],
      at: [x, y + side * size * 1.1, z],
      size: [size * 0.5, size * 0.3, size * 0.5],
      worn: 0,
    });
}
/** A plain bowl of iron on the hearth. */
function dish(g: Group, metal: readonly string[]): void {
  const line = [
    [0.6, 0.86],
    [1.1, 1],
    [1.46, 1.44],
    [1.34, 1.46],
    [0.9, 1.16],
    [0.01, 1.12],
  ].map(([x, y]) => new Vector2(x, y));
  block(g, new LatheGeometry(line, 18), { color: metal[1]!, at: [0, 0, 0], size: ONE });
  coals(g);
}

// ---------- The Ice Crown ----------

function ice(g: Group): void {
  const rng = new Rng(9);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TURN * 2.4;
    const r = 0.25 + (i / 11) * 1.55;
    const high = rng.range(1.1, 1.9) * (1.25 - r * 0.38);
    shard(
      g,
      [Math.cos(a) * r, 0, Math.sin(a) * r],
      high,
      rng.range(0.3, 0.46),
      a,
      rng.range(0.05, 0.3),
      rng.pick(colors.ice),
    );
  }
  drift(g, colors.snow, 1, 1, 1.05, 0.42);
  drift(g, colors.snow, -1.3, 0.7, 0.9, 0.36);
  drift(g, colors.snow, 0.4, -1.5, 1, 0.4);
}
/** A crystal with a point, that leans away from the fire. */
function shard(
  g: Group,
  [x, y, z]: At,
  high: number,
  wide: number,
  a: number,
  lean: number,
  color: string,
  tip = palette.crystalTip,
): void {
  const body = high * 0.68;
  const up = (k: number): At => [
    x + Math.cos(a) * Math.sin(lean) * k,
    y + Math.cos(lean) * k,
    z + Math.sin(a) * Math.sin(lean) * k,
  ];
  // Turned around the axis that lies across the way out.
  const turn: At = [Math.sin(a) * lean, 0, -Math.cos(a) * lean];
  block(g, faceted(new CylinderGeometry(wide, wide * 0.8, 1, 6)), {
    color,
    at: up(body / 2),
    size: [1, body, 1],
    turn,
  });
  block(g, faceted(new ConeGeometry(wide, 1, 6)), {
    color: tip,
    at: up(body + (high - body) / 2),
    size: [1, high - body, 1],
    turn,
  });
}
function crystals(g: Group, isLit: boolean): void {
  const rng = new Rng(77);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TURN + 0.13;
    const tall = i % 2 ? 1.7 : i % 4 ? 2.6 : 3.3;
    const color = isLit ? colors.ice[i % 2 ? 2 : 0] : colors.ice[i % 2 ? 1 : 0];
    shard(
      g,
      [Math.cos(a) * 1.95, 0, Math.sin(a) * 1.95],
      tall,
      i % 2 ? 0.24 : 0.32,
      a,
      rng.range(0.16, 0.24),
      color,
    );
    if (i % 3) continue;
    shard(g, [Math.cos(a + 0.2) * 2.25, 0, Math.sin(a + 0.2) * 2.25], 0.8, 0.18, a + 0.2, 0.5, colors.ice[2]);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TURN + 0.5;
    drift(g, colors.snow, Math.cos(a) * 2.25, Math.sin(a) * 2.25, 0.5, 0.2);
  }
}
/** A crown of froststeel with golden points, as wide as the hearth. */
function crown(g: Group): void {
  const line = [
    [1.32, 0.9],
    [1.5, 0.92],
    [1.62, 1.72],
    [1.5, 1.74],
    [1.32, 0.9],
  ].map(([x, y]) => new Vector2(x, y));
  block(g, new LatheGeometry(line, 20), { color: steel[0], at: [0, 0, 0], size: ONE });
  for (const [y, r] of [
    [1, 1.54],
    [1.7, 1.63],
  ] as const)
    block(g, new TorusGeometry(r, 0.07, 6, 24).rotateX(Math.PI / 2), {
      color: gold[0],
      at: [0, y, 0],
      size: ONE,
    });
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * TURN;
    const high = i % 2 ? 0.6 : 0.95;
    const at = (r: number, y: number): At => [Math.cos(a) * r, y, Math.sin(a) * r];
    block(g, faceted(new ConeGeometry(0.3, 1, 4)), {
      color: steel[0],
      at: at(1.64, 1.68 + high / 2),
      size: [0.45, high, 1],
      turn: [0, -a, -0.08],
    });
    block(g, shapes.ball, { color: gold[0], at: at(1.7, 1.76 + high), size: [0.12, 0.12, 0.12] });
    block(g, faceted(shapes.ball), {
      color: i % 2 ? palette.gem : colors.ice[0],
      at: at(1.62, 1.35),
      size: [0.13, 0.16, 0.13],
    });
  }
  coals(g);
}
