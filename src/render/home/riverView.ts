import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshLambertMaterial,
  ShaderMaterial,
  LatheGeometry,
  Vector2,
} from 'three';
import type { Coast } from '../../core/home/coast';
import { FORD_LENGTH, type River, type RiverPoint } from '../../core/home/river';
import { Rng } from '../../core/rng';
import { block, faceted, shapes } from '../craft/block';
import { lilyPad, rosette } from '../craft/leaves';
import { shaderTime } from '../engine/frame';
import { bake, build, type Part } from '../engine/geometry';
import { landHeight, NOISE } from '../engine/land';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

const WATER = -0.24;
const BED = -0.62;
/** Under the surface of the sea, where the river ends. */
const SEA = -0.6;

/** The river: banks, water that streams, flat stones to cross on, and lilies. */
export class RiverView implements View {
  private readonly meshes: Mesh[];

  constructor(stage: Stage, island: Coast, river: River) {
    const sections = [...source(river.points[0]!), ...river.points];
    const inland = ({ x, z }: RiverPoint) => island.inland(x, z);
    const shown = sections.filter((p) => inland(p) > -4);

    const banks = new Mesh(
      bankShape(island, river, shown),
      new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }),
    );
    banks.receiveShadow = true;
    const level = (p: RiverPoint) =>
      WATER + (SEA - WATER) * Math.min(1, Math.max(0, (4.5 - inland(p)) / 4.5));
    const water = new Mesh(waterShape(island, river, shown, level), stream(stage));
    this.meshes = [banks, water];

    // Before the ripples of the fish.
    water.renderOrder = -1;
    stage.root.add(banks, water);
    const rng = new Rng(21);
    // One mesh per ford, so that only what is in view gets drawn.
    for (const ford of river.fords) stage.root.add(build(stones(river, ford, rng)));
    stage.root.add(build(lilies(river, rng), false));
  }
  dispose(): void {
    for (const { geometry, material } of this.meshes) {
      geometry.dispose();
      (material as ShaderMaterial).dispose();
    }
  }
}

/** The river starts as a round pool. */
function source(first: RiverPoint): RiverPoint[] {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (i / 6) * (Math.PI / 2);
    const back = Math.cos(angle) * first.half;
    return {
      ...first,
      x: first.x - Math.sin(first.heading) * back,
      z: first.z - Math.cos(first.heading) * back,
      half: Math.sin(angle) * first.half,
      along: -back,
    };
  });
}

/** Triangles between rows of the same number of points. */
function ribbon(rows: number, perRow: number): number[] {
  const index: number[] = [];
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < perRow - 1; j++) {
      const a = i * perRow + j;
      const b = a + perRow;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  return index;
}

