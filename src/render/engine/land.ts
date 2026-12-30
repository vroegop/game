import {
  BufferGeometry,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshLambertMaterial,
  ShaderMaterial,
  Vector2,
} from 'three';
import type { Island } from '../../core/home/island';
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

interface LandColors {
  grass: readonly [string, string];
  dry: string;
  sand: string;
}
interface SeaColors {
  shallow: string;
  deep: string;
  foam: string;
}

const AROUND = 96;
/** Rings from the middle to under water, as shares of the way to the coast. */
const RINGS = [
  ...Array.from({ length: 17 }, (_, i) => i * 0.05),
  ...[0.84, 0.87, 0.895, 0.915, 0.955, 1, 1.05, 1.14],
];
const GRASS_ENDS = 0.895;
function heightAt(ring: number): number {
  if (ring <= GRASS_ENDS) return 0;
  if (ring <= 0.915) return -0.05;
  if (ring <= 0.955) return -0.16;
  if (ring <= 1) return -0.36;
  return ring <= 1.05 ? -0.85 : -2.5;
}

/** Height of the land, also between the rings. */
export function landHeight(island: Island, x: number, z: number): number {
  const share = Math.hypot(x, z) / island.coast(Math.atan2(z, x));
  const i = RINGS.findIndex((ring) => ring >= share);
  if (i < 1) return i ? heightAt(2) : 0;
  const [a, b] = [RINGS[i - 1]!, RINGS[i]!];
  return heightAt(a) + ((heightAt(b) - heightAt(a)) * (share - a)) / (b - a);
}

function ground(island: Island, { grass, dry, sand }: LandColors, river?: River): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const [grassA, grassB] = [new Color(grass[0]), new Color(grass[1])];
  const dryGrass = new Color(dry);
  const [beach, seabed] = [new Color(sand), new Color(sand).multiplyScalar(0.8)];
  const color = new Color();
  const patches = (x: number, z: number, f: number) =>
    Math.sin(x * f + 2 * Math.sin(z * f * 0.6 + island.seed)) * Math.cos(z * f * 0.9 + island.seed * 2);
  for (const ring of RINGS)
    for (let i = 0; i <= AROUND; i++) {
      const angle = ((i % AROUND) / AROUND) * Math.PI * 2;
      const d = island.coast(angle) * ring;
      const x = Math.cos(angle) * d;
      const z = Math.sin(angle) * d;
      positions.push(x, heightAt(ring), z);
      if (ring <= GRASS_ENDS) {
        color.copy(grassA).lerp(grassB, 0.5 + 0.5 * patches(x, z, 0.3));
        const worn = patches(x + 9, z - 4, 0.17);
        if (worn > 0.35) color.lerp(dryGrass, Math.min(1, (worn - 0.35) * 2) * 0.6);
      } else color.copy(ring <= 1 ? beach : seabed);
      colors.push(color.r, color.g, color.b);
    }
  for (let j = 0; j < RINGS.length - 1; j++)
    for (let i = 0; i < AROUND; i++) {
      const a = j * (AROUND + 1) + i;
      const b = a + AROUND + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  if (river) {
    const corner = (i: number): Corner => ({
      at: [positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!],
      color: [colors[i * 3]!, colors[i * 3 + 1]!, colors[i * 3 + 2]!],
    });
    const cut = carve(index, corner, river, new Color(sand).lerp(dryGrass, 0.35));
    index.length = 0;
    for (const i of cut.kept) index.push(i);
    for (const { at, color } of cut.added) {
      index.push(positions.length / 3);
      positions.push(...at);
      colors.push(...color);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Grass with a fine grain, and shadows of clouds that drift over it. */
function soil(): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shaderTime;
    shader.vertexShader =
      'varying vec2 vLand;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vLand = position.xz;',
      );
    shader.fragmentShader =
      `uniform float uTime; varying vec2 vLand; ${NOISE}\n` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float grain = noise(vLand * 1.6) * .6 + noise(vLand * 5.) * .4;
        diffuseColor.rgb *= .94 + .1 * grain;
        float cloud = noise(vLand * .07 + uTime * vec2(.035, .02)) * .7
          + noise(vLand * .17 + uTime * vec2(.05, .03)) * .3;
        diffuseColor.rgb *= 1. - .2 * smoothstep(.52, .72, cloud);`,
      );
  };
  return material;
}

/** The sea, with waves that roll to the coast. The coast is the same formula as in core/home/island. */
function water(island: Island, colors: SeaColors, uniforms: ShaderMaterial['uniforms']): ShaderMaterial {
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
      float coast(float a) {
        return ${island.radius.toFixed(2)} * (1. + .07 * sin(3. * a + ${island.seed.toFixed(3)})
          + .05 * sin(5. * a + ${(island.seed * 2).toFixed(3)}) + .025 * sin(9. * a));
      }
      void main() {
        vec2 p = vWorld.xz;
        float a = atan(p.y, p.x), d = length(p) - coast(a) * 1.012;
        float n = noise(p * .55 + uTime * .22), m = noise(p * 1.7 - uTime * .3);
        vec3 c = mix(shallow, deep, smoothstep(0., 13., d + n * 2.5));
        c += foam * .1 * smoothstep(.62, .8, noise(p * .9 + vec2(uTime * .4, -uTime * .25)) * .6 + m * .4);
        float swell = d - .28 - .22 * sin(uTime * 1.1 + a * 7.);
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

/** An island with a beach, and the sea around it. */
export class Land {
  readonly object = new Group();
  readonly light = new Color(1, 1, 1);
  readonly fogColor = new Color();
  /** Without fog in the scene, only the horizon fades. */
  readonly fogRange = new Vector2(60, 140);
  /** What all water shares: the light on it, and the horizon. */
  readonly uniforms: ShaderMaterial['uniforms'];
  private readonly parts: Mesh[];

  constructor(island: Island, land: LandColors, sea: SeaColors, river?: River) {
    const soilMesh = new Mesh(ground(island, land, river), soil());
    soilMesh.receiveShadow = true;
    this.uniforms = {
      light: { value: this.light },
      fogColor: { value: this.fogColor },
      fogRange: { value: this.fogRange },
    };
    const seaMesh = new Mesh(new CircleGeometry(240, 64), water(island, sea, this.uniforms));
    seaMesh.rotation.x = -Math.PI / 2;
    seaMesh.position.y = -0.55;
    this.parts = [soilMesh, seaMesh];
    this.object.add(...this.parts);
  }
  dispose(): void {
    for (const { geometry, material } of this.parts) {
      geometry.dispose();
      (material as ShaderMaterial).dispose();
    }
  }
}
