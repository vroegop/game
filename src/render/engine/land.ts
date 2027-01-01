import {
  BufferGeometry,
  CircleGeometry,
  Color,
  DataTexture,
  DataUtils,
  Float32BufferAttribute,
  Group,
  HalfFloatType,
  LinearFilter,
  Mesh,
  MeshLambertMaterial,
  RedFormat,
  RGBAFormat,
  ShaderMaterial,
  Vector2,
  Vector4,
} from 'three';
import type { Coast } from '../../core/home/coast';
import type { Area, Relief } from '../../core/home/relief';
import type { River } from '../../core/home/river';
import { carve, type Corner } from './carve';
import { palette } from '../palette';
import type { Vec2 } from '../../core/math';
import { upClose } from './detail';
import { shaderStorm, shaderTime } from './frame';

export const NOISE = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(
      mix(hash(i), hash(i + vec2(1., 0.)), f.x),
      mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x),
      f.y
    );
  }`;

export interface LandColors {
  grass: readonly [string, string];
  dry: string;
  sand: string;
}
interface SeaColors {
  shallow: string;
  deep: string;
  foam: string;
}

/** Height of the ground by paces from the water, on a beach that is one pace wide. */
const SLOPE: readonly (readonly [inland: number, height: number])[] = [
  [-3.8, -2.5],
  [-1.35, -0.85],
  [0, -0.36],
  [0.4, -0.16],
  [0.75, -0.05],
  [0.93, 0],
];
/** Height of the land. */
export function landHeight(island: Coast, x: number, z: number): number {
  const inland = island.inland(x, z);
  const at = inland > 0 ? inland / island.beach : inland;
  const i = SLOPE.findIndex(([d]) => d >= at);
  if (i < 1) return i ? 0 : SLOPE[0]![1];
  const [[a, low], [b, high]] = [SLOPE[i - 1]!, SLOPE[i]!];
  return low + ((high - low) * (at - a)) / (b - a);
}

/** The land is made in squares of this size, and only around what is in view. */
const TILE = 48;
/** The furthest that something in a square lies from its middle. */
const CORNER = TILE * Math.SQRT1_2;
/** This many squares beyond the picture are made ahead of time, and further away than this they go. */
const AHEAD = 1;
const KEPT = 4;
/** Milliseconds of a frame that go to squares that nobody sees yet. */
const SPARE = 1.5;
const CELL = 2;
/** Cells on the beach are split into this many, each way. */
const FINER = 3;
const FINE = CELL / FINER;
/** This far from the grass there is nothing but sand. */
const SANDY = 1.6;
/** The land goes on this far under water. */
const UNDER = -4.6;

/** The colors of the grass at a place. */
export type Meadow = (x: number, z: number) => LandColors;

/** Works in small steps, so that it fits between two frames. */
function* tile(
  island: Coast,
  left: number,
  top: number,
  meadow: Meadow,
  river?: River,
  relief?: Relief,
): Generator<void, BufferGeometry | null> {
  if (island.atMost(left + TILE / 2, top + TILE / 2) + CORNER < UNDER) return null;
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const known = new Map<number, number>();
  const color = new Color();
  const other = new Color();
  const patches = (x: number, z: number, f: number) =>
    Math.sin(x * f + 2 * Math.sin(z * f * 0.6 + island.seed)) * Math.cos(z * f * 0.9 + island.seed * 2);
  /** Counted in fine steps from the corner of the tile. */
  const vertex = (i: number, j: number): number => {
    const key = i * 1000 + j;
    const before = known.get(key);
    if (before !== undefined) return before;
    const [x, z] = [left + i * FINE, top + j * FINE];
    // Sand hides the color of the grass, and a coast has many corners.
    if (island.inland(x, z) > island.beach - SANDY) {
      const { grass, dry } = meadow(x, z);
      color.set(grass[0]).lerp(other.set(grass[1]), 0.5 + 0.5 * patches(x, z, 0.3));
      const worn = patches(x + 9, z - 4, 0.17);
      if (worn > 0.35) color.lerp(other.set(dry), Math.min(1, (worn - 0.35) * 2) * 0.6);
    }
    const n = positions.length / 3;
    positions.push(x, landHeight(island, x, z) + (relief?.height(x, z) ?? 0), z);
    colors.push(color.r, color.g, color.b);
    known.set(key, n);
    return n;
  };
  const cells = TILE / CELL;
  for (let i = 0; i < cells; i++) {
    yield;
    for (let j = 0; j < cells; j++) {
      const corners = [0, 1, 2, 3].map((k) =>
        island.inland(left + (i + (k & 1)) * CELL, top + (j + (k >> 1)) * CELL),
      );
      if (corners.every((d) => d < UNDER)) continue;
      const step = corners.some((d) => d < island.beach + 1) ? 1 : FINER;
      for (let u = i * FINER; u < (i + 1) * FINER; u += step)
        for (let v = j * FINER; v < (j + 1) * FINER; v += step) {
          const [a, b] = [vertex(u, v), vertex(u + step, v)];
          const [c, d] = [vertex(u, v + step), vertex(u + step, v + step)];
          index.push(a, c, b, b, c, d);
        }
    }
  }
  if (!index.length) return null;
  yield;
  if (river && river.edge(left + TILE / 2, top + TILE / 2) < TILE) {
    const corner = (i: number): Corner => ({
      at: [positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!],
      color: [colors[i * 3]!, colors[i * 3 + 1]!, colors[i * 3 + 2]!],
    });
    const { sand, dry } = meadow(left + TILE / 2, top + TILE / 2);
    const cut = carve(index, corner, river, new Color(sand).lerp(other.set(dry), 0.35));
    index.length = 0;
    for (const i of cut.kept) index.push(i);
    for (const { at, color } of cut.added) {
      index.push(positions.length / 3);
      positions.push(...at);
      colors.push(...color);
    }
  }
  if (!index.length) return null;
  yield;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(slopes(island, positions, relief), 3));
  geometry.setIndex(index);
  return geometry;
}
/** Seen from above, the light on a hill tells its shape. This makes it as clear as on a steeper one. */
const SHADED = 1.5;
/** Measured on the land itself, so that light runs on from one tile to the next. */
function slopes(island: Coast, positions: ArrayLike<number>, relief?: Relief): number[] {
  const normals: number[] = [];
  const e = 0.3;
  for (let i = 0; i < positions.length; i += 3) {
    const [x, z] = [positions[i]!, positions[i + 2]!];
    let [dx, dz] = [0, 0];
    if (island.inland(x, z) <= island.beach + e) {
      dx = (landHeight(island, x + e, z) - landHeight(island, x - e, z)) / (2 * e);
      dz = (landHeight(island, x, z + e) - landHeight(island, x, z - e)) / (2 * e);
    } else if (relief) [dx, dz] = relief.slope(x, z).map((v) => v * SHADED) as [number, number];
    const length = Math.hypot(dx, dz, 1);
    normals.push(-dx / length, 1 / length, -dz / length);
  }
  return normals;
}

/** Paces per dot of the picture with the distance to the coast, and of the one that shows how worn the ground is. */
const COAST_DOT = 1;
const DOT = 0.5;
/** Dots in a square that is looked at as a whole first. */
const BLOCK = 8;
const DEEPEST = -17;
const INNERMOST = 9;
/** Paces of sea around an island that the picture shows. */
const AROUND = 20;
/** How far from the end of the river its water can be sea. */
const MOUTH = 34;
interface CoastPicture {
  picture: DataTexture;
  /** Corner and size of the part of the world that it shows. */
  area: Vector4;
}
/** The distance to the closest coast as a picture, so the water and the beach know where they are. */
function coastPicture(islands: readonly Coast[], river?: River): CoastPicture {
  const mouth = river?.points.at(-1);
  const left = Math.min(...islands.map(({ box }) => box.left)) - AROUND;
  const top = Math.min(...islands.map(({ box }) => box.top)) - AROUND;
  const size = Math.max(
    ...islands.map(({ box }) => box.right + AROUND - left),
    ...islands.map(({ box }) => box.bottom + AROUND - top),
  );
  const blocks = Math.ceil(size / COAST_DOT / BLOCK);
  const dots = blocks * BLOCK;
  const values = new Float32Array(dots * dots).fill(DEEPEST);
  const reach = (BLOCK * COAST_DOT) / 2;
  // Room for the melted corners of a coast, which are steeper than one pace per pace.
  const far = reach * Math.SQRT2 * 1.4;
  for (const island of islands) {
    const { box } = island;
    const from = (at: number) => Math.max(0, Math.floor((at - AROUND) / COAST_DOT / BLOCK));
    const to = (at: number) => Math.min(blocks, Math.ceil((at + AROUND) / COAST_DOT / BLOCK));
    for (let v = from(box.top - top); v < to(box.bottom - top); v++)
      for (let u = from(box.left - left); u < to(box.right - left); u++) {
        const [cx, cz] = [left + (2 * u + 1) * reach, top + (2 * v + 1) * reach];
        const middle = island.inland(cx, cz);
        // Most of the world lies far from every coast.
        if (middle < DEEPEST - far) continue;
        const first = v * BLOCK * dots + u * BLOCK;
        if (middle > INNERMOST + far) {
          for (let j = 0; j < BLOCK; j++) values.fill(INNERMOST, first + j * dots, first + j * dots + BLOCK);
          continue;
        }
        for (let j = 0; j < BLOCK; j++)
          for (let i = 0; i < BLOCK; i++) {
            const [x, z] = [cx - reach + (i + 0.5) * COAST_DOT, cz - reach + (j + 0.5) * COAST_DOT];
            let d = island.inland(x, z);
            // Where the river comes out, the sea runs a little way into it.
            if (river && mouth && d < 11 && Math.hypot(mouth.x - x, mouth.z - z) < MOUTH)
              d = Math.min(d, river.edge(x, z) + Math.max(0, d - 6) * 2);
            const at = first + j * dots + i;
            if (d > values[at]!) values[at] = Math.min(INNERMOST, d);
          }
      }
  }
  const data = Uint16Array.from(values, (value) => DataUtils.toHalfFloat(value));
  const picture = new DataTexture(data, dots, dots, RedFormat, HalfFloatType);
  picture.minFilter = picture.magFilter = LinearFilter;
  picture.needsUpdate = true;
  return { picture, area: new Vector4(left, top, dots * COAST_DOT, dots * COAST_DOT) };
}

/** Dots along each side of the picture of the ground, and how far its middle may be off before it moves. */
const WORN_DOTS = 512;
const WORN_HALF = (WORN_DOTS * DOT) / 2;
const MOVES = 40;
/** Bare, shaded, and how far a hole is away. */
const DOT_PARTS = 4;
/** Paces around the edge of a hole in which the picture knows how far it is. */
const EDGE = 2;

/**
 * How bare and how shaded the ground is, as a picture that can change while playing. It only shows the ground
 * around the camera. Whoever paints it calls `follow`, and paints everything again when that says so.
 */
export class Wear {
  readonly picture: DataTexture;
  private readonly data: Uint8Array;
  private base: Uint8Array | null = null;
  private readonly dots = WORN_DOTS;
  /** Corner and size of the part of the world that it shows. */
  readonly area = new Vector4(-WORN_HALF, -WORN_HALF, WORN_HALF * 2, WORN_HALF * 2);

  constructor() {
    this.data = new Uint8Array(this.dots ** 2 * DOT_PARTS);
    this.picture = new DataTexture(this.data, this.dots, this.dots, RGBAFormat);
    this.picture.minFilter = this.picture.magFilter = LinearFilter;
    this.picture.needsUpdate = true;
  }
  /** Moves along with the camera. Returns whether it did, and is empty now. */
  follow(x: number, z: number): boolean {
    const { area } = this;
    if (this.base && Math.abs(area.x + WORN_HALF - x) < MOVES && Math.abs(area.y + WORN_HALF - z) < MOVES)
      return false;
    // In whole dots, so that nothing shifts.
    area.x = Math.round((x - WORN_HALF) / DOT) * DOT;
    area.y = Math.round((z - WORN_HALF) / DOT) * DOT;
    this.data.fill(0);
    return true;
  }
  clear(): void {
    this.data.fill(0);
  }
  /** What was painted so far stays with every reset. */
  keep(): void {
    this.base = this.data.slice();
  }
  reset(): void {
    if (this.base) this.data.set(this.base);
  }
  done(): void {
    this.picture.needsUpdate = true;
  }
  /** Bare earth. */
  dig(at: Vec2, radius: number, strength: number): void {
    this.paint(0, at, at, radius, strength);
  }
  path(from: Vec2, to: Vec2, radius: number, strength: number): void {
    this.paint(0, from, to, radius, strength);
  }
  /** Where little light comes. */
  shade(at: Vec2, radius: number, strength: number): void {
    this.paint(1, at, at, radius, strength);
  }
  shadeAlong(from: Vec2, to: Vec2, radius: number, strength: number): void {
    this.paint(1, from, to, radius, strength);
  }
  /** Leaves the ground away, for what lies in it. Whoever opens it draws the sides and the floor. */
  open(at: Vec2, most: number, radiusAt: (angle: number) => number): void {
    const { data, dots, area } = this;
    const reach = most + EDGE;
    const [u, v] = [at.x - area.x, at.z - area.y].map((n) => n / DOT) as [number, number];
    const from = (n: number) => Math.max(0, Math.floor(n - reach / DOT));
    const to = (n: number) => Math.min(dots - 1, Math.ceil(n + reach / DOT));
    for (let j = from(v); j <= to(v); j++)
      for (let i = from(u); i <= to(u); i++) {
        const [x, z] = [i + 0.5 - u, j + 0.5 - v];
        const away = Math.hypot(x, z) * DOT - radiusAt(Math.atan2(z, x));
        const value = 255 * Math.min(1, Math.max(0, 0.5 - away / EDGE / 2));
        const k = (j * dots + i) * DOT_PARTS + 2;
        if (value > data[k]!) data[k] = value;
      }
  }
  /** Fades out toward the edge. The strongest paint wins. */
  private paint(channel: 0 | 1, from: Vec2, to: Vec2, radius: number, strength: number): void {
    const { data, dots, area } = this;
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const length = dx * dx + dz * dz || 1;
    const first = (a: number, b: number, start: number) =>
      Math.max(0, Math.floor((Math.min(a, b) - radius - start) / DOT));
    const last = (a: number, b: number, start: number) =>
      Math.min(dots - 1, Math.ceil((Math.max(a, b) + radius - start) / DOT));
    for (let j = first(from.z, to.z, area.y); j <= last(from.z, to.z, area.y); j++)
      for (let i = first(from.x, to.x, area.x); i <= last(from.x, to.x, area.x); i++) {
        const [x, z] = [area.x + (i + 0.5) * DOT - from.x, area.y + (j + 0.5) * DOT - from.z];
        const k = Math.min(1, Math.max(0, (x * dx + z * dz) / length));
        const away = Math.hypot(x - dx * k, z - dz * k) / radius;
        if (away >= 1) continue;
        const value = 255 * strength * (1 - away * away);
        const at = (j * dots + i) * DOT_PARTS + channel;
        if (value > data[at]!) data[at] = value;
      }
  }
}
const INLAND = `
  uniform sampler2D uCoast;
  uniform vec4 uArea;
  float inland(vec2 p) { return texture2D(uCoast, (p - uArea.xy) / uArea.zw).r; }`;

/** Grass with a fine grain, and shadows of clouds that drift over it. */
function soil(
  coast: ShaderMaterial['uniforms'],
  wear: Wear,
  sand: string,
  beach: number,
): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, coast, {
      uTime: shaderTime,
      uStorm: shaderStorm,
      uClose: upClose,
      uSand: { value: new Color(sand) },
      uWear: { value: wear.picture },
      uWorn: { value: wear.area },
      uEarth: { value: new Color(palette.bareEarth) },
    });
    shader.vertexShader =
      'varying vec2 vLand; varying float vHigh; varying vec2 vLeans;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vLand = position.xz; vHigh = position.y; vLeans = normal.xz;',
      );
    shader.fragmentShader =
      `uniform float uTime, uStorm, uClose; uniform vec3 uSand, uEarth; uniform sampler2D uWear; uniform vec4 uWorn; varying vec2 vLand; varying float vHigh; varying vec2 vLeans; ${NOISE} ${INLAND}\n` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 spot = (vLand - uWorn.xy) / uWorn.zw;
        // Something lies in the ground here, and draws its own sides.
        if (texture2D(uWear, spot).b * step(max(abs(spot.x - .5), abs(spot.y - .5)), .5) > .5) discard;
        float grain = noise(vLand * 1.6) * .6 + noise(vLand * 5.) * .4;
        float shore = inland(vLand) + (noise(vLand * .5) - .5) * .7 + (grain - .5) * .25;
        float wide = noise(vLand * .23);
        diffuseColor.rgb *= mix(vec3(.88, .98, .9), vec3(1.08, 1.03, .92), wide);
        // Hollows are cool and deep green, tops are dry and light.
        diffuseColor.rgb *= mix(vec3(1.), vec3(1.13, 1.08, .92), smoothstep(.2, 4., vHigh));
        // The side towards the camera is always the darker one, so a hill shows its shape at every hour.
        float lit = dot(vLeans, vec2(-.7071)) * step(0., vHigh);
        diffuseColor.rgb *= mix(vec3(1.), lit > 0. ? vec3(1.3, 1.2, .95) : vec3(.56, .7, .76), min(1., abs(lit) * 1.5));
        // Little leaves, lighter than the grass around them.
        vec2 leaf = floor(vLand * 1.7);
        float seed = hash(leaf);
        vec2 off = fract(vLand * 1.7) - .5 - (vec2(hash(leaf + 7.), hash(leaf + 13.)) - .5) * .7;
        float dab = 1. - smoothstep(.07, .13, length(off * vec2(1., 1. + seed)));
        diffuseColor.rgb *= 1. + dab * (step(.55, seed) * .16 - step(seed, .2) * .1);
        // Short grass, for eyes close to the ground.
        float beside = uClose * (1. - smoothstep(3., 15., length(vViewPosition)));
        if (beside > 0.) {
          float tufts = noise(vLand * 6.3 + 2. * noise(vLand * 1.9)) * .6 + noise(vLand.yx * 17.) * .4;
          diffuseColor.rgb *= 1. + beside * ((smoothstep(.3, .7, tufts) - .5) * .2 + (noise(vLand * 2.1) - .5) * .16);
        }
        vec2 worn = (vLand + (grain - .5) * .5 - uWorn.xy) / uWorn.zw;
        vec2 wear = texture2D(uWear, worn).rg * step(max(abs(worn.x - .5), abs(worn.y - .5)), .5);
        diffuseColor.rgb *= mix(vec3(1.), vec3(.6, .68, .7), wear.g);
        float bare = smoothstep(.3, .62, wear.r + (grain - .5) * .4);
        diffuseColor.rgb = mix(diffuseColor.rgb, uEarth * (.82 + .3 * grain) * (1. - .22 * wear.g), bare * .9);
        vec3 sand = uSand * (.82 + .18 * smoothstep(-1.2, .3, shore));
        diffuseColor.rgb = mix(sand, diffuseColor.rgb, smoothstep(${(beach - 0.3).toFixed(2)}, ${beach.toFixed(2)}, shore));
        diffuseColor.rgb *= .94 + .1 * grain;
        float cloud = noise(vLand * .07 + uTime * vec2(.035, .02)) * .7
          + noise(vLand * .17 + uTime * vec2(.05, .03)) * .3;
        diffuseColor.rgb *= 1. - (.2 + .22 * uStorm) * smoothstep(.52 - .16 * uStorm, .72, cloud);
        // Wet ground is darker.
        diffuseColor.rgb *= 1. - .12 * uStorm;`,
      );
  };
  return material;
}

