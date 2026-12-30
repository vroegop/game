import {
  Color,
  DataTexture,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RedFormat,
  ShaderMaterial,
  Vector3,
} from 'three';
import { WORLD } from '../../core/data';
import { CHART_CELLS } from '../../core/home/explore';
import { frame, shaderTime } from '../engine/frame';
import { NOISE } from '../engine/land';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** Large enough to cover the picture when the camera is all the way out. */
const SIZE = 700;
/** The clouds lie flat over everything, so nothing may stand out above them. */
const HEIGHT = 2;
/** How much of a square clears up in a second. */
const CLEARS = 255 * 1.4;

/** Clouds over what the player has not seen, as on the map. From close by there is nothing to hide. */
export class CloudsView implements View {
  private readonly stage: Stage;
  private readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly picture: DataTexture;
  private readonly clear: Uint8Array<ArrayBuffer>;
  private version = -1;

  constructor(stage: Stage) {
    this.stage = stage;
    const { seen } = stage.game.home.explorer;
    this.clear = Uint8Array.from(seen, (is) => is * 255);
    this.picture = new DataTexture(this.clear, CHART_CELLS, CHART_CELLS, RedFormat);
    // Rows of single bytes, whatever their number.
    this.picture.unpackAlignment = 1;
    this.picture.minFilter = this.picture.magFilter = LinearFilter;
    this.picture.needsUpdate = true;
    const [light, middle, dark] = palette.chart.fog;
    const material = new ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: shaderTime,
        uSeen: { value: this.picture },
        uWorld: { value: new Vector3(WORLD.x, WORLD.z, WORLD.size) },
        uThere: { value: 0 },
        light: stage.land!.uniforms.light!,
        bright: { value: new Color(light) },
        middle: { value: new Color(middle) },
        dark: { value: new Color(dark) },
      },
      vertexShader: `
        varying vec2 vLand;
        void main() {
          vec4 p = modelMatrix * vec4(position, 1.);
          vLand = p.xz;
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: `
        uniform float uTime, uThere;
        uniform sampler2D uSeen;
        uniform vec3 uWorld, light, bright, middle, dark;
        varying vec2 vLand;
        ${NOISE}
        float seen(vec2 p) {
          vec2 at = (p - uWorld.xy) / uWorld.z;
          vec2 inside = step(vec2(0.), at) * step(at, vec2(1.));
          return texture2D(uSeen, at).r * inside.x * inside.y;
        }
        float puffs(vec2 p) {
          return noise(p * .11 + uTime * .02) * .55 + noise(p * .27 - uTime * .03) * .3 + noise(p * .7) * .15;
        }
        void main() {
          float n = puffs(vLand);
          // The border curls like a cloud.
          float hidden = 1. - seen(vLand + (vec2(n, puffs(vLand + 40.)) - .5) * 14.);
          float there = smoothstep(.3, .62, hidden + (n - .5) * .3) * uThere;
          if (there < .004) discard;
          // Lit from the side: brighter where the cloud gets thinner towards the light.
          float slope = n - puffs(vLand + vec2(1.6, 1.6));
          vec3 c = mix(middle, bright, smoothstep(.3, .62, n));
          c = mix(c, dark, smoothstep(.0, .12, -slope) * .45);
          gl_FragColor = vec4(c * mix(light, vec3(1.), .25), there);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new Mesh(new PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), material);
    this.mesh.position.y = HEIGHT;
    this.mesh.frustumCulled = false;
    // After everything else that can be seen through.
    this.mesh.renderOrder = 10;
    stage.root.add(this.mesh);
  }

  update(): void {
    const { stage, mesh } = this;
    const { hero, explorer } = stage.game.home;
    // They are there before the picture gets wide enough to show what they hide.
    const there = Math.min(1, stage.overview * 5);
    mesh.visible = there > 0.01;
    mesh.material.uniforms.uThere!.value = there;
    mesh.position.x = hero.position.x;
    mesh.position.z = hero.position.z;
    if (explorer.version === this.version) return;
    if (this.clearUp(explorer.seen)) this.version = explorer.version;
  }
  dispose(): void {
    this.picture.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  /** Clouds fade from what was just seen. True when they are all gone from there. */
  private clearUp(seen: Uint8Array): boolean {
    const { clear, stage } = this;
    const step = stage.overview ? Math.ceil(CLEARS * frame.delta) : 255;
    let done = true;
    for (let i = 0; i < clear.length; i++) {
      if (!seen[i] || clear[i] === 255) continue;
      clear[i] = Math.min(255, clear[i]! + step);
      if (clear[i]! < 255) done = false;
    }
    this.picture.needsUpdate = true;
    return done;
  }
}
