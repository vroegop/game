import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  type Group,
  Line,
  LineBasicMaterial,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import type { Fishing, FishingSpot } from '../../core/home/fishing';
import { HOME_RIVER } from '../../core/home/island';
import type { Vec2 } from '../../core/math';
import { Rng } from '../../core/rng';
import { BAITS, type FishId } from '../../core/data';
import { showsCircle } from '../../app/circles';
import { pops } from '../../app/pops';
import { fishOf } from '../craft/fish';
import { ease, frame, now, random, shaderTime, smooth } from '../engine/frame';
import { tint } from '../engine/models';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { drawClosing } from './closingRing';
import type { HeroView } from './heroView';

const WATER = -0.22;
const SEA = -0.52;
/** Points along the line, which hangs a little. */
const KNOTS = 9;
/** As deep as a fish pulls the float, and where the water hides it. */
const DEEP = 0.7;
const GONE = 0.4;
/** It has to be read from a phone at arm's length. */
const FLOAT = 1.05;
const SPLASH = [palette.river.foam, palette.river.shallow];

/** A streak shows from the second catch in a row. */
const perfect = (streak: number) => (streak > 1 ? `Perfect! ${streak} in a row` : 'Perfect!');

/** Rippling water where fish are, and the line, the float and the catch. */
export class FishingView implements View {
  private readonly stage: Stage;
  private readonly hero: HeroView;
  private readonly pools: { spot: FishingSpot; mesh: Mesh<PlaneGeometry, ShaderMaterial> }[];
  private readonly float: Group;
  private readonly line: Line<BufferGeometry, LineBasicMaterial>;
  /** Every kind that was caught, and the gem. They are made when they are needed. */
  private readonly catches = new Map<FishId | 'gem', Group>();
  /** How deep the float is, which goes under when a fish pulls. */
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
    this.float = stage.models.make('float', FLOAT, false);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(KNOTS * 3), 3));
    this.line = new Line(
      geometry,
      new LineBasicMaterial({ color: palette.white, transparent: true, opacity: 0.75 }),
    );
    this.line.frustumCulled = false;
    this.float.visible = this.line.visible = false;
    stage.root.add(...this.pools.map((p) => p.mesh), this.float, this.line);

    stage.on('floatLands', ({ at }) => this.splash(at, 8));
    stage.on('fishBites', ({ at }) => this.splash(at, 6));
    stage.on('floatSinks', ({ at }) => this.splash(at, 30));
    stage.on('fishGone', ({ at, early, fight }) => {
      this.splash(at, 5);
      const miss = early ? 'Too early' : 'Too late';
      this.say(at, fight === 'lost' ? 'It broke free' : miss, 'plain');
    });
    // Above the words about the miss. After a catch the number at the button says enough.
    stage.on('baitUsed', ({ at, bait, caught }) => {
      if (!caught) this.say(at, `${BAITS[bait].name} eaten`, 'plain');
    });
    stage.on('fishFights', ({ at, first }) => {
      this.say(at, first ? 'A big one!' : 'Perfect!', 'gold');
      this.splash(at, 26);
      stage.shake(0.05);
    });
    stage.on('fishCaught', ({ at, to, fish, streak }) => {
      this.say(at, perfect(streak), 'gold');
      this.fly(fish, at, to, 1.4);
    });
    stage.on('gemsFished', ({ at, to, n, streak }) => {
      this.say(at, perfect(streak), 'gold');
      this.fly('gem', at, to, n > 1 ? 1.5 : 1.1);
      stage.sparks.burst({ x: at.x, y: 0.6, z: at.z }, [palette.gem, palette.gemLight], 24);
    });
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
    this.fish(fishing);
    this.drawRing(fishing);
  }
  dispose(): void {
    for (const { mesh } of this.pools) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.line.geometry.dispose();
    this.line.material.dispose();
  }

  /** Only for who wants it: the float says the same. */
  private drawRing({ phase, float, left, wait, window: open, warning, perfect: now }: Fishing): void {
    const isOn = phase === 'wait' && showsCircle('fishing');
    drawClosing(
      'cast-ring',
      isOn ? this.stage.toScreen(float.x, this.water + 0.15, float.z) : null,
      isOn ? { left, ring: wait, window: open, soon: warning, now } : null,
    );
  }
  private say(at: Vec2, text: string, tone: 'plain' | 'gold'): void {
    const screen = this.stage.toScreen(at.x, 1, at.z);
    if (screen) pops.emit('float', { ...screen, text, tone });
  }

  /** The float tells everything: it lies still, it jiggles when a fish comes, and it is gone when one pulls. */
  private fish({ phase, float: at, atSea, warning, perfect: under }: Fishing): void {
    const inWater = phase === 'wait' || phase === 'lost' || phase === 'tug';
    this.float.visible = this.line.visible = inWater;
    if (!inWater) {
      this.sunk = 0;
      return;
    }
    this.water = atSea ? SEA : WATER;
    const { time } = frame;
    const jiggles = warning && !under;
    // Between two pulls a big fish drags it from side to side.
    const dragged = phase === 'tug' ? Math.sin(time * 9) * 0.3 : 0;
    this.sunk += ((under ? DEEP : 0) - this.sunk) * smooth(under ? 24 : 9);
    const dips = jiggles ? Math.abs(Math.sin(time * 15)) * 0.16 : 0;
    this.float.position.set(
      at.x + dragged + (jiggles ? Math.sin(time * 23) * 0.07 : 0),
      this.water + 0.1 - this.sunk - dips + Math.sin(time * 2.6) * 0.02,
      at.z - dragged,
    );
    this.float.rotation.z = jiggles ? Math.sin(time * 19) * 0.45 : Math.sin(time * 2) * 0.06 + dragged;
    this.float.visible = this.sunk < GONE;
    if (jiggles && now(9)) this.splash(at, 2);
    if (under && now(16)) this.splash(at, 2);
    const tight = jiggles || under || phase === 'tug';
    const tip = this.hero.rodTip();
    const place = this.line.geometry.getAttribute('position');
    const { x, z } = this.float.position;
    // The line goes into the water where the float was.
    const y = Math.max(this.float.position.y, this.water - 0.1);
    const sag = tight ? 0.05 : 0.5;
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
  private fly(what: FishId | 'gem', from: Vec2, to: Vec2, size: number): void {
    const { stage } = this;
    const caught = this.caught(what);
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
  private caught(what: FishId | 'gem'): Group {
    let object = this.catches.get(what);
    if (!object) {
      const { models, root } = this.stage;
      object = what === 'gem' ? tint(models.make('gem'), palette.gem, 'solid') : fishOf(what);
      this.catches.set(what, object);
      root.add(object);
    }
    return object;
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
