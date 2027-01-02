import {
  Color,
  DirectionalLight,
  Fog,
  Frustum,
  Group,
  HemisphereLight,
  type Mesh,
  type Object3D,
  type PerspectiveCamera,
  PointLight,
  type Scene,
  Sphere,
  Vector3,
} from 'three';
import type { Game } from '../../core/game';
import type { GameEvents } from '../../core/gameEvents';
import type { Area } from '../../core/home/relief';
import type { Heights } from './heights';
import { clamp, lerp, type Vec2 } from '../../core/math';
import { HOURS, looks, palette, type Look, type LookId } from '../palette';
import { calm, ease, frame, random } from './frame';
import { Assortment } from './assortment';
import { upClose } from './detail';
import { fineReach, Flock, SQUARE, squareKey, type FlockOptions } from './flock';
import type { Part } from './geometry';
import type { Land } from './land';
import type { Models } from './models';
import { Chips, Sparks, type Halo, type Point } from './particles';
import { frustumOf, sight, updateSight } from './sight';

/** Something that draws a part of the simulation. It reads the simulation and never changes it. */
export interface View {
  update?: () => void;
  dispose?: () => void;
}
export interface Tween {
  age: number;
  readonly length: number;
  readonly step: (k: number) => void;
  readonly done: (() => void) | undefined;
}

interface Options {
  scene: Scene;
  camera: PerspectiveCamera;
  models: Models;
  game: Game;
  fov: number;
  /** Half the width of the area with shadows. */
  shadow: number;
  fog?: readonly [near: number, far: number];
  /** Hills. Without them all ground is flat. */
  relief?: Heights;
}

const mixed = new Color();
const angleA = new Vector3();
const projected = new Vector3();
const inView = new Frustum();
/** Things in here may throw a shadow that shows. */
const throwing = new Frustum();
const seen = new Sphere();
const CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;
/** How far things are drawn without fog, and where the fog of a world without any begins. */
const HORIZON = 170;
const NO_FOG = [4000, 8000] as const;
/** From inside the forest things get a coarse shape and lose their shadow this far away, and small things are gone. */
const CLOSE_BY = { shaped: 21, small: 34 };
/** How far copies have their finest shape, also on a slow phone. */
const FINE = { all: 8, light: 6 };
const TALLEST = 14;
/** Room for wide things and their shadows beside a square. */
const MARGIN = 10;
const square = new Sphere(new Vector3(), SQUARE * Math.SQRT1_2 + MARGIN + 4);

/**
 * What the views of one world share: light, particles, small animations and the camera shake. A
 * world makes its own stage and throws it away when it closes, so nothing carries over.
 */
export class Stage {
  readonly root = new Group();
  readonly models: Models;
  readonly game: Game;
  readonly camera: PerspectiveCamera;
  readonly relief: Heights | null;
  readonly chips = new Chips((x, z) => this.heightAt(x, z));
  readonly sparks = new Sparks((x, z) => this.heightAt(x, z));
  /** The one real lamp. It moves to the lamp or fire that is nearest to the hero. */
  readonly lamp = new PointLight(palette.pointLight, 0, 11, 1.5);
  /** How dark it is, 0 to 1. */
  glow = 0;
  /** The part of the world in the last picture. */
  ground = { left: 0, right: 0, top: 0, bottom: 0 };
  /** The part of the world with grass and other small things, when that is less than what is in the picture. */
  close: Area | null = null;
  /** How far the camera is zoomed out, 0 to 1. The camera of the world sets it. */
  overview = 0;
  /** How far the camera is down in the eyes of the hero, 0 to 1. The camera of the world sets it. */
  eyes = 0;
  /** Set by the world, because the water takes on the color of the light. */
  land: Land | null = null;

  /** How dark a storm makes it, and how bright its lightning is, 0 to 1. The world sets them. */
  overcast = 0;
  flash = 0;

