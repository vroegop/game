import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  Matrix4,
  Mesh,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three';
import type { Lens, Lock, Seam } from '../../core/dungeon/beams';
import type { DungeonRun } from '../../core/dungeon/dungeon';
import { middleOf } from '../../core/dungeon/plan';
import { clamp, distance, type Vec2 } from '../../core/math';
import { amberLump, BEAM_HIGH, lensParts, type LensThing } from '../craft/amberwork';
import { lightFall } from '../craft/lightFall';
import type { Assortment } from '../engine/assortment';
import { frame, now, random, shaderTime, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { beetleWall } from './hallsView';

const { honey, beam } = palette.amberVaults;
/** Light is drawn when the hero is this close to it. */
const CLOSE = 40;
/** How high amber in the way is, and how large a lens is that stands in a fight. */
const LUMP = 2.5;
const LARGE = 1.45;
/** Half as wide as the light looks, with what it does to the air around it. */
const GLOW = 0.55;

interface ShownLens {
  readonly lens: Lens;
  readonly size: number;
  readonly head: number;
  readonly glass: number;
  readonly pointers: readonly number[];
  light: number;
  /** Seconds since somebody struck it. */
  since: number;
  dark: (() => void) | null;
}
interface ShownLock {
  readonly lock: Lock;
  readonly gem: number;
  light: number;
  /** How far its light ran towards the door, 0 to 1. */
  runs: number;
  readonly door: Vec2;
  dark: (() => void) | null;
}
interface ShownSeam {
  readonly seam: Seam;
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  readonly fossils: readonly number[];
  /** What was left of it in the last picture. */
  was: number;
}
const how = new Matrix4();
const more = new Matrix4();
const tint = new Color();
const cool = new Color();

/** Lenses, the light between them, amber that melts in it, and the crystals that it wakes. */
export class BeamsView implements View {
  private readonly stage: Stage;
  private readonly trip: DungeonRun;
  private readonly things: Assortment<LensThing> | null = null;
  private readonly lenses: ShownLens[] = [];
  private readonly locks: ShownLock[] = [];
  private readonly seams: ShownSeam[] = [];
  private readonly falls: { mesh: Mesh; at: Vec2 }[] = [];
  private readonly fallPaint = lightFall(beam[0], 0.3);
  private readonly rays = new Rays();
  private sunstone: { slot: number; at: Vec2 } | null = null;
  private slab: Mesh<BufferGeometry, ShaderMaterial> | null = null;

  constructor(stage: Stage, trip: DungeonRun) {
    this.stage = stage;
    this.trip = trip;
    const { beams, plan } = trip;
    if (!beams.lenses.length) return;
    this.things = stage.assortment(lensParts(), { cast: true });
    for (const lens of beams.lenses) this.addLens(lens);
    for (const lock of beams.locks) this.addLock(lock);
    beams.seams.forEach((seam, n) => this.addSeam(seam, n));
    for (const room of plan.rooms) {
      if (room.theme === 'shaft') {
        const at = middleOf(room);
        this.sunstone = { slot: this.things.of('sunstone').add(at.x, 0, at.z), at };
        this.addFall(at, 3.4);
      }
      if (room.theme !== 'scarab') continue;
      const { x, z } = beetleWall(room);
      const paint = resin(0.3);
      this.slab = new Mesh(amberLump(11.9, 3.2, 15.2, 5), paint);
      this.slab.position.set(x, 0, z - 1.25);
      stage.stand(this.slab);
    }
    stage.root.add(this.rays.mesh);
    this.listen();
  }

  // ---------- Laying out ----------

  private addLens(lens: Lens): void {
    const things = this.things!;
    const { x, z, isSun, splits } = lens;
    const isLarge = !lens.turns.length;
    const size = isLarge ? LARGE : 1;
    things.of('lensFoot').add(x, 0, z, 0, isLarge ? 1.2 : 1);
    const pointer = () => things.of('pointer').add(x, 0, z);
    this.lenses.push({
      ...{ lens, size, light: 0.5, since: 9, dark: null },
      head: things.of('lensHead').add(x, 0, z),
      glass: things.of('lensGlass').add(x, 0, z),
      pointers: splits ? [pointer(), pointer()] : [pointer()],
    });
    if (isSun) this.addFall(lens, 1.5);
  }
  private addLock(lock: Lock): void {
    const { x, z, room } = lock;
    this.things!.of('lock').add(x, 0, z);
    const gem = this.things!.of('lockGem').add(x, 0, z);
    const { passages } = this.trip.plan;
    const door = passages.find(({ from, isCracked }) => from === room && !isCracked)!.out;
    this.locks.push({ lock, gem, light: 0.4, runs: 0, door, dark: null });
  }
  private addSeam(seam: Seam, n: number): void {
    const { x, z, x0, x1, z0, z1, way } = seam;
    // It is a little larger than its place, so that nobody sees a way past it.
    const mesh = new Mesh(amberLump(x1 - x0 + 0.5, z1 - z0 + 0.5, LUMP, n + 3), resin());
    mesh.position.set(x, 0, z);
    this.stage.stand(mesh);
    // A long one caught more than one of them.
    const count = Math.max(1, Math.floor((x1 - x0) / 3.3));
    const copies = this.things!.of('fossil');
    const fossils = Array.from({ length: count }, (_, i) => {
      const at = x0 + ((i + 0.5) / count) * (x1 - x0);
      return copies.add(at, 0, z + (i % 2) * 0.8, way === null ? (i % 3) * 0.35 : -Math.PI / 2, 0.92);
    });
    this.seams.push({ seam, mesh, fossils, was: 0 });
  }
  /** Daylight from a hole in the roof. */
  private addFall(at: Vec2, r: number): void {
    const high = 19;
    const shape = new CylinderGeometry(r * 0.62, r, high, 20, 1, true).translate(0, high / 2, 0);
    const mesh = new Mesh(shape, this.fallPaint);
    mesh.position.set(at.x, 0, at.z);
    this.stage.stand(mesh);
    this.falls.push({ mesh, at });
  }

  private listen(): void {
    const { stage } = this;
    const { sparks, chips } = stage;
    stage.on('lensTurned', ({ at, isFight }) => {
      const shown = this.lenses.find(({ lens }) => lens.x === at.x && lens.z === at.z);
      if (shown) shown.since = 0;
      sparks.burst({ ...at, y: BEAM_HIGH }, [honey[0], palette.gold], isFight ? 22 : 9, {
        speed: 3.4,
        up: 2,
      });
      if (isFight) stage.shake(0.14);
    });
    stage.on('lockLit', ({ at, isLit }) => {
      if (isLit) sparks.burst({ ...at, y: BEAM_HIGH }, beam, 26, { speed: 3.4, up: 4, life: 0.9 });
    });
    const melts = (at: Vec2, n: number, wide: number) => {
      for (let i = 0; i < n; i++) {
        const spot = {
          x: at.x + random(-wide, wide),
          y: random(0.3, 1.9),
          z: at.z + random(-wide, wide) * 0.7,
        };
        chips.burst(spot, [honey[1], honey[0]], 2, { speed: 1.6, up: 2.4, size: 0.17 });
      }
      sparks.burst({ ...at, y: 1.2 }, [honey[0], honey[1]], 26, { speed: 3, up: 5, life: 1 });
    };
    stage.on('amberMelted', ({ at }) => {
      melts(at, 12, 1.4);
      stage.shake(0.12);
    });
    stage.on('shieldMelted', ({ foe }) => melts(foe.body.position, 7, 0.6));
    stage.on('coatMelted', ({ foe }) => {
      melts(foe.body.position, 20, 1.3);
      stage.shake(0.35);
    });
    stage.on('coatHardens', ({ foe }) => {
      const { x, z } = foe.body.position;
      for (let i = 0; i < 24; i++) {
        const a = random(0, Math.PI * 2);
        const far = random(1.6, 2.6);
        const from = { x: x + Math.sin(a) * far, y: random(0.4, 3.4), z: z + Math.cos(a) * far };
        const velocity = [-Math.sin(a) * far * 2, 0, -Math.cos(a) * far * 2] as const;
        sparks.add(from, honey[i % 2]!, { velocity: [...velocity], size: 0.24, life: 0.5 });
      }
    });
    stage.on('foeBurns', ({ foe }) => {
      const { x, z } = foe.body.position;
      sparks.burst({ x, y: BEAM_HIGH, z }, [beam[1], beam[0], palette.goldDeep], 12, { speed: 2.6, up: 4 });
    });
  }

  // ---------- Every frame ----------

  update(): void {
    if (!this.things) return;
    const { trip, stage, rays } = this;
    const { position } = trip.hero;
    rays.begin(stage.camera.position);
    for (const shown of this.lenses) this.drawLens(shown);
    for (const shown of this.locks) this.drawLock(shown);
    for (const shown of this.seams) this.drawSeam(shown);
    trip.plan.rooms.forEach((room, n) => {
      if (!room.lenses || distance(middleOf(room), position) > CLOSE) return;
      const floor = room.floor ?? 0;
      for (const { from, to } of trip.beams.raysOf(n)) {
        rays.beam(from, to, floor + BEAM_HIGH, GLOW, 1);
        rays.onFloor(from, to, floor + 0.05, 0.9, 0.34);
        // Where it ends. A lens has a glow of its own.
        if (!trip.beams.lenses.some((lens) => lens.x === to.x && lens.z === to.z))
          rays.ball(to, floor + BEAM_HIGH, 0.85, 0.75);
        const long = distance(from, to);
        // Dust that shines while it floats through.
        if (now(long * 0.7)) {
          const k = random(0, 1);
          const at = {
            x: from.x + (to.x - from.x) * k,
            y: BEAM_HIGH + random(-0.25, 0.25),
            z: from.z + (to.z - from.z) * k,
          };
          stage.sparks.add(at, beam[1], {
            velocity: [0, random(-0.1, 0.2), 0],
            size: 0.1,
            life: 1.4,
            wander: 0.3,
          });
        }
      }
    });
    const lens = trip.hint ? null : trip.lensInReach;
    if (lens) {
      const high = (trip.plan.rooms[lens.room]!.floor ?? 0) + 0.07;
      for (const { from, to } of trip.beams.preview(lens)) rays.ghost(from, to, high);
    }
    rays.end();
    for (const { mesh, at } of this.falls) mesh.visible = distance(at, position) < CLOSE;
    if (this.sunstone) {
      const { slot, at } = this.sunstone;
      how.makeRotationY(frame.time * 0.25);
      this.things.of('sunstone').pose(slot, at.x, BEAM_HIGH + Math.sin(frame.time * 0.9) * 0.06, at.z, how);
    }
  }
  dispose(): void {
    this.rays.dispose();
    this.fallPaint.dispose();
    for (const { mesh } of this.falls) mesh.geometry.dispose();
    for (const mesh of [...this.seams.map((one) => one.mesh), ...(this.slab ? [this.slab] : [])]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }

  private drawLens(shown: ShownLens): void {
    const { lens, size, head, glass, pointers } = shown;
    const { stage, trip } = this;
    const { x, z, heading, isLit, splits, room } = lens;
    if (distance(lens, trip.hero.position) > CLOSE) return;
    shown.since += frame.delta;
    const isFight = !lens.turns.length;
    const isReady = !lens.rest;
    const isNext = trip.lensInReach === lens;
    const rocks = Math.sin(shown.since * 16) * 0.16 * Math.exp(-shown.since * 5);
    const pulse = isNext ? 1.05 + Math.sin(frame.time * 6) * 0.03 : 1;
    how
      .makeRotationY(heading)
      .multiply(more.makeRotationX(rocks))
      .multiply(more.makeScale(size * pulse, size * pulse, size * pulse));
    const high = BEAM_HIGH + (size - 1) * 0.34;
    const things = this.things!;
    things.of('lensHead').pose(head, x, high, z, how);
    things.of('lensGlass').pose(glass, x, high, z, how);
    things.of('lensHead').tint(head, tint.setScalar(isFight && !isReady ? 0.5 : isNext ? 1.2 : 1));
    const goal = (isLit ? 1.25 : 0.5) * (isFight && !isReady ? 0.6 : 1) + (isNext ? 0.2 : 0);
    shown.light += (goal - shown.light) * smooth(10);
    things.of('lensGlass').tint(glass, tint.setScalar(shown.light));
    const spread = isFight ? 1.2 : 1;
    pointers.forEach((slot, n) => {
      how.makeRotationY(heading + (n ? splits : 0)).multiply(more.makeScale(spread, 1, spread));
      things.of('pointer').pose(slot, x, isFight ? 0.1 : 0, z, how);
      things.of('pointer').tint(slot, tint.setScalar(isLit ? 1.15 : 0.6));
    });
    // In a fight, whoever looks around sees which one can be struck.
    if (isReady && room === trip.room && now(isNext ? 9 : isFight ? 6 : 1.5)) {
      const a = random(0, Math.PI * 2);
      const at = { x: x + Math.cos(a) * 0.7 * size, y: random(0.5, 2), z: z + Math.sin(a) * 0.7 * size };
      stage.sparks.add(at, honey[0], { velocity: [0, 0.6, 0], size: 0.15, life: 1.1, wander: 0.3 });
    }
    const glows = isLit && (isReady || !isFight);
    if (glows === !!shown.dark) return;
    shown.dark?.();
    shown.dark = glows ? stage.halo({ x, y: high, z }, beam[0], isFight ? 3.2 : 1.8, true) : null;
  }
  private drawLock(shown: ShownLock): void {
    const { lock, gem, door } = shown;
    const { stage, trip, rays } = this;
    const { x, z, isLit, room } = lock;
    if (distance(lock, trip.hero.position) > CLOSE) return;
    // It breathes as long as it waits for light.
    const waits = 0.95 + Math.sin(frame.time * 2.2 + x) * 0.15;
    shown.light += ((isLit ? 1.35 : waits) - shown.light) * smooth(8);
    const things = this.things!;
    how.makeRotationY(frame.time * (isLit ? 1.3 : 0.25) + x);
    things.of('lockGem').pose(gem, x, BEAM_HIGH + 0.1 + Math.sin(frame.time * 1.5 + x) * 0.04, z, how);
    // Violet is a place for light, as in the roots.
    const cold = clamp(isLit ? (1.3 - shown.light) / 0.3 : 1, 0, 1);
    tint.set(honey[0]).lerp(cool.set(palette.amberVaults.asleep), cold);
    things.of('lockGem').tint(gem, tint.multiplyScalar(shown.light));
    shown.runs = clamp(shown.runs + (isLit ? 1 : -2) * frame.delta * 1.6, 0, 1);
    if (shown.runs) {
      const floor = (trip.plan.rooms[room]!.floor ?? 0) + 0.06;
      const to = { x: x + (door.x - x) * shown.runs, z: z + (door.z - z) * shown.runs };
      rays.onFloor(lock, to, floor, 0.5, 0.9);
    }
    if (isLit === !!shown.dark) return;
    shown.dark?.();
    shown.dark = isLit ? stage.halo({ x, y: BEAM_HIGH, z }, beam[0], 3.6, true) : null;
  }
  private drawSeam(shown: ShownSeam): void {
    const { seam, mesh, fossils, was } = shown;
    const { x, z, melted, x0, x1, z0, z1 } = seam;
    mesh.visible = distance(seam, this.trip.hero.position) < CLOSE;
    if (!mesh.visible) return;
    const { uniforms } = mesh.material;
    const isMelting = melted > 0 && melted < 1;
    uniforms.heat!.value += ((isMelting ? 1 : 0) - uniforms.heat!.value) * smooth(8);
    if (melted === was) return;
    shown.was = melted;
    // It sinks into itself and runs over the floor, and a puddle stays.
    const left = 1 - melted ** 1.6;
    mesh.scale.set(1 + melted * 0.16, Math.max(0.018, left), 1 + melted * 0.16);
    const copies = this.things!.of('fossil');
    if (left < 0.72) for (const slot of fossils) copies.hide(slot);
    if (now(40)) {
      const at = { x: random(x0, x1), y: random(0.2, 2) * left, z: random(z0, z1) };
      this.stage.chips.burst(at, [honey[1], honey[0]], 1, { speed: 1, up: 1.4, size: 0.15 });
      this.stage.sparks.add({ x, y: 1.3, z }, beam[1], {
        velocity: [random(-1, 1), 2, random(-1, 1)],
        size: 0.2,
        life: 0.7,
      });
    }
  }
}

// ---------- Light ----------

const MOST = 48;
const eye = new Vector3();
const along = new Vector3();
const side = new Vector3();
/** All beams and glows of light as one shape, laid out anew for every picture so that it faces the camera. */
class Rays {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly spots = new Float32Array(MOST * 4 * 3);
  /** Across it, along it in paces, how strong it is, and what it is: a beam, a glow, or what is not there yet. */
  private readonly looks = new Float32Array(MOST * 4 * 4);
  private n = 0;

  constructor() {
    const shape = new BufferGeometry();
    for (const [name, list, size] of [
      ['position', this.spots, 3],
      ['look', this.looks, 4],
    ] as const)
      shape.setAttribute(name, new BufferAttribute(list, size).setUsage(DynamicDrawUsage));
    shape.setIndex(Array.from({ length: MOST }, (_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)).flat());
    this.mesh = new Mesh(shape, rayPaint());
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }
  begin(from: Vector3): void {
    eye.copy(from);
    this.n = 0;
  }
  end(): void {
    const { geometry } = this.mesh;
    geometry.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
    for (const name of ['position', 'look'])
      (geometry.getAttribute(name) as BufferAttribute).needsUpdate = true;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
  beam(from: Vec2, to: Vec2, y: number, half: number, power: number, kind = 0): void {
    along.set(to.x - from.x, 0, to.z - from.z);
    side.set((from.x + to.x) / 2 - eye.x, y - eye.y, (from.z + to.z) / 2 - eye.z).cross(along);
    side.normalize().multiplyScalar(half);
    this.strip(from, to, y, power, kind);
  }
  onFloor(from: Vec2, to: Vec2, y: number, half: number, power: number): void {
    along.set(to.x - from.x, 0, to.z - from.z).normalize();
    side.set(along.z * half, 0, -along.x * half);
    this.strip(from, to, y, power, 0);
  }
  /** Where light would go. */
  ghost(from: Vec2, to: Vec2, y: number): void {
    along.set(to.x - from.x, 0, to.z - from.z).normalize();
    side.set(along.z * 0.5, 0, -along.x * 0.5);
    this.strip(from, to, y, 0.85, 2);
  }
  /** A round glow. */
  ball({ x, z }: Vec2, y: number, r: number, power: number): void {
    along.set(x - eye.x, y - eye.y, z - eye.z).normalize();
    side.set(-along.z, 0, along.x).normalize().multiplyScalar(r);
    const up = along.cross(side).multiplyScalar(-1);
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const)
      this.corner(x + side.x * a + up.x * b, y + up.y * b, z + side.z * a + up.z * b, a, b, power, 1);
    this.n += 1;
  }
  private strip(from: Vec2, to: Vec2, y: number, power: number, kind: number): void {
    const long = distance(from, to);
    if (this.n >= MOST || long < 0.05) return;
    this.corner(from.x - side.x, y - side.y, from.z - side.z, -1, 0, power, kind);
    this.corner(from.x + side.x, y + side.y, from.z + side.z, 1, 0, power, kind);
    this.corner(to.x + side.x, y + side.y, to.z + side.z, 1, long, power, kind);
    this.corner(to.x - side.x, y - side.y, to.z - side.z, -1, long, power, kind);
    this.n += 1;
  }
  private at = 0;
  private corner(x: number, y: number, z: number, a: number, b: number, power: number, kind: number): void {
    if (this.n >= MOST) return;
    const i = this.n * 4 + this.at;
    this.spots.set([x, y, z], i * 3);
    this.looks.set([a, b, power, kind], i * 4);
    this.at = (this.at + 1) % 4;
  }
}
function rayPaint(): ShaderMaterial {
  return new ShaderMaterial({
    ...{ transparent: true, depthWrite: false, blending: AdditiveBlending, side: 2 },
    uniforms: {
      uTime: shaderTime,
      outer: { value: new Color(beam[0]) },
      inner: { value: new Color(beam[1]) },
    },
    vertexShader: `
      attribute vec4 look;
      varying vec4 vLook;
      varying vec3 vAt;
      void main() {
        vLook = look;
        vAt = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform vec3 outer, inner;
      uniform float uTime;
      varying vec4 vLook;
      varying vec3 vAt;
      void main() {
        float a = vLook.x, b = vLook.y;
        float light, core;
        if (vLook.w > 1.5) {
          // Arrows that run where it would go.
          float k = fract(b * .75 + abs(a) * .42 - uTime * 1.5);
          light = smoothstep(.3, .42, k) * smoothstep(.72, .6, k) * smoothstep(1., .82, abs(a)) * smoothstep(.6, 1.3, b);
          core = .45;
        } else if (vLook.w > .5) {
          float d = length(vec2(a, b));
          light = pow(max(0., 1. - d), 2.2);
          core = light;
        } else {
          float dust = .5 + .5 * sin(b * 2.3 - uTime * 2. + sin(b * .9 + uTime * .7) * 2. + a * 3.);
          core = exp(-a * a * 42.);
          light = core * .85 + exp(-a * a * 7.) * (.3 + .14 * dust);
          light *= smoothstep(1., .72, abs(a));
        }
        gl_FragColor = vec4(mix(outer, inner, core), light * vLook.z);
        #include <colorspace_fragment>
      }`,
  });
}
/** Amber that one can look into: dark inside, light at its edges, with clouds and bubbles in it. */
function resin(clear = 0.8): ShaderMaterial {
  const paint = new ShaderMaterial({
    ...{ transparent: true, depthWrite: false, fog: true },
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        light: { value: new Color(honey[0]) },
        mid: { value: new Color(honey[1]) },
        deep: { value: new Color(honey[2]) },
        heat: { value: 0 },
        clear: { value: clear },
      },
    ]),
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 vAt, vSide, vEye, vUp;
      void main() {
        vAt = position;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        vSide = normalize(normalMatrix * normal);
        vUp = normalize(normalMatrix * vec3(-.3, 1., .5));
        vEye = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform vec3 light, mid, deep;
      uniform float uTime, heat, clear;
      varying vec3 vAt, vSide, vEye, vUp;
      void main() {
        vec3 n = normalize(vSide), v = normalize(vEye);
        float edge = pow(1. - max(0., dot(n, v)), 2.2);
        // Clouds that hang at different depths, so they move against each other.
        vec3 p = vAt - v * .5;
        float cloud = sin(p.x * 1.9 + sin(p.y * 1.3) * 1.6) * sin(p.y * 1.6 + p.z * 1.4 + sin(p.x) * 1.5);
        float veins = pow(1. - abs(sin(p.x * .9 + p.y * 1.7 + cloud)), 8.);
        float lit = max(0., dot(n, vUp));
        vec3 color = mix(deep, mid, clamp(.12 + cloud * .26 + lit * .62, 0., 1.));
        color = mix(color, light, clamp(edge * .36 + veins * .12, 0., 1.));
        float glint = pow(max(0., dot(reflect(-v, n), vUp)), 26.);
        color += light * glint * .6;
        color = mix(color, light * 1.25, heat * (.45 + .25 * sin(uTime * 9. + vAt.y * 5.)));
        gl_FragColor = vec4(color, clamp(clear + edge * .6 + glint + veins * .15 + heat * .2, 0., .97));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  // The clock is shared, so it must not be a copy.
  paint.uniforms.uTime = shaderTime;
  return paint;
}
