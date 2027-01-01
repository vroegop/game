import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  type Material,
  RepeatWrapping,
  RedFormat,
  RGBAFormat,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { Rng } from '../../core/rng';

/** How close the eyes are to the ground, 0 to 1. At 0 none of this costs anything. */
export const upClose = { value: 0 };

const DOTS = 256;
/** Soft clouds that repeat, in so many cells. */
function field(rng: Rng, cells: number, rows = cells) {
  const dots = Array.from({ length: cells * rows }, () => rng.next());
  return (u: number, v: number) => {
    const [x, y] = [u * cells, v * rows];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [f, g] = [x - i, y - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
    const at = (a: number, b: number) => dots[(b % rows) * cells + (a % cells)]!;
    const [low, high] = [
      at(i, j) * (1 - f) + at(i + 1, j) * f,
      at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f,
    ];
    return low * (1 - g) + high * g;
  };
}
/**
 * One picture that repeats, with three grains: clouds, leaves that lie over each other, and bark.
 * It is made once, when somebody first looks at the world from close by.
 */
function grains(): DataTexture {
  const rng = new Rng(21);
  const [wide, middle, fine] = [field(rng, 4), field(rng, 9), field(rng, 23)];
  const [grooves, threads, rings] = [field(rng, 18, 3), field(rng, 46, 7), field(rng, 5, 11)];
  /** The two closest of one point in each cell, and how the closest lies. */
  const points = (cells: number, off: number) => {
    const all = Array.from({ length: cells * cells }, () => [rng.next(), rng.next(), rng.next()] as const);
    return (u: number, v: number, tall: number) => {
      const [x, y] = [u * cells, v * cells];
      let [first, second, tone, down] = [9, 9, 0, 0];
      for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++)
        for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
          const [a, b, c] = all[((j + cells) % cells) * cells + ((i + cells) % cells)]!;
          const [dx, dy] = [x - i - 0.5 - (a - 0.5) * off, y - j - 0.5 - (b - 0.5) * off];
          const d = Math.hypot(dx * tall, dy / tall);
          if (d < first) [second, first, tone, down] = [first, d, c, dy];
          else if (d < second) second = d;
        }
      return { edge: second - first, tone, down };
    };
  };
  const leaves = points(17, 0.9);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  const data = new Uint8Array(DOTS * DOTS * 4);
  for (let j = 0; j < DOTS; j++)
    for (let i = 0; i < DOTS; i++) {
      const [u, v] = [(i + 0.5) / DOTS, (j + 0.5) / DOTS];
      const cloud = wide(u, v) * 0.5 + middle(u, v) * 0.32 + fine(u, v) * 0.18;
      const bend = (middle(u, v) - 0.5) * 0.05;
      const leaf = leaves((u + bend + 1) % 1, v, 1.25);
      // Lighter at the tip, and a little darker where the next one lies over it.
      const leafy = 0.22 + 0.34 * leaf.tone + 0.3 * (leaf.down + 0.5) + 0.14 * Math.min(1, leaf.edge * 3);
      const shifted = (u + (rings(u, v) - 0.5) * 0.06 + 1) % 1;
      const groove = Math.abs(grooves(shifted, v) * 2 - 1);
      const bark = 0.25 + 0.5 * Math.min(1, groove * 2.2) + 0.25 * threads(shifted, v);
      [cloud, leafy, bark, 1].forEach((value, k) => (data[(j * DOTS + i) * 4 + k] = clamp(value)));
    }
  return repeating(data, DOTS, RGBAFormat);
}