  private readonly scene: Scene;
  private readonly sky = new Color();
  private readonly fog: Fog;
  private readonly hasFog: boolean;
  /** The sky high up. Its edge has the color of the fog. */
  readonly zenith = new Color();
  private readonly sun = new DirectionalLight();
  private readonly rim = new DirectionalLight();
  private readonly fill = new HemisphereLight();
  private readonly sunAngle = new Vector3(0, 1, 0);
  private readonly flocks: Flock[] = [];
  private readonly assortments: { dispose(): void; settle(area: Area): void }[] = [];
  private readonly tweens = new Set<Tween>();
  private readonly offs: (() => void)[] = [];
  private shaking = 0;
  private reach: number;

  constructor({ scene, camera, models, game, fov, shadow, fog, relief }: Options) {
    this.scene = scene;
    this.camera = camera;
    this.models = models;
    this.game = game;
    this.relief = relief ?? null;
    this.reach = shadow;
    // Every world has fog, so that it can come up without new shaders.
    this.hasFog = !!fog;
    this.fog = new Fog(palette.white, ...(fog ?? NO_FOG));
    scene.background = this.sky;
    scene.fog = this.fog;
    camera.fov = fov;
    camera.near = 0.5;
    camera.far = 320;
    camera.updateProjectionMatrix();
    const { sun, rim, root } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 3;
    sun.shadow.getFrustum = () => throwing;
    Object.assign(sun.shadow.camera, {
      left: -shadow,
      right: shadow,
      top: shadow,
      bottom: -shadow,
      near: 1,
      far: 130,
    });
    root.add(this.fill, sun, sun.target, rim, rim.target, this.lamp, this.chips.object, this.sparks.object);
    scene.add(root);
  }

  // ---------- Hills ----------

  /** How high the ground is. Everything else that takes a height counts it from there. */
  heightAt(x: number, z: number): number {
    return this.relief?.height(x, z) ?? 0;
  }
  /** How far something this wide sinks into a slope, so that none of it hangs in the air. */
  footing({ x, z }: Vec2, r: number): number {
    return this.relief?.footing(x, z, r) ?? 0;
  }
  /** Puts things in the world. Their height counts from the ground beneath them, wherever they go. */
  stand(...objects: Object3D[]): void {
    for (const object of objects) this.follow(object, object.position);
  }
  /** The same for something that belongs to a place other than its own middle. */
  standAt(at: Vec2, object: Object3D): void {
    this.follow(object, at);
  }
  /** The same for something flat, which leans with the ground. */
  lay(...objects: Object3D[]): void {
    for (const object of objects) this.follow(object, object.position, true);
  }
  private follow(object: Object3D, at: Vec2, leans = false): void {
    const { relief } = this;
    this.root.add(object);
    if (!relief) return;
    const compose = object.updateMatrix.bind(object);
    object.updateMatrix = () => {
      compose();
      const { elements } = object.matrix;
      if (leans) {
        // Every point goes up as far as the slope does there.
        const [dx, dz] = relief.slope(at.x, at.z);
        for (const i of [0, 4, 8]) elements[i + 1]! += elements[i]! * dx + elements[i + 2]! * dz;
      }
      elements[13] += relief.height(at.x, at.z);
    };
  }
  /** Lays a wide flat mesh over the hills. Its geometry lies on its side, as in `craft/marks.ts`, with a corner every few paces. */
  drape(mesh: Mesh): void {
    const { relief } = this;
    const { x, z } = mesh.position;
    const key = `${x},${z},${relief?.version}`;
    if (!relief || mesh.userData.draped === key) return;
    mesh.userData.draped = key;
    mesh.frustumCulled = false;
    const corners = mesh.geometry.getAttribute('position');
    for (let i = 0; i < corners.count; i++)
      corners.setZ(i, relief.height(x + corners.getX(i), z - corners.getY(i)));
    corners.needsUpdate = true;
  }
  /** After the ground changed in a part of the world. */
  settle(area: Area): void {
    this.land?.settle(area);
    for (const things of [...this.flocks, ...this.assortments]) things.settle(area);
  }

