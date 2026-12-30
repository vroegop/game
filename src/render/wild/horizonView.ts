import { BackSide, Color, CylinderGeometry, Mesh, ShaderMaterial, Vector3 } from 'three';
import { shaderTime } from '../engine/frame';
import { NOISE } from '../engine/land';
import type { Stage, View } from '../engine/stage';
import { looks, palette } from '../palette';

/** Where the forest turns into the picture around it, in paces from the camera. Fog covers the change. */
export const HORIZON = 46;
const TALL = 60;
const DEEP = 5;

/**
 * What lies behind the last trees: rows of pines that get paler, mist between them, and the evening sky.
 * It is one picture around the camera, so a deep forest takes a single draw call.
 */
export class HorizonView implements View {
  private readonly stage: Stage;
  private readonly mesh: Mesh<CylinderGeometry, ShaderMaterial>;

  constructor(stage: Stage) {
    this.stage = stage;
    const { rows, glow, high, top, star, moon } = palette.wildSky;
    const color = (value: string) => ({ value: new Color(value) });
    const material = new ShaderMaterial({
      side: BackSide,
      uniforms: {
        uTime: shaderTime,
        mist: { value: stage.land!.fogColor },
        near: color(rows[0]),
        middle: color(rows[1]),
        far: color(rows[2]),
        glow: color(glow),
        high: color(high),
        top: color(top),
        star: color(star),
        moon: color(moon),
        uMoon: { value: new Vector3(...palette.wildSky.moonAt).normalize() },
        // Warmest where the light comes from.
        uSun: { value: new Vector3(looks.wild.angle[0], 0, looks.wild.angle[2]).normalize() },
      },
      vertexShader: `
        varying vec3 vWorld;
        varying vec3 vRay;
        void main() {
          vec4 p = modelMatrix * vec4(position, 1.);
          vWorld = p.xyz;
          vRay = p.xyz - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 mist, near, middle, far, glow, high, top, star, moon, uMoon, uSun;
        varying vec3 vWorld, vRay;
        ${NOISE}
        // One pine in every cell: tiers that get narrower, on a trunk.
        float pine(float x, float y, float n, float low, float tall, float seed) {
          float cell = mod(floor(x * n), n), off = (fract(x * n) - .5) * 2.;
          float h = low + (tall - low) * hash(vec2(cell, seed));
          off += (hash(vec2(cell, seed + 4.)) - .5) * .5;
          float up = y / h, tier = fract(up * 4.);
          float half_ = (1. - up) * (.95 - .42 * tier) * step(.14, up) + .07;
          float soft = fwidth(y) * n * .05 + .02;
          return (1. - smoothstep(half_ - soft, half_ + soft, abs(off))) * step(up, 1.);
        }
        float row(vec2 side, float x, float y, float n, float low, float tall, float seed) {
          float trees = max(pine(x, y, n, low, tall, seed), pine(x + .5 / n, y, n, low, tall, seed + 9.));
          // Bushes close the gaps at the foot.
          float hedge = low * (.22 + .3 * noise(side * n * .3 + seed));
          return max(trees, 1. - smoothstep(hedge - .1, hedge + .1, y));
        }
        void main() {
          vec3 ray = normalize(vRay);
          float around = atan(vRay.x, vRay.z) / 6.28318 + .5, y = vWorld.y;
          vec2 side = normalize(vRay.xz);
          float warm = .5 + .5 * dot(side, uSun.xz);
          vec3 c = mix(mix(high, glow, .35 + .65 * warm), high, smoothstep(0., .22, ray.y));
          c = mix(c, top, smoothstep(.16, .5, ray.y));
          vec2 grid = vec2(around * 190., ray.y * 32.), cell = floor(grid);
          float lit = step(.86, hash(cell)) * smoothstep(.12, .3, ray.y);
          vec2 off = fract(grid) - .5 - (vec2(hash(cell + 3.), hash(cell + 5.)) - .5) * .7;
          c += star * lit * (1. - smoothstep(.03, .1, length(off))) * (.6 + .4 * sin(uTime * 1.5 + hash(cell) * 90.));
          float away = acos(clamp(dot(ray, uMoon), -1., 1.));
          c += moon * .3 * exp(-away * 9.);
          c = mix(c, moon, 1. - smoothstep(.066, .07, away));

          float drift = noise(side * 10. + vec2(uTime * .05, y * .35)) + .5 * noise(side * 24. + vec2(y * .8, -uTime * .08));
          c = mix(c, far, row(side, around, y, 50., 5.5, 11.5, 1.));
          c = mix(c, mist, .75 * (1. - smoothstep(2.5, 8., y + drift * 2.)));
          c = mix(c, middle, row(side, around, y, 42., 3.6, 8.2, 2.));
          c = mix(c, mist, .7 * (1. - smoothstep(1.2, 5., y + drift * 1.6)));
          c = mix(c, near, row(side, around, y, 36., 2., 5.6, 3.));
          c = mix(c, mist, 1. - smoothstep(.2, 3.4, y + drift * .9));
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const shape = new CylinderGeometry(HORIZON, HORIZON, TALL + DEEP, 48, 1, true);
    this.mesh = new Mesh(shape, material);
    this.mesh.frustumCulled = false;
    // Last, so nothing is painted that a tree hides.
    this.mesh.renderOrder = 1;
    stage.root.add(this.mesh);
  }
  update(): void {
    const { x, z } = this.stage.camera.position;
    this.mesh.position.set(x, (TALL - DEEP) / 2, z);
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