const STONE_DOTS = 512;
/** Stone as it lies in a cliff. It has a picture of its own, because a wall is often right before the eyes. */
function stone(): DataTexture {
  const rng = new Rng(8);
  const [wide, fine, dust] = [field(rng, 4), field(rng, 23), field(rng, 90)];
  // Layers of stone, each broken into a few slabs that catch the light at their upper edge.
  const layers = [0, 0.13, 0.2, 0.37, 0.48, 0.55, 0.74, 0.86, 1].map((v, i) => ({
    from: v,
    breaks: Array.from(
      { length: 2 + (i % 3) },
      () => [rng.next(), rng.next(), rng.range(-0.5, 0.5)] as const,
    ),
  }));
  const smoothstep = (edge: number) => {
    const t = Math.max(0, 1 - edge / 0.026);
    return t * t * (3 - 2 * t);
  };
  const slabs = (u: number, v: number) => {
    const row = layers.findIndex(({ from }, i) => v >= from && v < (layers[i + 1]?.from ?? 2));
    const [{ from, breaks }, { from: to }] = [layers[row]!, layers[row + 1]!];
    let [left, right, tone] = [1, 1, 0.5];
    for (const [at, shade, leans] of breaks) {
      const off = (((u - at - leans * (v - from) * 1.4) % 1) + 1) % 1;
      if (off < left) [left, tone] = [off, shade];
      right = Math.min(right, 1 - off);
    }
    const edge = Math.min(left, right, v - from, to - v);
    const lit = Math.max(0, 1 - Math.abs(to - v - 0.03) / 0.02);
    return 0.4 + 0.3 * tone + 0.14 * lit - 0.34 * smoothstep(edge) + (0.12 * (v - from)) / (to - from);
  };
  const data = new Uint8Array(STONE_DOTS ** 2);
  for (let j = 0; j < STONE_DOTS; j++)
    for (let i = 0; i < STONE_DOTS; i++) {
      const [u, v] = [(i + 0.5) / STONE_DOTS, (j + 0.5) / STONE_DOTS];
      const waves = (v + (wide(u, v) - 0.5) * 0.09 + 1) % 1;
      const grain = (fine(u, v) - 0.5) * 0.2 + (dust(u, v) - 0.5) * 0.12;
      data[j * STONE_DOTS + i] = 255 * Math.max(0, Math.min(1, slabs(u, waves) + grain));
    }
  return repeating(data, STONE_DOTS, RedFormat);
}
function repeating(
  data: Uint8Array,
  dots: number,
  format: typeof RedFormat | typeof RGBAFormat,
): DataTexture {
  const picture = new DataTexture(data, dots, dots, format);
  picture.wrapS = picture.wrapT = RepeatWrapping;
  picture.magFilter = LinearFilter;
  picture.minFilter = LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 4;
  picture.needsUpdate = true;
  return picture;
}
let pictures: { grains: DataTexture; stone: DataTexture } | null = null;

/**
 * Gives a surface the grain of what it is once the eyes are close: bark on brown, leaves on green, cracks and layers
 * on grey. It follows from the color, so every model has it, and costs one comparison when seen from above.
 */