  /** Many copies of one model, for as long as this world is open. */
  flock(parts: readonly Part[], options?: FlockOptions): Flock {
    const flock = new Flock(parts, options, this.relief);
    this.flocks.push(flock);
    this.root.add(flock.object);
    return flock;
  }

  /** Different models with a few copies each, together in one draw call per material. */
  assortment<Id extends string>(
    models: ReadonlyMap<Id, readonly Part[]>,
    options?: { cast?: boolean; farCells?: number },
  ): Assortment<Id> {
    const assortment = new Assortment(models, options, this.relief);
    this.assortments.push(assortment);
    this.root.add(assortment.object);
    return assortment;
  }

  /** Listens to the simulation for as long as this world is open. */
  on<K extends keyof GameEvents>(type: K, handler: (event: GameEvents[K]) => void): void {
    this.offs.push(this.game.events.on(type, handler));
  }

  // ---------- Light ----------

  /** The light between two looks. */
  blend(from: LookId, to: LookId, k: number): void {
    const a: Look = looks[from];
    const b: Look = looks[to];
    const mix = (target: Color, key: 'sky' | 'zenith' | 'sun' | 'up' | 'down' | 'rim' | 'sea') =>
      target.set(a[key]).lerp(mixed.set(b[key]), k);
    mix(this.sky, 'sky');
    mix(this.zenith, 'zenith');
    this.fog.color.copy(this.sky);
    mix(this.sun.color, 'sun');
    mix(this.fill.color, 'up');
    mix(this.fill.groundColor, 'down');
    mix(this.rim.color, 'rim');
    this.sun.intensity = lerp(a.sunPower, b.sunPower, k);
    this.fill.intensity = lerp(a.fill, b.fill, k);
    this.rim.intensity = lerp(a.rimPower, b.rimPower, k);
    this.glow = lerp(a.glow, b.glow, k);
    angleA.set(...a.angle).normalize();
    this.sunAngle
      .set(...b.angle)
      .normalize()
      .lerp(angleA, 1 - k)
      .normalize();
    if (this.land) mix(this.land.light, 'sea');
    this.cloudOver();
    if (!this.land) return;
    this.land.fogColor.copy(this.sky);
    if (this.hasFog) this.land.fogRange.set(this.fog.near, this.fog.far);
  }
  /** Lets the distance fade, for as long as somebody asks every frame. Without a range there is none. */
  haze(range: readonly [near: number, far: number] | null): void {
    [this.fog.near, this.fog.far] = range ?? NO_FOG;
  }
  /** Clouds take most of the color out of the light, and lightning brings it back for a moment. */
  private cloudOver(): void {
    const { sky, sun, fill, rim, overcast: k, flash, land } = this;
    if (k < 0.001) return;
    const { storm } = looks;
    // The night is dark enough by itself.
    const part = k * (1 - 0.35 * clamp((this.glow - 0.75) * 4, 0, 1));
    sky.lerp(mixed.set(storm.sky), part);
    this.zenith.lerp(mixed.set(storm.zenith), part);
    this.fog.color.copy(sky);
    sun.color.lerp(mixed.set(storm.sun), part);
    fill.color.lerp(mixed.set(storm.up), part);
    fill.groundColor.lerp(mixed.set(storm.down), part);
    rim.color.lerp(mixed.set(storm.rim), part);
    land?.light.lerp(mixed.set(storm.sea), part);
    sun.intensity = lerp(sun.intensity, storm.sunPower, part);
    fill.intensity = lerp(fill.intensity, storm.fill, part);
    rim.intensity = lerp(rim.intensity, storm.rimPower, part);
    this.glow = Math.max(this.glow, lerp(this.glow, storm.glow, k));
    if (flash < 0.01) return;
    mixed.set(palette.storm.flash);
    sky.lerp(mixed, flash * 0.6);
    this.zenith.lerp(mixed, flash * 0.4);
    fill.color.lerp(mixed, flash);
    land?.light.lerp(mixed, flash * 0.7);
    fill.intensity += flash * 1.9;
  }
  /** The light at a part of the day, 0 to 1. */
  daylight(part: number): void {
    let i = HOURS.length - 2;
    while (HOURS[i]![0] > part) i -= 1;
    const [start, from] = HOURS[i]!;
    const [end, to] = HOURS[i + 1]!;
    this.blend(from, to, ease.inOut((part - start) / (end - start)));
  }
  /** Puts the area with shadows around a place. It moves in whole steps, so shadow edges stay still. */
  lightAt(x: number, z: number, reach = this.reach): void {
    const { sun, rim, sunAngle } = this;
    if (Math.abs(reach - this.reach) > 0.01) {
      this.reach = reach;
      Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
      sun.shadow.camera.updateProjectionMatrix();
    }
    const y = Math.round(this.heightAt(x, z));
    sun.target.position.set(Math.round(x * 2) / 2, y, Math.round(z * 2) / 2);
    sun.position.copy(sun.target.position).addScaledVector(sunAngle, 60);
    rim.target.position.copy(sun.target.position);
    rim.position.copy(sun.target.position).add(mixedOffset.set(-sunAngle.x * 40, 22, -sunAngle.z * 40 - 12));
  }
  /** A soft light round something. Returns how to remove it. */
  halo(at: Point, color: string, size: number, always = false): () => void {
    const { halos } = this.sparks;
    const halo: Halo = {
      x: at.x,
      y: at.y,
      z: at.z,
      color: new Color(color),
      size,
      always,
      phase: random(0, 9),
    };
    halos.push(halo);
    return () => {
      const i = halos.indexOf(halo);
      if (i >= 0) halos.splice(i, 1);
    };
  }