/** The sea, with waves that roll to the coast. */
function water(colors: SeaColors, uniforms: ShaderMaterial['uniforms']): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      ...uniforms,
      uTime: shaderTime,
      uStorm: shaderStorm,
      shallow: { value: new Color(colors.shallow) },
      deep: { value: new Color(colors.deep) },
      foam: { value: new Color(colors.foam) },
    },
    vertexShader: `
      varying vec3 vWorld;
      varying float vFar;
      void main() {
        vec4 p = modelMatrix * vec4(position, 1.);
        vWorld = p.xyz;
        p = viewMatrix * p;
        vFar = -p.z;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform float uTime, uStorm;
      uniform vec3 light, shallow, deep, foam, fogColor;
      uniform vec2 fogRange;
      varying vec3 vWorld;
      varying float vFar;
      ${NOISE}
      ${INLAND}
      void main() {
        vec2 p = vWorld.xz;
        float land = inland(p);
        // Under the land it would fill every hole.
        if (land > 1.2) discard;
        float d = -land - .3;
        float n = noise(p * .55 + uTime * .22), m = noise(p * 1.7 - uTime * .3);
        vec3 c = mix(shallow, deep, smoothstep(0., 13., d + n * 2.5));
        c += foam * .1 * smoothstep(.62, .8, noise(p * .9 + vec2(uTime * .4, -uTime * .25)) * .6 + m * .4);
        // White crests that run before the wind.
        float crest = noise(p * vec2(.34, 1.1) + uTime * vec2(-1.1, .5)) * .6 + noise(p * vec2(.9, 2.6) - uTime * .6) * .4;
        c += foam * uStorm * .5 * smoothstep(.66, .71, crest) * smoothstep(.86, .78, crest);
        float swell = d - .28 - .5 * uStorm - .22 * sin(uTime * 1.1 + noise(p * .06) * 14.);
        float edge = 1. - smoothstep(0., .16 + .3 * m, swell);
        for (int i = 0; i < 2; i++) {
          float k = fract(uTime * .11 + float(i) * .5), at = .6 + k * 3.4;
          float line = 1. - smoothstep(.05, .13, abs(d - at - (n - .5) * .9));
          edge = max(edge, line * (1. - k) * smoothstep(.35, .55, m + .12) * .75);
        }
        c = mix(c, foam, edge) * light;
        gl_FragColor = vec4(mix(c, fogColor, smoothstep(fogRange.x, fogRange.y, vFar)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

type Tile = Mesh<BufferGeometry, MeshLambertMaterial>;

/** Islands with beaches, and the sea around them. */
export class Land {
  readonly object = new Group();
  readonly light = new Color(1, 1, 1);
  readonly fogColor = new Color();
  /** Without fog in the scene, only the horizon fades. */
  readonly fogRange = new Vector2(60, 140);
  /** What all water shares: the light on it, and the horizon. */
  readonly uniforms: ShaderMaterial['uniforms'];
  readonly wear: Wear;
  private readonly coast: CoastPicture;
  private readonly islands: readonly Coast[];
  private readonly materials: readonly MeshLambertMaterial[];
  private readonly meadow: Meadow;
  private readonly river: River | undefined;
  private readonly relief: Relief | undefined;
  private readonly sea: Mesh<CircleGeometry, ShaderMaterial>;
  /** The squares that are there, by their place. */
  private readonly tiles = new Map<number, Tile[]>();
  /** The square that is being made, for when the camera gets there. */
  private next: { key: number; made: Generator<void, Tile[]> } | null = null;

  constructor(islands: readonly Coast[], meadow: Meadow, sea: SeaColors, river?: River, relief?: Relief) {
    this.islands = islands;
    this.meadow = meadow;
    this.river = river;
    this.relief = relief;
    this.coast = coastPicture(islands, river);
    this.wear = new Wear();
    const coast = { uCoast: { value: this.coast.picture }, uArea: { value: this.coast.area } };
    this.uniforms = {
      light: { value: this.light },
      fogColor: { value: this.fogColor },
      fogRange: { value: this.fogRange },
    };
    this.materials = islands.map((island) =>
      soil(coast, this.wear, meadow(island.x, island.z).sand, island.beach),
    );
    this.sea = new Mesh(new CircleGeometry(900, 48), water(sea, { ...this.uniforms, ...coast }));
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.y = -0.55;
    this.object.add(this.sea);
  }

  /** Makes sure that there is land in this part of the world, and lets go of what is far from it. */
  show({ left, right, top, bottom }: Record<'left' | 'right' | 'top' | 'bottom', number>): void {
    this.sea.position.x = (left + right) / 2;
    this.sea.position.z = (top + bottom) / 2;
    const [west, east, north, south] = [left, right, top, bottom].map((v) => Math.floor(v / TILE)) as [
      number,
      number,
      number,
      number,
    ];
    for (let i = west; i <= east; i++)
      for (let j = north; j <= south; j++) {
        const key = tileKey(i, j);
        if (this.tiles.has(key)) continue;
        const made = this.next?.key === key ? this.next.made : this.make(i, j);
        if (this.next?.key === key) this.next = null;
        let step = made.next();
        while (!step.done) step = made.next();
        this.put(key, step.value);
      }
    this.prepare(west - AHEAD, east + AHEAD, north - AHEAD, south + AHEAD);
    for (const [key, meshes] of this.tiles) {
      const [i, j] = [Math.floor(key / 1024) - 512, (key % 1024) - 512];
      if (i > west - KEPT && i < east + KEPT && j > north - KEPT && j < south + KEPT) continue;
      this.tiles.delete(key);
      this.drop(meshes);
    }
  }
  /** Works a little on a square just outside the picture. */
  private prepare(west: number, east: number, north: number, south: number): void {
    for (let i = west; i <= east && !this.next; i++)
      for (let j = north; j <= south && !this.next; j++) {
        const key = tileKey(i, j);
        if (!this.tiles.has(key)) this.next = { key, made: this.make(i, j) };
      }
    const { next } = this;
    if (!next) return;
    const end = performance.now() + SPARE;
    do {
      const step = next.made.next();
      if (!step.done) continue;
      this.next = null;
      return this.put(next.key, step.value);
    } while (performance.now() < end);
  }
  /** Raises or lowers the squares in a part of the world after the ground changed there. */
  settle({ left, right, top, bottom }: Area): void {
    const { relief } = this;
    if (!relief) return;
    // The square that is being made knows the old ground.
    this.next = null;
    for (const [key, meshes] of this.tiles) {
      const [x, z] = [(Math.floor(key / 1024) - 512) * TILE, ((key % 1024) - 512) * TILE];
      if (x > right || x + TILE < left || z > bottom || z + TILE < top) continue;
      for (const { geometry, material } of meshes) {
        const island = this.islands[this.materials.indexOf(material)]!;
        const position = geometry.getAttribute('position');
        const normal = geometry.getAttribute('normal');
        for (let i = 0; i < position.count; i++) {
          const [px, pz] = [position.getX(i), position.getZ(i)];
          position.setY(i, landHeight(island, px, pz) + relief.height(px, pz));
        }
        normal.array.set(slopes(island, position.array, relief));
        position.needsUpdate = normal.needsUpdate = true;
        geometry.computeBoundingSphere();
      }
    }
  }
  private *make(i: number, j: number): Generator<void, Tile[]> {
    const meshes: Tile[] = [];
    for (const [n, island] of this.islands.entries()) {
      const geometry = yield* tile(island, i * TILE, j * TILE, this.meadow, this.river, this.relief);
      if (!geometry) continue;
      const mesh = new Mesh(geometry, this.materials[n]);
      mesh.receiveShadow = true;
      meshes.push(mesh);
    }
    return meshes;
  }
  private put(key: number, meshes: Tile[]): void {
    this.tiles.set(key, meshes);
    if (meshes.length) this.object.add(...meshes);
  }
  private drop(meshes: readonly Tile[]): void {
    for (const mesh of meshes) {
      this.object.remove(mesh);
      mesh.geometry.dispose();
    }
  }
  dispose(): void {
    this.coast.picture.dispose();
    this.wear.picture.dispose();
    for (const meshes of this.tiles.values()) this.drop(meshes);
    for (const material of this.materials) material.dispose();
    this.sea.geometry.dispose();
    this.sea.material.dispose();
  }
}
const tileKey = (i: number, j: number) => (i + 512) * 1024 + j + 512;