export function withDetail(shader: WebGLProgramParametersWithUniforms): void {
  shader.uniforms.uClose = upClose;
  pictures ??= { grains: grains(), stone: stone() };
  shader.uniforms.uGrains = { value: pictures.grains };
  shader.uniforms.uStone = { value: pictures.stone };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\n varying vec3 vSpot, vOut, vOwn; varying float vGrain;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      // Only what stands in the world by the hundred has it. Animals, people and what is in the hand do not.
        // GRAIN is for a mesh of its own that should have it too.
        mat4 stands = modelMatrix;
        vGrain = 0.;
        #ifdef GRAIN
          vGrain = 1.;
        #endif
        #ifdef USE_INSTANCING
          stands = modelMatrix * instanceMatrix;
          vGrain = 1.;
        #endif
        #ifdef USE_BATCHING
          stands = modelMatrix * batchingMatrix;
          vGrain = 1.;
        #endif
        vSpot = (stands * vec4(position, 1.)).xyz;
        vOut = mat3(stands) * normal;
        vOwn = position;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
        varying vec3 vSpot, vOut, vOwn;
        varying float vGrain;
        uniform float uClose;
        uniform sampler2D uGrains, uStone;
        float relief = 0.;`,
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
        // What is known to be leaves has a 2 here, in whatever color.
        if (uClose * vGrain > 0.) {
          float seen = uClose * (1. - smoothstep(12., 38., length(vViewPosition)));
          vec3 c = diffuseColor.rgb;
          float isGreen = max(step(1.5, vGrain), smoothstep(.01, .06, c.g - max(c.r, c.b)));
          float isGolden = max(step(c.r * .34, c.g) * step(c.b, c.r * .15), step(c.b, c.r * .035));
          float isBrown = (1. - isGreen) * (1. - isGolden) * smoothstep(.03, .09, c.r - c.b) * step(c.b, c.g);
          float isGrey = (1. - isGreen) * (1. - isBrown) * (1. - smoothstep(.0, .05, c.r - c.b));
          // The side it shows most, as a flat picture.
          vec3 looks = abs(normalize(vOut));
          vec2 flat2 = looks.y > max(looks.x, looks.z) ? vSpot.xz : looks.x > looks.z ? vSpot.zy : vSpot.xy;
          float isTop = step(max(looks.x, looks.z), looks.y);
          vec3 dx = dFdx(vSpot), dy = dFdy(vSpot);
          vec2 wx = looks.y > max(looks.x, looks.z) ? dx.xz : looks.x > looks.z ? dx.zy : dx.xy;
          vec2 wy = looks.y > max(looks.x, looks.z) ? dy.xz : looks.x > looks.z ? dy.zy : dy.xy;
          // Bark goes around the trunk. Its seam lies where the picture repeats.
          float turn = atan(vOwn.z, vOwn.x) / 6.28318;
          float other = fract(turn + .5) - .5;
          vec2 gx = vec2(abs(dFdx(turn)) < abs(dFdx(other)) ? dFdx(turn) : dFdx(other), dFdx(vOwn.y) * .3);
          vec2 gy = vec2(abs(dFdy(turn)) < abs(dFdy(other)) ? dFdy(turn) : dFdy(other), dFdy(vOwn.y) * .3);
          float large = texture2D(uGrains, vec2(vSpot.x + vSpot.z * .7, vSpot.y + vSpot.z * .4) * .13).r - .5;
          // Most things are only one of these, so this is two looks at a picture and not five.
          float grain = 1., tone = .5;
          if (isGreen > .01) {
            tone = mix(.5, textureGrad(uGrains, flat2 * .5, wx * .5, wy * .5).g, isGreen);
            // Snow shows less of it.
            grain += (tone - .5) * (c.b > .6 ? .3 : .62) + large * .7 * isGreen;
          }
          if (isBrown > .01) {
            float bark = textureGrad(uGrains, vec2(turn, vOwn.y * .3), gx, gy).b;
            grain *= mix(1., .55 + bark * .8, isBrown);
            relief = bark * isBrown * .05 * seen;
          }
          if (isGrey > .01) {
            float slab = textureGrad(uStone, flat2 * .17, wx * .17, wy * .17).r;
            grain *= mix(1., 1. + (slab - .5) * 1.5 * (1. - isTop * .35) + large * .5, isGrey);
            relief = slab * isGrey * .06 * seen;
          }
          diffuseColor.rgb = mix(c, c * grain, seen);
          // Light greens are warm, as leaves with the sun behind them.
          diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.9, 1., 1.06), vec3(1.14, 1.03, .82), smoothstep(.35, .75, tone)), smoothstep(.01, .06, c.g - max(c.r, c.b)) * seen);
        }`,
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
        if (relief > 0.) {
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
          float det = dot(dx, r1);
          // Where one side of a thing meets the next, the picture jumps.
          vec2 rise = vec2(dFdx(relief), dFdy(relief));
          rise *= 1. - smoothstep(.15, .4, max(abs(rise.x) / length(dx), abs(rise.y) / length(dy)));
          vec3 slope = sign(det) * (rise.x * r1 + rise.y * r2);
          normal = normalize(abs(det) * normal - slope);
        }`,
    );
}
/** Short hair that lies towards the tail, for an animal right before the eyes. It moves with the skin. */
export function furry(source: Material): Material {
  const material = source.clone();
  material.onBeforeCompile = (shader) => {
    pictures ??= { grains: grains(), stone: stone() };
    shader.uniforms.uClose = upClose;
    shader.uniforms.uGrains = { value: pictures.grains };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n varying vec3 vOwn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vOwn = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\n varying vec3 vOwn; uniform float uClose; uniform sampler2D uGrains;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (uClose > 0.) {
          float seen = uClose * (1. - smoothstep(5., 16., length(vViewPosition)));
          float hair = texture2D(uGrains, vec2(vOwn.y * 1.9 + vOwn.x * .8, vOwn.z * .55 + vOwn.y * .3)).b;
          float patches = texture2D(uGrains, vOwn.zy * .45).r;
          diffuseColor.rgb *= 1. + seen * ((hair - .58) * .34 + (patches - .5) * .36);
        }`,
      );
  };
  material.customProgramCacheKey = () => 'fur';
  return material;
}
export function detailed<M extends Material>(material: M): M {
  material.onBeforeCompile = withDetail;
  material.customProgramCacheKey = () => 'detail';
  return material;
}