  /** The same around something that moves. */
  haloOn(at: Readonly<Point>, color: string, size: number): () => void {
    const off = this.halo(at, color, size, true);
    const halo = this.sparks.halos.at(-1)!;
    for (const key of ['x', 'y', 'z'] as const) Object.defineProperty(halo, key, { get: () => at[key] });
    return off;
  }

  // ---------- Movement ----------

  /** Runs `step` from 0 to 1 in some seconds of game time. */
  tween(length: number, step: (k: number) => void, done?: () => void): Tween {
    const tween = { age: 0, length, step, done };
    this.tweens.add(tween);
    return tween;
  }
  stop(tween: Tween | null | undefined): void {
    if (tween) this.tweens.delete(tween);
  }
  after(seconds: number, run: () => void): Tween {
    return this.tween(seconds, () => undefined, run);
  }
  /** Something appears with a little bounce. */
  pop(object: Object3D, size = 1): void {
    object.scale.setScalar(0.01);
    this.tween(0.45, (k) => object.scale.setScalar(Math.max(0.01, size * ease.back(k))));
  }
  shake(amount: number): void {
    if (!calm) this.shaking = Math.min(0.55, this.shaking + amount);
  }
  dust(at: Point, n = 12, size = 0.35): void {
    this.chips.burst(at, palette.dust, n, { speed: 3.5, up: 1.6, size, life: 0.7, gravity: 1, spread: 0.5 });
  }

