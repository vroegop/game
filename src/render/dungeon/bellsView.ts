import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DoubleSide,
  Matrix4,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three';
import { BELL } from '../../core/data';
import type { Bell, Stroke } from '../../core/dungeon/bells';
import type { DungeonRun } from '../../core/dungeon/dungeon';
import { middleOf, type Passage, type Rect, type Room } from '../../core/dungeon/plan';
import { clamp, distance, type Vec2 } from '../../core/math';
import { BELLS, chapelParts, songCells, surface, type ChapelThing } from '../craft/chapelwork';
import type { HallThing } from '../craft/halls';
import type { Assortment } from '../engine/assortment';
import type { Part } from '../engine/geometry';
import { frame, now, random, shaderTime, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { FORD } from './depths';

/** How high the water stands, from the floor. In the last halls it never moves. */
const TIDE = { high: -0.09, low: -1.2, still: -0.16 } as const;
/** Paces between the stones of a ford. */
const STRIDE = 1.35;
/** How bright the window of a song is: asleep, when its turn shows, and once its bell rang. */
const PANE = { asleep: 0.84, shows: 1.5, rang: 1.3 } as const;
/** Seconds between two windows that show their turn, and before it begins again. */
const TURN = { every: 0.75, waits: 2.4, first: 1.1 } as const;
/** A bell swings so far, so fast, and comes to rest. */
const SWING = { far: 0.75, pace: 6.2, rests: 0.9 } as const;
/** Water is drawn when somebody is this close to its room. */
const CLOSE = 34;
const { signs, tide, alarm, water, moon } = palette.sunkenChapel;

interface ShownBell {
  readonly bell: Bell;
  readonly body: 'bell' | 'bellTide' | 'bellAlarm';
  readonly slot: number;
  readonly plaque: ChapelThing;
  readonly sign: number;
  readonly colors: readonly [string, string];
  /** Seconds since its last stroke, and the way it was pushed. */
  since: number;
  push: number;
  /** How bright its sign is. */
  light: number;
}
interface Pane {
  readonly room: number;
  /** Its turn in the song. */
  readonly n: number;
  readonly bell: Bell;
  readonly slot: number;
  readonly thing: ChapelThing;
  readonly at: Vec2;
  light: number;
  dark: (() => void) | null;
  /** Whether its wall stands. */
  isSeen: boolean;
  /** Its colors on the floor. */
  readonly shine: Mesh<PlaneGeometry, ShaderMaterial>;
}
interface Pool {
  readonly room: number;
  readonly mesh: Mesh;
  readonly at: Vec2;
  readonly moves: boolean;
  /** From 0, low, to 1, high. */
  level: number;
  readonly rafts: { slot: number; x: number; z: number }[];
}
interface Curtain {
  readonly passage: Passage;
  readonly mesh: Mesh;
  there: number;
}
const how = new Matrix4();
const more = new Matrix4();
const tint = new Color();

/** The bells of the chapel, the windows that show their order, and the water that some of them move. */
export class BellsView implements View {
  private readonly stage: Stage;
  private readonly trip: DungeonRun;
  private readonly things: Assortment<ChapelThing> | null = null;
  private readonly bells: ShownBell[] = [];
  private readonly windows: Pane[] = [];
  private readonly pools: Pool[] = [];
  private readonly curtains: Curtain[] = [];
  private readonly beams: { mesh: Mesh; at: Vec2 }[] = [];
  private readonly wet = waterPaint(false);
  private readonly falling = waterPaint(true);
  private readonly moonlight = moonPaint();
  /** Seconds since somebody came into this room, or since a stroke went wrong. */
  private told = 0;
  private room = -1;

  constructor(stage: Stage, trip: DungeonRun) {
    this.stage = stage;
    this.trip = trip;
    if (!trip.bells.list.length) return;
    const parts = new Map([...chapelParts()].filter(isMine));
    this.things = stage.assortment(parts, { cast: true });
    for (const bell of trip.bells.list) this.addBell(bell);
    trip.plan.rooms.forEach((room, n) => {
      if (room.song) this.addWindows(room, n);
      if (room.water) this.addPool(room, n);
      if (room.theme === 'belfry' || room.theme === 'nave') this.addBeam(room);
    });
    for (const passage of trip.plan.passages) if (passage.isDrowned) this.addCurtain(passage);
    this.listen();
  }

  // ---------- Laying out ----------

  private addBell(bell: Bell): void {
    const things = this.things!;
    const { x, z, does, sign } = bell;
    const body = does === 'song' ? 'bell' : does === 'tide' ? 'bellTide' : 'bellAlarm';
    const plaque: ChapelThing = `plaque-${does === 'song' ? sign! : does}`;
    things.of(does === 'alarm' ? 'bellFrame' : 'bellStand').add(x, 0, z);
    this.bells.push({
      ...{ bell, body, plaque, since: 99, push: 1, light: 1 },
      slot: things.of(body).add(x, 0, z),
      sign: things.of(plaque).add(x, 0, z),
      colors: does === 'song' ? signs[sign!] : does === 'tide' ? tide : alarm,
    });
  }
  /** Above the door that they open, from the left to the right. */
  private addWindows(room: Room, n: number): void {
    const song = this.trip.bells.songOf(n);
    const middle = middleOf(room);
    songCells(song.length).forEach((cell, turn) => {
      const bell = song[turn]!;
      const thing: ChapelThing = `glass-${bell.sign!}`;
      const at = { x: middle.x + cell * 4, z: room.z0 + 0.02 };
      const copies = this.things!.of(thing);
      const slot = copies.add(at.x, 0, at.z);
      copies.pose(slot, at.x, 4, at.z, how.identity());
      const shine = new Mesh(new PlaneGeometry(3.4, 8).rotateX(-Math.PI / 2), shinePaint(signs[bell.sign!]));
      shine.position.set(at.x, 0.04, at.z + 5.2);
      this.stage.stand(shine);
      this.windows.push({
        room: n,
        n: turn,
        bell,
        slot,
        thing,
        at,
        light: 0,
        dark: null,
        isSeen: true,
        shine,
      });
    });
  }
  private addPool(room: Room, n: number): void {
    const { crossings = [], water: pool } = room;
    const things = this.things!;
    const at = middleOf(room);
    const areas = pool!.areas.map((one): Rect => ({
      x0: one.x0 - at.x,
      x1: one.x1 - at.x,
      z0: one.z0 - at.z,
      z1: one.z1 - at.z,
    }));
    const mesh = new Mesh(surface(areas), this.wet);
    mesh.position.set(at.x, 0, at.z);
    this.stage.root.add(mesh);
    const rafts: Pool['rafts'] = [];
    for (const crossing of crossings) {
      const x = (crossing.x0 + crossing.x1) / 2;
      const middle = (crossing.z0 + crossing.z1) / 2;
      const over = pool!.areas.find(({ x0, x1, z0, z1 }) => x > x0 && x < x1 && middle > z0 && middle < z1)!;
      if (crossing.kind === 'raft') {
        const count = Math.round((over.z1 - over.z0) / 2);
        for (let i = 0; i < count; i++) {
          const z = over.z0 + ((i + 0.5) / count) * (over.z1 - over.z0);
          rafts.push({ slot: things.of('raft').add(x, 0, z), x, z });
        }
        continue;
      }
      const count = Math.round((over.z1 - over.z0) / STRIDE / 1.6);
      for (let i = 0; i < count; i++) {
        const z = over.z0 + ((i + 0.5) / count) * (over.z1 - over.z0);
        const slot = things.of('ford').add(x, 0, z);
        // The ground is lower there, so that they lie below the water.
        this.place(
          'ford',
          slot,
          x,
          -FORD,
          z,
          how.makeScale(1, 1, 1 / ((STRIDE * 1.6 * count) / (over.z1 - over.z0))),
        );
      }
    }
    const level = this.trip.bells.isHigh(n) ? 1 : 0;
    this.pools.push({ room: n, mesh, at, rafts, moves: crossings.length > 0, level });
  }
  /** Puts something at a height that counts from the floor of its room, also above a ford. */
  private place(thing: ChapelThing, slot: number, x: number, y: number, z: number, as: Matrix4): void {
    const floor = this.trip.plan.rooms.find((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)?.floor ?? 0;
    this.things!.of(thing).pose(slot, x, y + floor - this.stage.heightAt(x, z), z, as);
  }
  /** Moonlight through the hole in the roof. */
  private addBeam(room: Room): void {
    const isLast = room.theme === 'belfry';
    const at = middleOf(room);
    const places = isLast ? [{ x: at.x, z: at.z - 13.5, r: 5 }] : [{ x: at.x, z: at.z - 11, r: 2.6 }];
    for (const { x, z, r } of places) {
      const high = 19;
      const shape = new CylinderGeometry(r * 0.5, r, high, 20, 1, true).translate(0, high / 2, 0);
      const mesh = new Mesh(shape, this.moonlight);
      mesh.position.set(x, 0, z);
      mesh.rotation.z = 0.12;
      this.stage.stand(mesh);
      this.beams.push({ mesh, at: { x, z } });
    }
  }
  /** Water that falls in front of a door that nobody knows about. */
  private addCurtain(passage: Passage): void {
    const shape = new PlaneGeometry(2.9, 3.7, 6, 8).translate(0, 1.85, 0);
    const mesh = new Mesh(shape, this.falling);
    const { x, z } = passage.out;
    const way = passage.side === 'right' ? -1 : 1;
    mesh.position.set(x + way * 0.75, 0, z);
    mesh.rotation.y = (way * Math.PI) / 2;
    this.stage.stand(mesh);
    this.curtains.push({ passage, mesh, there: 1 });
  }

  // ---------- What happens ----------

  private listen(): void {
    const { stage, trip } = this;
    const { sparks } = stage;
    stage.on('bellRung', ({ at, room, stroke, sign }) => {
      const shown = this.bells.find(({ bell }) => bell.x === at.x && bell.z === at.z)!;
      shown.since = 0;
      shown.push = Math.sign(trip.hero.position.x - at.x) || 1;
      this.ripple(at, shown.colors, stroke);
      if (stroke === 'alarm') stage.shake(0.3);
      if (stroke === 'tide') stage.shake(0.22);
      if (stroke === 'wrong') this.told = -0.4;
      if (stroke !== 'right' && stroke !== 'done') return;
      // Its light flies up to its window.
      const pane = this.windows.find((one) => one.room === room && one.bell.sign === sign);
      if (!pane || trip.bells.sungIn(room) !== pane.n + 1) return;
      const color = shown.colors[0];
      stage.tween(0.6, (k) => {
        const high = BELLS.sign + (6 - BELLS.sign) * k + Math.sin(k * Math.PI) * 1.2;
        const spot = { x: at.x + (pane.at.x - at.x) * k, y: high, z: at.z + (pane.at.z + 0.5 - at.z) * k };
        for (let i = 0; i < 3; i++)
          sparks.add(spot, color, {
            ...{ velocity: [random(-0.4, 0.4), random(-0.3, 0.4), random(-0.4, 0.4)], size: 0.26, life: 0.6 },
          });
      });
    });
    const ghost = [palette.captains.whisper.glow, palette.parts.glassTip];
    stage.on('copyFades', ({ at }) =>
      sparks.burst({ ...at, y: 1.5 }, ghost, 34, { speed: 3.2, up: 4, life: 0.9 }),
    );
    stage.on('drumBeat', ({ foe }) => {
      const { x, z } = foe.body.position;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        sparks.add({ x, y: 0.25, z }, palette.sunkenChapel.drum[i % 2 ? 0 : 2], {
          ...{ velocity: [Math.sin(a) * 7, 0.2, Math.cos(a) * 7], size: 0.22, life: 0.45 },
        });
      }
    });
  }
  /** A ring that runs over the floor, as far as the bell is heard. */
  private ripple({ x, z }: Vec2, colors: readonly [string, string], stroke: Stroke): void {
    const isLoud = stroke === 'alarm' || stroke === 'tide' || stroke === 'done';
    const rings = stroke === 'wrong' ? 0 : isLoud ? 3 : 1;
    for (let ring = 0; ring < rings; ring++)
      this.stage.after(ring * 0.13, () => {
        const count = isLoud ? 40 : 22;
        const speed = isLoud ? 15 : 7;
        for (let i = 0; i < count; i++) {
          const a = ((i + ring / 2) / count) * Math.PI * 2;
          this.stage.sparks.add({ x, y: 0.3, z }, colors[i % 2]!, {
            velocity: [Math.sin(a) * speed, 0.3, Math.cos(a) * speed],
            ...{ size: isLoud ? 0.34 : 0.24, life: isLoud ? 0.75 : 0.5 },
          });
        }
      });
    if (stroke === 'wrong')
      this.stage.chips.burst({ x, y: 1.6, z }, palette.sunkenChapel.deep, 12, {
        speed: 3,
        up: 3,
        size: 0.12,
      });
  }

  // ---------- Every frame ----------

  update(): void {
    if (!this.things) return;
    const { trip } = this;
    if (trip.room !== this.room) {
      this.room = trip.room;
      this.told = -TURN.first;
    }
    this.told += frame.delta;
    for (const shown of this.bells) this.drawBell(shown);
    for (const pane of this.windows) this.drawWindow(pane);
    for (const pool of this.pools) this.drawPool(pool);
    for (const curtain of this.curtains) this.drawCurtain(curtain);
    for (const { mesh, at } of this.beams) mesh.visible = distance(at, trip.hero.position) < CLOSE;
  }
  dispose(): void {
    for (const { mesh } of [...this.pools, ...this.curtains, ...this.beams]) mesh.geometry.dispose();
    for (const { shine } of this.windows) {
      shine.geometry.dispose();
      shine.material.dispose();
    }
    for (const one of [this.wet, this.falling, this.moonlight]) one.dispose();
  }

  /** How bright the windows make the turn of this bell right now, 0 to 1. */
  private turnOf(room: number, n: number, length: number): number {
    if (room !== this.room || this.trip.bells.isSolved(room) || this.told < 0) return 0;
    const t = this.told % (length * TURN.every + TURN.waits);
    const since = t - n * TURN.every;
    return since < 0 ? 0 : Math.exp(-since * 2.6) * Math.min(1, since * 9);
  }
  private drawWindow(pane: Pane): void {
    const { trip, stage } = this;
    const { bells } = trip;
    const { room, n, at, slot, thing } = pane;
    const length = trip.plan.rooms[room]!.song!.length;
    const rang = bells.sungIn(room) > n;
    const turn = this.turnOf(room, n, length);
    const goal = rang ? PANE.rang + turn * 0.3 : PANE.asleep + turn * (PANE.shows - PANE.asleep);
    pane.light += (goal - pane.light) * smooth(rang ? 7 : 14);
    const copies = this.things!.of(thing);
    copies.tint(slot, tint.setScalar(pane.light));
    // Who is through the door looks back at its wall, which is gone then.
    const isSeen = stage.camera.position.z > at.z + 0.5;
    if (isSeen !== pane.isSeen) {
      pane.isSeen = isSeen;
      if (isSeen) copies.pose(slot, at.x, 4, at.z, how.identity());
      else copies.hide(slot);
    }
    // Only a window that is awake throws its colors on the floor.
    const power = clamp((pane.light - PANE.asleep) / (PANE.rang - PANE.asleep), 0, 1.4);
    pane.shine.visible = power > 0.02 && distance(at, trip.hero.position) < CLOSE;
    pane.shine.material.uniforms.power!.value = power * 0.5;
    const glows = rang && isSeen;
    if (glows === !!pane.dark) return;
    pane.dark?.();
    pane.dark = glows
      ? stage.halo({ ...at, y: 6.1, z: at.z + 0.6 }, signs[pane.bell.sign!][1], 6.5, true)
      : null;
  }
  private drawBell(shown: ShownBell): void {
    const { bell, body, slot, plaque, sign, colors } = shown;
    const { stage, trip } = this;
    const { x, z, does, room } = bell;
    if (distance(bell, trip.hero.position) > CLOSE) return;
    shown.since += frame.delta;
    const { since, push } = shown;
    const isAlarm = does === 'alarm';
    const things = this.things!;
    const swing =
      Math.sin(since * SWING.pace + 0.5) * SWING.far * Math.exp(-since * SWING.rests) * push +
      Math.sin(frame.time * 1.1 + x) * 0.02;
    const high = isAlarm ? BELLS.alarm : BELLS.high;
    things
      .of(body)
      .pose(slot, x, high, z, how.makeRotationZ(since < 6 ? swing : Math.sin(frame.time + x) * 0.02));
    // What has no voice yet is dark, and gets its light back little by little.
    const ready = isAlarm ? clamp(1 - bell.rest / BELL.sleeps, 0, 1) : 1;
    const isReady = ready === 1;
    things.of(body).tint(slot, tint.setScalar(isReady ? 1.08 : 0.42 + ready * 0.3));
    const song = does === 'song' ? trip.bells.songOf(room) : [];
    const n = song.indexOf(bell);
    const turn = n < 0 ? 0 : this.turnOf(room, n, song.length);
    const rang = n >= 0 && trip.bells.sungIn(room) > n;
    const isNext = trip.bellInReach === bell;
    const goal = !isReady ? 0.25 + ready * 0.3 : isNext ? 1.5 : rang ? 1.3 : 0.9 + turn * 0.6;
    shown.light += (goal - shown.light) * smooth(12);
    things.of(plaque).tint(sign, tint.setScalar(shown.light));
    const { camera } = stage;
    const size =
      (isAlarm ? 1.12 : 1) * (1 + (isNext ? 0.14 + Math.sin(frame.time * 6) * 0.04 : 0) + turn * 0.12);
    how
      .makeRotationY(Math.atan2(camera.position.x - x, camera.position.z - z))
      .multiply(more.makeRotationX(-0.28))
      .multiply(more.makeScale(size, size, size));
    things
      .of(plaque)
      .pose(
        sign,
        x,
        (isAlarm ? BELLS.alarmSign : BELLS.sign) + Math.sin(frame.time * 1.6 + x) * 0.03,
        z,
        how,
      );
    if (isReady && room === trip.room && now(isNext ? 8 : 1.6)) {
      const a = random(0, Math.PI * 2);
      const at = { x: x + Math.cos(a) * 0.6, y: random(0.6, high), z: z + Math.sin(a) * 0.6 };
      stage.sparks.add(at, colors[0], { velocity: [0, 0.5, 0], size: 0.13, life: 1.2, wander: 0.3 });
    }
  }
  private drawPool(pool: Pool): void {
    const { stage, trip } = this;
    const { mesh, at, room, rafts, moves } = pool;
    mesh.visible = distance(at, trip.hero.position) < CLOSE;
    if (!mesh.visible) return;
    const goal = trip.bells.isHigh(room) ? 1 : 0;
    const was = pool.level;
    if (was !== goal) {
      pool.level += Math.sign(goal - was) * Math.min(Math.abs(goal - was), frame.delta / BELL.flows);
      // It bubbles while it runs in or out.
      const { crossings = [], water: wet } = trip.plan.rooms[room]!;
      if (crossings.length && now(40)) {
        const area = wet!.areas[Math.floor(random(0, wet!.areas.length))]!;
        const spot = { x: random(area.x0, area.x1), y: 0, z: random(area.z0, area.z1) };
        stage.sparks.add(spot, water[2], { velocity: [0, random(1, 2.4), 0], size: 0.18, life: 0.6 });
      }
    }
    const k = pool.level * pool.level * (3 - 2 * pool.level);
    const floor = trip.plan.rooms[room]!.floor ?? 0;
    const y = moves ? TIDE.low + (TIDE.high - TIDE.low) * k : TIDE.still;
    mesh.position.y = floor + y + Math.sin(frame.time * 0.9) * 0.015;
    for (const { slot, x, z } of rafts) {
      const bob = Math.sin(frame.time * 1.3 + z) * 0.02;
      this.place(
        'raft',
        slot,
        x,
        y + 0.09 + bob,
        z,
        how.makeRotationX(Math.sin(frame.time * 1.1 + z) * 0.012),
      );
    }
  }
  private drawCurtain(curtain: Curtain): void {
    const { passage, mesh } = curtain;
    const { trip, stage } = this;
    const goal = trip.bells.isHigh(passage.from) ? 1 : 0;
    curtain.there += (goal - curtain.there) * smooth(2.4);
    mesh.visible = curtain.there > 0.02;
    mesh.scale.set(curtain.there, 1, 1);
    if (mesh.visible && now(18 * curtain.there)) {
      const at = { x: mesh.position.x, y: 0.1, z: passage.out.z + random(-1.3, 1.3) };
      stage.sparks.add(at, water[2], {
        ...{ velocity: [random(-1, 1), random(0.5, 1.6), random(-0.6, 0.6)], size: 0.2, life: 0.5 },
      });
    }
  }
}

/** Light that fell through colored glass: a pointed window on the floor, without sharp edges. */
function shinePaint([light, dark]: readonly [string, string]): ShaderMaterial {
  return new ShaderMaterial({
    ...{ transparent: true, depthWrite: false, blending: AdditiveBlending },
    uniforms: { power: { value: 0 }, light: { value: new Color(light) }, dark: { value: new Color(dark) } },
    vertexShader: `
      varying vec2 vAt;
      void main() {
        vAt = vec2(uv.x * 2. - 1., uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform vec3 light, dark;
      uniform float power;
      varying vec2 vAt;
      void main() {
        // Its point is the far end of the light, closest to the hero.
        float high = 1. - vAt.y;
        float half_ = .8 * sqrt(clamp((1. - high) * 3., 0., 1.));
        float inside = smoothstep(half_ + .08, half_ - .12, abs(vAt.x)) * smoothstep(0., .25, high);
        vec2 pane = abs(fract(vec2(vAt.x * 2.5, high * 7.)) - .5);
        float lead = smoothstep(.5, .4, max(pane.x, pane.y));
        gl_FragColor = vec4(mix(dark, light, .1), inside * (.55 + .45 * lead) * power);
        #include <colorspace_fragment>
      }`,
  });
}
/** A beam without edges: it fades to its sides, and towards the floor. */
function moonPaint(): ShaderMaterial {
  return new ShaderMaterial({
    ...{ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending },
    uniforms: { uTime: shaderTime, color: { value: new Color(moon) } },
    vertexShader: `
      varying float vFace, vHigh;
      void main() {
        vec4 at = modelViewMatrix * vec4(position, 1.);
        vFace = abs(dot(normalize(normalMatrix * normal), normalize(at.xyz)));
        vHigh = position.y;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float uTime;
      varying float vFace, vHigh;
      void main() {
        float soft = vFace * vFace * smoothstep(0., 5., vHigh) * (1. - smoothstep(12., 19., vHigh) * .5);
        gl_FragColor = vec4(color, soft * (.15 + .015 * sin(uTime * .8)));
        #include <colorspace_fragment>
      }`,
  });
}
/** Water in the light of the windows: dark below, with moving lines of light and foam along the stones. */
function waterPaint(falls: boolean): ShaderMaterial {
  const [deep, light, foam] = water;
  const own = new ShaderMaterial({
    ...{ transparent: true, depthWrite: false, fog: true, side: DoubleSide },
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        deep: { value: new Color(deep) },
        light: { value: new Color(light) },
        foam: { value: new Color(foam) },
      },
    ]),
    defines: falls ? { FALLS: '' } : {},
    vertexShader: `
      #include <fog_pars_vertex>
      attribute float edge;
      varying float vEdge;
      varying vec3 vAt;
      void main() {
        vEdge = edge;
        vec4 at = modelMatrix * vec4(position, 1.);
        vAt = at.xyz;
        #ifdef FALLS
          vAt = position;
        #endif
        vec4 mvPosition = viewMatrix * at;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform vec3 deep, light, foam;
      varying float vEdge;
      varying vec3 vAt;
      void main() {
        #ifdef FALLS
          float lines = sin(vAt.x * 9. + sin(vAt.y * 1.3 + uTime * 2.) * .8) * .5 + .5;
          float runs = sin(vAt.y * 5. + uTime * 13. + sin(vAt.x * 7.) * 2.) * .5 + .5;
          float side = smoothstep(1.45, 1.1, abs(vAt.x));
          float foot = smoothstep(.7, 0., vAt.y);
          vec3 color = mix(light, foam, clamp(lines * .5 + runs * .35 + foot, 0., 1.));
          gl_FragColor = vec4(color, (.62 + .3 * lines * runs + foot * .3) * side);
        #else
          vec2 p = vAt.xz;
          float a = sin(p.x * 1.7 + uTime * .7 + sin(p.y * 1.3 - uTime * .4) * 1.4);
          float b = sin(p.y * 2.1 - uTime * .6 + sin(p.x * 1.1 + uTime * .5) * 1.6);
          float glints = pow(1. - abs(a * .5 + b * .5), 7.);
          float wide = .2 + .07 * sin(p.x * 3. + p.y * 2.3 + uTime * 1.6);
          float rim = 1. - smoothstep(wide - .07, wide, vEdge);
          float second = smoothstep(.06, 0., abs(vEdge - .52 - .1 * sin(uTime + p.x + p.y))) * .35;
          vec3 color = mix(deep, light, .16 + .2 * (a * b * .5 + .5) + glints * .55);
          color = mix(color, foam, max(rim * .8, second));
          gl_FragColor = vec4(color, mix(.8, .96, max(rim, glints)));
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  // The clock is shared, so it must not be a copy.
  own.uniforms.uTime = shaderTime;
  return own;
}
/** What this view draws. The halls are somebody else's. */
const isMine = (part: readonly [HallThing, readonly Part[]]): part is [ChapelThing, readonly Part[]] =>
  /^(bell|glass-|plaque-|ford|raft)/.test(part[0]);