function bankShape(island: Coast, river: River, sections: readonly RiverPoint[]): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const [dry, wet] = palette.river.bank.map((c) => new Color(c)) as [Color, Color];
  const index: number[] = [];
  for (const side of [1, -1]) {
    const start = positions.length / 3;
    for (const p of sections) {
      const top = river.bank(p, side, 0.05);
      const foot = river.bank(p, side, -Math.min(0.28, p.half));
      const height = landHeight(island, top.x, top.z);
      positions.push(top.x, height - 0.012, top.z, foot.x, Math.min(BED, height - 0.3), foot.z);
      colors.push(...dry.toArray(), ...wet.toArray());
    }
    for (const i of ribbon(sections.length, 2)) index.push(start + i);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const ACROSS = [-1, 0, 1];
function waterShape(
  island: Coast,
  river: River,
  sections: readonly RiverPoint[],
  level: (p: RiverPoint) => number,
): BufferGeometry {
  const positions: number[] = [];
  const flow: number[] = [];
  const inland: number[] = [];
  const crossing = (p: RiverPoint) =>
    Math.max(0, ...river.fords.map((f) => 1 - Math.max(0, Math.abs(f.along - p.along) - 1.2) / 1.6));
  for (const p of sections)
    for (const across of ACROSS) {
      const { x, z } = river.bank(p, across, across ? 0.04 : -p.half);
      positions.push(x, level(p), z);
      flow.push(across * p.half, p.along, p.half, crossing(p));
      inland.push(island.inland(p.x, p.z));
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('flow', new Float32BufferAttribute(flow, 4));
  geometry.setAttribute('inland', new Float32BufferAttribute(inland, 1));
  geometry.setIndex(ribbon(sections.length, ACROSS.length));
  return geometry;
}

function stream(stage: Stage): ShaderMaterial {
  const { shallow, deep, foam } = palette.river;
  return new ShaderMaterial({
    side: DoubleSide,
    transparent: true,
    uniforms: {
      ...stage.land?.uniforms,
      uTime: shaderTime,
      shallow: { value: new Color(shallow) },
      deep: { value: new Color(deep) },
      foam: { value: new Color(foam) },
    },
    vertexShader: `
      attribute vec4 flow;
      attribute float inland;
      varying float vEnd;
      varying vec4 vFlow;
      varying float vFar;
      void main() {
        vFlow = flow;
        // It runs out into the sea without a border.
        vEnd = smoothstep(.8, 5.5, inland);
        vec4 p = modelViewMatrix * vec4(position, 1.);
        vFar = -p.z;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 light, shallow, deep, foam, fogColor;
      uniform vec2 fogRange;
      varying vec4 vFlow;
      varying float vFar;
      varying float vEnd;
      ${NOISE}
      void main() {
        float shore = vFlow.z - abs(vFlow.x), ford = vFlow.w;
        vec2 p = vec2(vFlow.x, vFlow.y - uTime * 1.1);
        float slow = noise(vec2(p.x * 1.1, p.y * .45)), fast = noise(vec2(p.x * 3.2, p.y * .8 - uTime * .5));
        float depth = smoothstep(.1, 1.3, shore + (slow - .5) * .5) * (1. - .75 * ford);
        vec3 c = mix(shallow, deep, depth);
        c += foam * .13 * smoothstep(.62, .78, fast * .7 + slow * .35);
        float edge = 1. - smoothstep(.05, .16, shore - .12 * fast);
        float ripples = ford * smoothstep(.6, .72, noise(vec2(vFlow.x * 2.6, vFlow.y * 2.6 - uTime * 1.6)));
        c = mix(c, foam, max(edge * .8, ripples * .55)) * light;
        gl_FragColor = vec4(mix(c, fogColor, smoothstep(fogRange.x, fogRange.y, vFar)), vEnd);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Flat stones, close enough together to walk over. */
function stones(river: River, ford: RiverPoint, rng: Rng): Part[] {
  const group = new Group();
  const rows = Math.round(FORD_LENGTH / 0.72);
  const lanes = Math.ceil((ford.half * 2 + 0.5) / 0.74);
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < lanes; j++) {
      const along = ford.along + (i - (rows - 1) / 2) * 0.72 + rng.range(-0.1, 0.1) + (j % 2 ? 0.3 : 0);
      const p = river.points.reduce((a, b) =>
        Math.abs(b.along - along) < Math.abs(a.along - along) ? b : a,
      );
      const across = (j - (lanes - 1) / 2) * 0.74 + rng.range(-0.08, 0.08);
      const { x, z } = river.bank(p, 1, across - p.half);
      const size = rng.range(0.3, 0.4);
      const d = along - p.along;
      block(group, steppingStone, {
        color: rng.pick(palette.stone),
        at: [x + Math.sin(p.heading) * d, -0.24 + rng.range(-0.03, 0.02), z + Math.cos(p.heading) * d],
        size: [size, 0.5, size * rng.range(0.8, 1)],
        turn: [rng.range(-0.05, 0.05), rng.range(0, 3), rng.range(-0.05, 0.05)],
      });
    }
  return bake(group);
}

/** Worn at the top, and cut off below, where nobody sees it. */
const steppingStone = faceted(
  new LatheGeometry(
    [
      [1, -0.5],
      [0.96, 0.36],
      [0.8, 0.5],
      [0, 0.52],
    ].map(([x, y]) => new Vector2(x, y)),
    8,
  ),
);
function lilies(river: River, rng: Rng): Part[] {
  const group = new Group();
  const [dark, light] = palette.river.lily;
  for (let i = 0; i < 44; i++) {
    const p = rng.pick(river.points.slice(6, -24));
    if (river.fords.some((f) => Math.abs(f.along - p.along) < FORD_LENGTH)) continue;
    const { x, z } = river.bank(p, rng.chance(0.5) ? 1 : -1, -rng.range(0.35, 0.6));
    const size = rng.range(0.16, 0.27);
    block(group, lilyPad, {
      color: i % 2 ? dark : light,
      at: [x, WATER + 0.02, z],
      size: [size, size, size],
      turn: [0, i * 2.4, 0],
    });
    if (i % 4 !== 0) continue;
    // Two rings of petals, one inside the other.
    for (const [up, wide, high] of [
      [0.03, 0.13, 0.13],
      [0.06, 0.085, 0.3],
    ] as const)
      block(group, rosette, {
        color: palette.river.blossom,
        at: [x, WATER + up, z],
        size: [wide, high, wide],
        turn: [0, up * 21, 0],
        fade: 0,
      });
    block(group, shapes.ball, {
      color: palette.flowerHeart,
      at: [x, WATER + 0.09, z],
      size: [0.032, 0.03, 0.032],
    });
  }
  return bake(group);
}