  /** Where a place in the world, `y` above the ground, is on the page, in CSS pixels. Null when it is behind the camera. */
  toScreen(x: number, y: number, z: number): { x: number; y: number } | null {
    return this.pageOf(projected.set(x, y + this.heightAt(x, z), z));
  }
  /** The same for a point of the world itself, such as the tip of something that is held. */
  pageOf(at: Vector3): { x: number; y: number } | null {
    const v = projected.copy(at).project(this.camera);
    if (v.z >= 1) return null;
    return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight };
  }

  /** Whether something this large was in the last picture. Leave room for its shadow. */
  sees({ x, y, z }: Point, radius: number): boolean {
    seen.center.set(x, y + this.heightAt(x, z), z);
    seen.radius = radius;
    return inView.intersectsSphere(seen);
  }

  // ---------- Every frame ----------

  /** Runs before the views, so they can overrule a tween. */
  animate(): void {
    for (const tween of [...this.tweens]) {
      if (!this.tweens.has(tween)) continue;
      tween.age += frame.delta;
      const k = clamp(tween.age / tween.length, 0, 1);
      tween.step(k);
      if (k < 1) continue;
      this.tweens.delete(tween);
      tween.done?.();
    }
  }
  /** Runs after the views, when the camera is in place. */
  finish(pixels: number): void {
    this.chips.update();
    this.sparks.update(this.glow, pixels);
    this.cull();
    this.shaking *= Math.exp(-7 * frame.delta);
    if (this.shaking < 0.002) return;
    const { position } = this.camera;
    position.x += random(-this.shaking, this.shaking);
    position.y += random(-this.shaking, this.shaking);
  }
  private cull(): void {
    const { camera, fog } = this;
    updateSight(camera, this.sunAngle);
    frustumOf(sight.lens ?? camera, inView);
    frustumOf(sight.shadows!, throwing);
    // Nothing can be seen behind the fog.
    inView.planes[4]!.constant -= Math.max(0, camera.far - fog.far);
    const squares = this.squaresInView();
    const { x, z } = camera.position;
    upClose.value = sight.light ? 0 : this.eyes;
    const close = this.eyes > 0.5 ? { ...CLOSE_BY, x, z } : null;
    fineReach.value = sight.light ? FINE.light : FINE.all;
    const { small } = CLOSE_BY;
    this.close = close && { left: x - small, right: x + small, top: z - small, bottom: z + small };
    // One in each frame, while the camera comes down.
    if (this.eyes > 0)
      (['beyond', 'fine'] as const).some((how) => this.flocks.some((flock) => flock.sharpen(how)));
    for (const flock of this.flocks) flock.cull(inView, squares, this.overview, close);
  }
  /** The parts of the ground on the screen, with a margin for what stands beside them. */
  private squaresInView(): number[] {
    const { camera, fog } = this;
    const { x: eyeX, y: eyeY, z: eyeZ } = camera.position;
    const most = Math.min(fog.far, HORIZON);
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [u, v] of CORNERS) {
      const ray = projected.set(u, v, 0.5).unproject(camera).sub(camera.position).normalize();
      for (const height of [0, TALLEST]) {
        const to = ray.y < 0 ? (height - eyeY) / ray.y : Infinity;
        const length = Math.min(most, Math.max(0, to));
        const [x, z] = [eyeX + ray.x * length, eyeZ + ray.z * length];
        [left, right] = [Math.min(left, x), Math.max(right, x)];
        [top, bottom] = [Math.min(top, z), Math.max(bottom, z)];
      }
    }
    this.ground = { left, right, top, bottom };
    this.land?.show(this.ground);
    const first = (v: number) => Math.floor((v - MARGIN) / SQUARE);
    const last = (v: number) => Math.floor((v + MARGIN) / SQUARE);
    const squares: number[] = [];
    for (let i = first(left); i <= last(right); i++)
      for (let j = first(top); j <= last(bottom); j++) {
        square.center.set((i + 0.5) * SQUARE, 3, (j + 0.5) * SQUARE);
        if (inView.intersectsSphere(square)) squares.push(squareKey(i, j));
      }
    return squares;
  }
  dispose(): void {
    for (const off of this.offs) off();
    Object.assign(sight, { spot: null, underRoof: null, lens: null, shadows: null });
    for (const things of [...this.flocks, ...this.assortments]) things.dispose();
    this.scene.remove(this.root);
    this.scene.background = null;
    this.scene.fog = null;
    this.sun.dispose();
    this.chips.dispose();
    this.sparks.dispose();
    this.land?.dispose();
  }
}
const mixedOffset = new Vector3();
