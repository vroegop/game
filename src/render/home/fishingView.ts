import type { Group } from 'three';
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Line,
  LineBasicMaterial,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import type { FishingSpot } from '../../core/home/fishing';
import { HOME_RIVER } from '../../core/home/island';
import type { Vec2 } from '../../core/math';
import { Rng } from '../../core/rng';
import { fish } from '../craft/food';
import { ease, frame, now, random, shaderTime, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import type { HeroView } from './heroView';

const WATER = -0.22;
const SEA = -0.52;
/** Points along the line, which hangs a little. */
const KNOTS = 9;
const SPLASH = [palette.river.foam, palette.river.shallow];

/** Rippling water where fish are, and the line, the float and the catch. */
export class FishingView implements View {
  private readonly stage: Stage;
  private readonly hero: HeroView;
  private readonly pools: { spot: FishingSpot; mesh: Mesh<PlaneGeometry, ShaderMaterial> }[];
  private readonly float: Group;
  private readonly line: Line<BufferGeometry, LineBasicMaterial>;
  private readonly catch = fish();
  /** The height of the float, which goes under at a bite. */
  private sunk = 0;
  /** Height of the water that the hero fishes in. */
  private water = WATER;

  constructor(stage: Stage, hero: HeroView) {
    this.stage = stage;
    this.hero = hero;
    const { spots } = stage.game.home.fishing;
    this.pools = spots.map((spot) => {
      const size = spot.half * 1.75;
      const mesh = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), ripples(stage));
      mesh.position.set(spot.x, WATER + 0.03, spot.z);
      return { spot, mesh };
    });
    this.reeds(spots);
    this.float = stage.models.make('float', 0.62, false);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(KNOTS * 3), 3));
    this.line = new Line(
      geometry,
      new LineBasicMaterial({ color: palette.white, transparent: true, opacity: 0.75 }),
    );
    this.line.frustumCulled = false;
    this.float.visible = this.line.visible = this.catch.visible = false;
    stage.root.add(...this.pools.map((p) => p.mesh), this.float, this.line, this.catch);

    stage.on('floatLands', ({ at }) => this.splash(at, 8));
    stage.on('fishBites', ({ at }) => this.splash(at, 14));
    stage.on('fishGone', ({ at }) => this.splash(at, 5));
    stage.on('fishCaught', ({ at, to, atSea }) => this.fly(at, to, atSea ? 1.8 : 1.25));
  }

  update(): void {
    const { fishing } = this.stage.game.home;
    for (const { spot, mesh } of this.pools) {
      const { strength } = mesh.material.uniforms;
      strength!.value += ((spot.fish ? 0.45 + spot.fish * 0.11 : 0) - strength!.value) * smooth(3);
      mesh.visible = strength!.value > 0.02;
      if (spot.fish && now(0.16))
        this.splash({ x: spot.x + random(-0.5, 0.5), z: spot.z + random(-0.5, 0.5) }, 4);
    }
    this.fish(fishing.phase, fishing.float);
  }
  dispose(): void {
    for (const { mesh } of this.pools) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.line.geometry.dispose();
    this.line.material.dispose();
  }

  private fish(phase: string | null, at: Vec2): void {
    const inWater = phase === 'wait' || phase === 'bite';
    this.float.visible = this.line.visible = inWater;
    if (!inWater) return;
    this.water = this.stage.game.home.fishing.spot?.sea ? SEA : WATER;
    const { time } = frame;
    const biting = phase === 'bite';
    this.sunk += ((biting ? 0.17 : 0) - this.sunk) * smooth(biting ? 22 : 8);
    const wobble = biting ? 0.1 : 0.03;
    this.float.position.set(
      at.x + Math.sin(time * 19) * (biting ? 0.06 : 0),
      this.water + 0.07 - this.sunk + Math.sin(time * (biting ? 17 : 2.6)) * wobble * 0.6,
      at.z,
    );
    this.float.rotation.z = Math.sin(time * (biting ? 21 : 2)) * wobble * 2;
    if (biting && now(14)) this.splash(at, 2);
    const tip = this.hero.rodTip();
    const place = this.line.geometry.getAttribute('position');
    const { x, y, z } = this.float.position;
    const sag = biting ? 0.05 : 0.5;
    for (let i = 0; i < KNOTS; i++) {
      const k = i / (KNOTS - 1);
      place.setXYZ(
        i,
        tip.x + (x - tip.x) * k,
        tip.y + (y + 0.18 - tip.y) * k - Math.sin(k * Math.PI) * sag,
        tip.z + (z - tip.z) * k,
      );
    }
    place.needsUpdate = true;
  }
  /** Out of the water in a bow, into the hero's arms. */
  private fly(from: Vec2, to: Vec2, size: number): void {
    const { stage, catch: caught } = this;
    this.splash(from, 22);
    caught.visible = true;
    stage.tween(
      0.6,
      (k) => {
        caught.position.set(
          from.x + (to.x - from.x) * k,
          this.water + (1.3 - this.water) * k + Math.sin(k * Math.PI) * 1.7,
          from.z + (to.z - from.z) * k,
        );
        caught.rotation.set(Math.PI / 2, k * 9, Math.sin(k * 26) * 0.4);
        caught.scale.setScalar(size * (k > 0.8 ? 1 - ease.inOut((k - 0.8) / 0.2) * 0.9 : 1));
      },
      () => (caught.visible = false),
    );
  }
  private splash({ x, z }: Vec2, n: number): void {
    this.stage.chips.burst({ x, y: this.water + 0.05, z }, SPLASH, n, {
      speed: 1.2,
      up: 2.4,
      size: 0.1,
      life: 0.5,
      gravity: 7,
      spread: 0.12,
    });
  }
  /** Reeds show from afar where the fish are. */
  private reeds(spots: readonly FishingSpot[]): void {
    const rng = new Rng(5);
    const flock = this.stage.flock(this.stage.models.parts('reeds'), {
      room: spots.length * 6,
      cast: false,
      small: true,
    });
    for (const spot of spots)
      for (let i = 0; i < 6; i++) {
        const { points } = HOME_RIVER;
        const middle = points.indexOf(HOME_RIVER.nearest(spot));
        // Upstream and downstream, so the bank in front of the water stays free.
        const point = points[Math.max(0, Math.min(points.length - 1, middle + (i % 2 ? 4 : -4)))]!;
        const at = HOME_RIVER.bank(point, i < 3 ? 1 : -1, -rng.range(0.1, 0.4));
        flock.add(
          at.x + rng.range(-0.25, 0.25),
          WATER - 0.1,
          at.z + rng.range(-0.25, 0.25),
          rng.range(0, 6),
          rng.range(3.6, 5),
        );
      }
  }
}

/** Rings that run outward, stronger when there are more fish. */
function ripples(stage: Stage): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: {
      uTime: shaderTime,
      light: stage.land!.uniforms.light!,
      foam: { value: new Color(palette.river.foam) },
      strength: { value: 0 },
    },
    vertexShader: `
      varying vec2 vPlace;
      void main() {
        vPlace = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float uTime, strength;
      uniform vec3 light, foam;
      varying vec2 vPlace;
      float ring(vec2 p, float phase) {
        float k = fract(uTime * .33 + phase);
        return smoothstep(.09, .02, abs(length(p) - k * .62)) * (1. - k) * smoothstep(0., .15, k);
      }
      void main() {
        float a = ring(vPlace - vec2(-.24, .12), 0.) + ring(vPlace - vec2(.26, -.2), .37) + ring(vPlace - vec2(.1, .3), .71);
        a *= smoothstep(1., .75, length(vPlace)) * strength;
        gl_FragColor = vec4(foam * light, min(a, .85));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
