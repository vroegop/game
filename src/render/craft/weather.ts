import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import { Rng } from '../../core/rng';
import { shaderTime } from '../engine/frame';
import { palette } from '../palette';

/** Across and up. */
type Spot = readonly [number, number];

const DROPS = 1100;
const RINGS = 240;

/**
 * Rain and the rings that it makes on the ground, in one draw call. The drops live in a box around the
 * camera that repeats itself, so nothing has to move them but the clock.
 */
export function rain() {
  const rng = new Rng(5);
  const seeds: number[] = [];
  const corners: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < DROPS + RINGS; i++) {
    const seed = [rng.next(), rng.next(), rng.next(), i < DROPS ? rng.range(0.7, 1.3) : -1];
    for (const [u, v] of [
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ] as const) {
      seeds.push(...seed);
      corners.push(u, v, 0);
    }
    const n = i * 4;
    index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(corners, 3));
  geometry.setAttribute('seed', new Float32BufferAttribute(seeds, 4));
  geometry.setIndex(index);
  const uniforms = {
    /** How hard it rains, 0 to 1. */
    power: { value: 0 },
    /** The middle of the picture on the ground. */
    middle: { value: new Vector3() },
    /** Size of the box, and its height. */
    box: { value: new Vector3(32, 22, 32) },
    /** The room of the hero has no roof in the picture, but it does not rain there. */
    room: { value: new Vector4(1, 1, 0, 0) },
  };
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: {
      uTime: shaderTime,
      color: { value: new Color(palette.storm.rain) },
      ...uniforms,
    },
    vertexShader: `
      attribute vec4 seed;
      uniform float uTime, power;
      uniform vec3 middle, box;
      uniform vec4 room;
      varying vec2 vAt;
      varying float vShow, vRing;
      const vec3 FALL = vec3(9., -30., 5.);
      void main() {
        vRing = step(seed.w, 0.);
        vAt = position.xy;
        vec3 at;
        vec4 p;
        if (vRing > .5) {
          // Every ring starts again somewhere else.
          float clock = uTime * 2.2 + seed.z * 9., turn = floor(clock), k = fract(clock);
          vec2 off = fract(seed.xy + fract(sin(turn * vec2(12.9, 78.2) + seed.xy * 40.) * 4375.5));
          at = vec3(middle.x + (off.x - .5) * box.x * .8, .06, middle.z + (off.y - .5) * box.z * .8);
          vShow = (1. - k) * .75;
          float size = (.08 + .3 * k) * box.x / 32.;
          p = viewMatrix * vec4(at + vec3(position.x, 0., position.y * 2. - 1.) * size, 1.);
        } else {
          vec3 moved = seed.xyz * box + FALL * uTime * seed.w;
          vec3 start = vec3(middle.x - box.x * .5, 0., middle.z - box.z * .5);
          at = start + mod(moved - start, box);
          vec4 head = viewMatrix * vec4(at, 1.), tail = viewMatrix * vec4(at - FALL * .042 * box.y / 22., 1.);
          vec2 along = normalize(head.xy - tail.xy);
          p = mix(head, tail, position.y);
          p.xy += vec2(-along.y, along.x) * position.x * .026 * box.x / 32. * clamp(-p.z / 40., .2, 1.);
          vShow = .62;
        }
        // Light rain has fewer drops, not paler ones.
        vShow *= smoothstep(0., .12, power * 1.12 - seed.x * .999);
        bool inside = at.x > room.x && at.x < room.z && at.z > room.y && at.z < room.w && at.y < 5.;
        gl_Position = inside || vShow < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 color;
      varying vec2 vAt;
      varying float vShow, vRing;
      void main() {
        float r = length(vec2(vAt.x, vAt.y * 2. - 1.));
        float ring = smoothstep(.55, .8, r) * (1. - smoothstep(.85, 1., r));
        float streak = (1. - vAt.y) * (1. - abs(vAt.x));
        gl_FragColor = vec4(color, vShow * mix(streak, ring, vRing));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.visible = false;
  return Object.assign(mesh, { sky: uniforms });
}

/** A bolt of lightning that stands on the ground, `height` paces tall. It looks different every time. */
export function bolt(height: number, random: (min: number, max: number) => number): BufferGeometry {
  const p: number[] = [];
  /** From a point down to another one, thinner on the way. */
  const strand = (from: Spot, to: Spot, width: number, branches: boolean) => {
    const drop = from[1] - to[1];
    let [u, v] = from;
    let wide = width;
    while (v > to[1]) {
      const step = v - random(0.9, 2);
      const down = step - to[1] < 0.7 ? to[1] : step;
      const left = (down - to[1]) / drop;
      // Straight on to where it strikes, with less of a detour close to it.
      const next = to[0] + (from[0] - to[0]) * left + random(-1, 1) * Math.min(1, left * 5);
      const thin = width * (0.3 + 0.7 * left);
      p.push(u - wide, v, 0, u + wide, v, 0, next - thin, down, 0);
      p.push(u + wide, v, 0, next + thin, down, 0, next - thin, down, 0);
      if (branches && left > 0.12 && random(0, 1) < 0.35) {
        const fork = Math.min(down * 0.7, random(2.5, 5));
        strand(
          [next, down],
          [next + random(1.2, 2.6) * (random(-1, 1) < 0 ? -1 : 1), down - fork],
          0.05,
          false,
        );
      }
      [u, v, wide] = [next, down, thin];
    }
  };
  strand([random(-3, 3), height], [0, 0], 0.17, true);
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(p, 3));
  return shape;
}
export const boltMaterial = () =>
  new MeshBasicMaterial({
    color: palette.storm.bolt,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
