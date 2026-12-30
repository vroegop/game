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
  ShaderMaterial,
  Vector2,
  Vector4,
} from 'three';
import type { Island } from '../../core/home/coast';
import type { River } from '../../core/home/river';
import { carve, type Corner } from './carve';
import { shaderTime } from './frame';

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
export function landHeight(island: Island, x: number, z: number): number {
  const inland = island.inland(x, z);
  const at = inland > 0 ? inland / island.beach : inland;
  const i = SLOPE.findIndex(([d]) => d >= at);
  if (i < 1) return i ? 0 : SLOPE[0]![1];
  const [[a, low], [b, high]] = [SLOPE[i - 1]!, SLOPE[i]!];
  return low + ((high - low) * (at - a)) / (b - a);
}

/** The land is drawn in squares of this size, so only those in view cost anything. */
const TILE = 48;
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

function tile(
  island: Island,
  left: number,
  top: number,
  meadow: Meadow,
  river?: River,
): BufferGeometry | null {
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
    positions.push(x, landHeight(island, x, z), z);
    colors.push(color.r, color.g, color.b);
    known.set(key, n);
    return n;
  };
  const cells = TILE / CELL;
  for (let i = 0; i < cells; i++)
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
  if (!index.length) return null;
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
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(slopes(island, positions), 3));
  geometry.setIndex(index);
  return geometry;
}
/** Measured on the land itself, so that light runs on from one tile to the next. */
function slopes(island: Island, positions: readonly number[]): number[] {
  const normals: number[] = [];
  const e = 0.3;
  for (let i = 0; i < positions.length; i += 3) {
    const [x, z] = [positions[i]!, positions[i + 2]!];
    if (island.inland(x, z) > island.beach + e) {
      normals.push(0, 1, 0);
      continue;
    }
    const dx = landHeight(island, x - e, z) - landHeight(island, x + e, z);
    const dz = landHeight(island, x, z - e) - landHeight(island, x, z + e);
    const length = Math.hypot(dx, dz, 2 * e);
    normals.push(dx / length, (2 * e) / length, dz / length);
  }
  return normals;
}

/** Paces per dot of the picture with the distance to the coast. */
const DOT = 0.5;
const DEEPEST = -17;
/** Paces of sea around an island that the picture shows. */
const AROUND = 20;
/** How far from the end of the river its water can be sea. */
const MOUTH = 34;
interface Coast {
  picture: DataTexture;
  /** Corner and size of the part of the world that it shows. */
  area: Vector4;
}
/** The distance to the closest coast as a picture, so the water and the beach know where they are. */
function coastPicture(islands: readonly Island[], river?: River): Coast {
  const mouth = river?.points.at(-1);
  const left = Math.min(...islands.map(({ box }) => box.left)) - AROUND;
  const top = Math.min(...islands.map(({ box }) => box.top)) - AROUND;
  const size = Math.max(
    ...islands.map(({ box }) => box.right + AROUND - left),
    ...islands.map(({ box }) => box.bottom + AROUND - top),
  );
  const dots = Math.ceil(size / DOT);
  const data = new Uint16Array(dots * dots).fill(DataUtils.toHalfFloat(DEEPEST));
  for (const island of islands) {
    const { box } = island;
    const from = (at: number) => Math.max(0, Math.floor((at - AROUND) / DOT));
    const to = (at: number) => Math.min(dots, Math.ceil((at + AROUND) / DOT));
    for (let j = from(box.top - top); j < to(box.bottom - top); j++)
      for (let i = from(box.left - left); i < to(box.right - left); i++) {
        const [x, z] = [left + (i + 0.5) * DOT, top + (j + 0.5) * DOT];
        let d = island.inland(x, z);
        if (d <= DEEPEST) continue;
        // Where the river comes out, the sea runs a little way into it.
        if (river && mouth && d < 11 && Math.hypot(mouth.x - x, mouth.z - z) < MOUTH)
          d = Math.min(d, river.edge(x, z) + Math.max(0, d - 6) * 2);
        const at = j * dots + i;
        const value = Math.min(9, d);
        if (islands.length > 1 && DataUtils.fromHalfFloat(data[at]!) > value) continue;
        data[at] = DataUtils.toHalfFloat(value);
      }
  }
  const picture = new DataTexture(data, dots, dots, RedFormat, HalfFloatType);
  picture.minFilter = picture.magFilter = LinearFilter;
  picture.needsUpdate = true;
  return { picture, area: new Vector4(left, top, dots * DOT, dots * DOT) };
}
const INLAND = `
  uniform sampler2D uCoast;
  uniform vec4 uArea;
  float inland(vec2 p) { return texture2D(uCoast, (p - uArea.xy) / uArea.zw).r; }`;

