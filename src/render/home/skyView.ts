import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector2 } from 'three';
import { shaderTime } from '../engine/frame';
import { NOISE } from '../engine/land';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

const FAR = 250;

/**
 * The sky, and the hills and trees beyond the last ones that are drawn. Only a hunter sees it, because from above there
 * is nothing but land. It is one picture around the camera, in the colors of the hour.
 */
export class SkyView implements View {
  private readonly stage: Stage;
  private readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;

  constructor(stage: Stage) {
    this.stage = stage;
    const { cloud, ridge, star } = palette.huntSky;
    const material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: {
        uTime: shaderTime,
        haze: { value: stage.land!.fogColor },
        zenith: { value: stage.zenith },
        light: stage.land!.uniforms.light!,
        cloud: { value: new Color(cloud) },
        ridge: { value: new Color(ridge) },
        star: { value: new Color(star) },
        /** Where the hunter is, so that hills far away go by slowly. */
        at: { value: new Vector2() },
        night: { value: 0 },
      },
      vertexShader: `
        varying vec3 vRay;
        void main() {
          vRay = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        uniform float uTime, night;
        uniform vec2 at;
        uniform vec3 haze, zenith, light, cloud, ridge, star;
        varying vec3 vRay;
        ${NOISE}
        float hills(vec2 side, float size, float seed) {
          return noise(side * size + seed) * .68 + noise(side * size * 2.7 + seed * 3.) * .32;
        }
        // Round crowns and pines on the ridge, one in every cell.
        float trees(float x, float n, float seed) {
          float cell = floor(x * n), off = abs(fract(x * n) - .5) * 2.;
          float tall = .4 + .6 * hash(vec2(mod(cell, n), seed));
          float pine = 1. - off, crown = sqrt(max(0., 1. - off * off * 1.2));
          return tall * mix(pine, crown, step(.5, hash(vec2(mod(cell, n), seed + 7.))));
        }
        void main() {
          vec3 ray = normalize(vRay);
          float up = ray.y / max(length(ray.xz), .001);
          vec2 side = normalize(ray.xz);
          float around = atan(ray.x, ray.z) / 6.28318 + .5;
          vec3 c = mix(haze, zenith, smoothstep(.1, 1.05, up));

          // Clouds as the ones that throw their shadows on the grass: round, flat below.
          vec2 p = ray.xz / max(ray.y + .22, .05) * 1.5 + uTime * vec2(.006, .004);
          float puff = noise(p * 1.1) * .55 + noise(p * 2.3 + 4.) * .3 + noise(p * 5.1) * .15;
          float there = smoothstep(.5, .57, puff) * smoothstep(.06, .24, up);
          vec3 lit = mix(mix(haze, zenith, .25), cloud * light, .62 + .38 * smoothstep(.55, .72, puff));
          c = mix(c, lit, there * (.85 - .55 * night));

          vec2 grid = vec2(around * 150., up * 26.), cell = floor(grid);
          vec2 off = fract(grid) - .5 - (vec2(hash(cell + 3.), hash(cell + 5.)) - .5) * .7;
          float shines = step(.8, hash(cell)) * smoothstep(.15, .4, up) * (1. - there);
          c += star * night * shines * (1. - smoothstep(.04, .13, length(off))) * (.6 + .4 * sin(uTime * 1.5 + hash(cell) * 90.));

          // Two rows of hills. The closer one has trees on it.
          vec2 drift = at * .004;
          float soft = fwidth(up) * 1.2 + .001;
          float far = .05 + .09 * hills(side + drift * .4, 2.2, 3.);
          c = mix(c, mix(haze, mix(ridge * light, zenith, .35), .26), 1. - smoothstep(far - soft, far + soft, up));
          float close = .008 + .07 * hills(side + drift, 3.4, 11.);
          close += .038 * max(trees(around, 150., 1.), trees(around + .0031, 110., 5.));
          float body = 1. - smoothstep(close - soft, close + soft, up);
          c = mix(c, mix(haze, ridge * light, .3 * smoothstep(-.02, .1, up) + .12), body);
          c = mix(c, haze, 1. - smoothstep(-.02, .035, up));
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new Mesh(new SphereGeometry(FAR, 24, 16), material);
    this.mesh.frustumCulled = false;
    // After everything that is solid, so that nothing is painted which a tree hides.
    this.mesh.renderOrder = -1;
    material.transparent = true;
    this.mesh.visible = false;
    stage.root.add(this.mesh);
  }
  update(): void {
    const { mesh, stage } = this;
    mesh.visible = stage.eyes > 0;
    if (!mesh.visible) return;
    const { position } = stage.camera;
    mesh.position.copy(position);
    const { at, night } = mesh.material.uniforms;
    (at!.value as Vector2).set(position.x, position.z);
    night!.value = Math.max(0, (stage.glow - 0.8) * 5) * (1 - stage.overcast);
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
