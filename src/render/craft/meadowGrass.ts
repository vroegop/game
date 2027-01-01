import { BufferAttribute, BufferGeometry, Color, DoubleSide, MeshLambertMaterial, Vector2 } from 'three';
import { Rng } from '../../core/rng';
import type { Part } from '../engine/geometry';
import { shaderStorm, shaderTime } from '../engine/frame';
import { palette } from '../palette';

/** Paces from the eyes where the grass begins to get lower, and where it is gone. */
export const GRASS_REACH = { full: 11, none: 17 };
const BLADES = 9;
/** How much darker a blade is at its foot, and lighter at its tip, than the ground around it. */
const SHADES = { foot: 0.62, middle: 0.98, tip: 1.3 };

/** A tuft of long grass, for who has their eyes close to the ground. It bends with the wind that the deer smell. */
export function meadowGrass() {
  const rng = new Rng(12);
  const positions: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i < BLADES; i++) {
    const angle = (i / BLADES) * Math.PI * 2 + rng.range(-0.3, 0.3);
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const out = rng.range(0.02, 0.17);
    const tall = rng.range(0.24, 0.56);
    const wide = rng.range(0.034, 0.054);
    const leans = rng.range(0.06, 0.2);
    const tone = rng.range(0.9, 1.1);
    /** A place on the blade: how far up, and to which side. */
    const corner = (up: number, side: number, shade: number) => {
      const away = out + leans * up * up;
      positions.push(sin * away + cos * side * wide, tall * up, cos * away - sin * side * wide);
      colors.push(shade * tone, shade * tone, shade * tone);
    };
    const foot = (side: number) => corner(0, side, SHADES.foot);
    const middle = (side: number) => corner(0.55, side * 0.8, SHADES.middle);
    foot(-1);
    foot(1);
    middle(1);
    foot(-1);
    middle(1);
    middle(-1);
    middle(-1);
    middle(1);
    corner(1, 0, SHADES.tip);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  // It catches the light as the ground does, so that it grows out of it and does not stand on it.
  const up = new Float32Array(positions.length).map((_, i) => (i % 3 === 1 ? 1 : 0));
  geometry.setAttribute('normal', new BufferAttribute(up, 3));

  const uniforms = {
    light: { value: new Color(palette.homeLand.grass[0]) },
    dark: { value: new Color(palette.homeLand.grass[1]) },
    /** Where the wind blows to. */
    wind: { value: new Vector2(0, 1) },
    /** How far all of it has grown up, for the start and the end of a hunt. */
    grown: { value: 0 },
  };
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, name: 'meadowGrass' });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uTime: shaderTime, uStorm: shaderStorm });
    shader.vertexShader =
      'uniform float uTime, uStorm, grown; uniform vec2 wind; varying float vTone;\n' +
      shader.vertexShader
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        vec3 root = (modelMatrix * instanceMatrix[3]).xyz;
        float near = 1. - smoothstep(${GRASS_REACH.full.toFixed(1)}, ${GRASS_REACH.none.toFixed(1)}, distance(root.xz, cameraPosition.xz));
        transformed *= near * grown;
        vTone = fract(sin(dot(floor(root.xz * .8), vec2(12.9, 78.2))) * 43758.5);`,
        )
        .replace(
          '#include <project_vertex>',
          `vec4 spot = modelMatrix * instanceMatrix * vec4(transformed, 1.);
        // Gusts run over the meadow, the way the wind goes.
        float high = max(0., transformed.y);
        float along = dot(root.xz, wind), aside = dot(root.xz, vec2(wind.y, -wind.x));
        float gust = .5 + .5 * sin(along * .55 - uTime * 2.1 + sin(aside * .3) * 1.4);
        float bend = (.1 + .3 * gust * gust + .5 * uStorm) * high * (1. + high);
        spot.xz += wind * bend + vec2(wind.y, -wind.x) * sin(uTime * 3.1 + root.x * 2. + root.z) * .05 * high;
        vec4 mvPosition = viewMatrix * spot;
        gl_Position = projectionMatrix * mvPosition;`,
        );
    shader.fragmentShader =
      'uniform vec3 light, dark; varying float vTone;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n diffuseColor.rgb *= mix(dark, light, .3 + .7 * vTone);',
        )
        // Both sides are as bright as the ground.
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\n normal = normalize(vNormal);',
        );
  };
  const parts: Part[] = [[geometry, material]];
  return { parts, uniforms };
}