/** Grass with a fine grain, and shadows of clouds that drift over it. */
function soil(coast: ShaderMaterial['uniforms'], sand: string, beach: number): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, coast, { uTime: shaderTime, uSand: { value: new Color(sand) } });
    shader.vertexShader =
      'varying vec2 vLand;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vLand = position.xz;',
      );
    shader.fragmentShader =
      `uniform float uTime; uniform vec3 uSand; varying vec2 vLand; ${NOISE} ${INLAND}\n` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float grain = noise(vLand * 1.6) * .6 + noise(vLand * 5.) * .4;
        float shore = inland(vLand) + (noise(vLand * .5) - .5) * .7 + (grain - .5) * .25;
        vec3 sand = uSand * (.82 + .18 * smoothstep(-1.2, .3, shore));
        diffuseColor.rgb = mix(sand, diffuseColor.rgb, smoothstep(${(beach - 0.3).toFixed(2)}, ${beach.toFixed(2)}, shore));
        diffuseColor.rgb *= .94 + .1 * grain;
        float cloud = noise(vLand * .07 + uTime * vec2(.035, .02)) * .7
          + noise(vLand * .17 + uTime * vec2(.05, .03)) * .3;
        diffuseColor.rgb *= 1. - .2 * smoothstep(.52, .72, cloud);`,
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
      uniform float uTime;
      uniform vec3 light, shallow, deep, foam, fogColor;
      uniform vec2 fogRange;
      varying vec3 vWorld;
      varying float vFar;
      ${NOISE}
      ${INLAND}
      void main() {
        vec2 p = vWorld.xz;
        float d = -inland(p) - .3;
        float n = noise(p * .55 + uTime * .22), m = noise(p * 1.7 - uTime * .3);
        vec3 c = mix(shallow, deep, smoothstep(0., 13., d + n * 2.5));
        c += foam * .1 * smoothstep(.62, .8, noise(p * .9 + vec2(uTime * .4, -uTime * .25)) * .6 + m * .4);
        float swell = d - .28 - .22 * sin(uTime * 1.1 + noise(p * .06) * 14.);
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

/** Islands with beaches, and the sea around them. */
export class Land {
  readonly object = new Group();
  readonly light = new Color(1, 1, 1);
  readonly fogColor = new Color();
  /** Without fog in the scene, only the horizon fades. */
  readonly fogRange = new Vector2(60, 140);
  /** What all water shares: the light on it, and the horizon. */
  readonly uniforms: ShaderMaterial['uniforms'];
  private readonly parts: Mesh[] = [];
  private readonly coast: Coast;

  constructor(islands: readonly Island[], meadow: Meadow, sea: SeaColors, river?: River) {
    this.coast = coastPicture(islands, river);
    const coast = { uCoast: { value: this.coast.picture }, uArea: { value: this.coast.area } };
    this.uniforms = {
      light: { value: this.light },
      fogColor: { value: this.fogColor },
      fogRange: { value: this.fogRange },
    };
    for (const island of islands) {
      const material = soil(coast, meadow(island.x, island.z).sand, island.beach);
      const { left, right, top, bottom } = island.box;
      const start = (at: number) => Math.floor((at - AROUND) / TILE) * TILE;
      for (let x = start(left); x < right + AROUND; x += TILE)
        for (let z = start(top); z < bottom + AROUND; z += TILE) {
          const geometry = tile(island, x, z, meadow, river);
          if (!geometry) continue;
          const mesh = new Mesh(geometry, material);
          mesh.receiveShadow = true;
          this.parts.push(mesh);
        }
    }
    const seaMesh = new Mesh(new CircleGeometry(900, 48), water(sea, { ...this.uniforms, ...coast }));
    seaMesh.rotation.x = -Math.PI / 2;
    seaMesh.position.y = -0.55;
    this.parts.push(seaMesh);
    this.object.add(...this.parts);
  }
  dispose(): void {
    this.coast.picture.dispose();
    for (const { geometry, material } of this.parts) {
      geometry.dispose();
      (material as ShaderMaterial).dispose();
    }
  }
}
