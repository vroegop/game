import { Color, Float32BufferAttribute, Matrix4, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { LIGHT } from '../../core/data';
import type { DungeonRun } from '../../core/dungeon/dungeon';
import type { Bloom } from '../../core/dungeon/lights';
import { isGreat, type Gate, middleOf } from '../../core/dungeon/plan';
import { BANKS } from '../../core/dungeon/roots';
import { clamp, distance, headingTo, lerp, type Vec2 } from '../../core/math';
import { HEART, rootParts } from '../craft/rootwork';
import type { Assortment, FreeCopies } from '../engine/assortment';
import { ease, frame, now, random, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import type { FighterView } from './fighterView';

interface Shown {
  readonly bloom: Bloom;
  readonly open: number;
  readonly shut: number;
  /** How far it is open, 0 to 1. */
  up: number;
  dark: (() => void) | null;
  /** The floor that the light of a bud falls on. */
  readonly pool: ReturnType<typeof poolOfLight> | null;
}
interface ShownGate {
  readonly room: number;
  readonly gate: Gate;
  readonly slots: { copies: FreeCopies; slot: number; x: number; z: number; turn: number }[];
  /** 1 when roots are there. */
  there: number;
  isDrawn?: boolean;
}
/** Light in a root, from a flower to what flees from it. */
interface Vein {
  readonly bloom: Bloom;
  readonly slot: number;
  k: number;
}
/** How high the light is in a flower, and above the hand of the hero. */
const IN_FLOWER = 1.05;
const IN_HAND = { high: 1.75, aside: 0.75 } as const;
const JUMPS = 0.34;
const how = new Matrix4();
const sized = new Matrix4();
const tint = new Color();

/** Flowers, the light that somebody carries between them, and the roots that flee from it. */
export class LightsView implements View {
  private readonly stage: Stage;
  private readonly trip: DungeonRun;
  private readonly fighter: FighterView;
  private readonly things: Assortment<(typeof MINE)[number]> | null = null;
  private readonly flowers: Shown[] = [];
  private readonly gates: ShownGate[] = [];
  private readonly veins: Vein[] = [];
  /** A light as a ghost on every flower that should have one. */
  private readonly ghosts: { bloom: Bloom; mesh: Mesh; halo: (() => void) | null }[] = [];
  private readonly ghostly = new MeshBasicMaterial({
    ...{ color: palette.hollowRoots.glow, transparent: true, opacity: 0, depthWrite: false },
  });
  /** The light that flies, or that the hero carries. */
  private readonly carried = { x: 0, y: 0, z: 0 };
  private seed = -1;
  private shine: (() => void) | null = null;
  private flying = 0;
  private heart = -1;
  private dusk = 0;

  constructor(stage: Stage, trip: DungeonRun, fighter: FighterView) {
    this.stage = stage;
    this.trip = trip;
    this.fighter = fighter;
    const { lights, plan } = trip;
    if (!lights.list.length) return;
    const all = rootParts(stage.models);
    const parts = new Map(MINE.map((id) => [id, all.get(id)!] as const));
    const things = (this.things = stage.assortment(parts, { cast: true }));
    for (const bloom of lights.list) {
      const { x, z, isBud } = bloom;
      const pool = isBud ? poolOfLight() : null;
      if (pool) {
        pool.position.set(x, 0.05, z);
        pool.visible = false;
        stage.lay(pool);
      }
      const turn = x * 3 + z;
      this.flowers.push({
        ...{ bloom, pool, up: bloom.lit ? 1 : 0, dark: null },
        ...{ open: things.of('bloom').add(x, 0, z, turn), shut: things.of('bud').add(x, 0, z, turn) },
      });
      if (bloom.isGoal) this.addGhost(bloom);
    }
    plan.rooms.forEach(({ gates = [], hedges = [], blooms = [], ...room }, n) => {
      const middle = middleOf(room);
      for (const gate of gates) this.addGate(n, gate, middle);
      for (const gate of gates) this.addVein(n, gate.by, this.footOf(gate, blooms[gate.by]!));
      for (const { x0, x1, z0, z1 } of hedges) {
        const isFlat = x1 - x0 > z1 - z0;
        const long = Math.max(x1 - x0, z1 - z0);
        const count = Math.max(1, Math.round(long / 1.8));
        for (let i = 0; i < count; i++) {
          const k = (i + 0.5) / count;
          const at = isFlat
            ? { x: lerp(x0, x1, k), z: (z0 + z1) / 2 }
            : { x: (x0 + x1) / 2, z: lerp(z0, z1, k) };
          things.of('hedge').add(at.x, 0, at.z, (isFlat ? 0 : Math.PI / 2) + (i % 2) * Math.PI);
        }
      }
    });
    for (const { from, out, litBy } of plan.passages)
      if (litBy !== undefined) {
        this.addVein(from, litBy, out);
        this.gates.push({
          ...{ room: from, gate: { kind: 'thorns', by: litBy, x0: 0, x1: 0, z0: 0, z1: 0 }, there: 1 },
          slots: [-0.45, 0.45].map((z) => ({
            ...{ copies: things.of('thorn'), slot: things.of('thorn').add(out.x, 0, out.z + z) },
            ...{ x: out.x, z: out.z + z, turn: Math.PI / 2 },
          })),
        });
      }
    this.seed = things.of('seed').add(0, 0, 0);
    things.of('seed').tint(this.seed, tint.setScalar(1.6));
    things.of('seed').hide(this.seed);
    this.addHeart();
    this.listen();
  }

  // ---------- Laying out ----------

  private addGhost(bloom: Bloom): void {
    const [geometry] = rootParts(this.stage.models).get('seed')![0]!;
    const mesh = new Mesh(geometry, this.ghostly);
    mesh.position.set(bloom.x, IN_FLOWER + 0.1, bloom.z);
    this.stage.stand(mesh);
    this.ghosts.push({ bloom, mesh, halo: null });
  }
  private addGate(room: number, gate: Gate, middle: Vec2): void {
    const things = this.things!;
    const x = (gate.x0 + gate.x1) / 2;
    const slots: ShownGate['slots'] = [];
    const add = (id: (typeof MINE)[number], at: Vec2, turn: number) => {
      const copies = things.of(id);
      slots.push({ copies, slot: copies.add(at.x, 0, at.z, turn), ...at, turn });
    };
    const isHollow = this.trip.plan.rooms[room]!.theme === 'hollow';
    if (gate.kind === 'bridge') {
      add('bridgeHalf', { x, z: middle.z + BANKS.near }, Math.PI);
      add('bridgeHalf', { x, z: middle.z + BANKS.far }, 0);
    } else if (isHollow) {
      const z = middle.z + (BANKS.near + BANKS.far) / 2;
      things.of('causeway').add(x, 0, z);
      for (const side of [-0.75, 0.75]) add('thorn', { x: x + side, z: z + side * 0.2 }, 0);
    } else for (const side of [-0.7, 0.7]) add('thorn', { x: x + side, z: middle.z - 3.5 }, 0);
    const there = this.trip.lights.isOpen(room, gate) === (gate.kind === 'bridge') ? 1 : 0;
    this.gates.push({ room, gate, slots, there });
  }
  /** The end of a gate that is closest to its flower. */
  private footOf({ x0, x1, z0, z1, kind }: Gate, from: Vec2): Vec2 {
    const x = (x0 + x1) / 2;
    const near = Math.abs(z0 - from.z) < Math.abs(z1 - from.z) ? z0 : z1;
    return { x, z: near + (kind === 'bridge' || z1 - z0 > 7 ? -1.4 : near === z1 ? -2 : 2) };
  }
  private addVein(room: number, by: number, to: Vec2): void {
    const copies = this.things!.of('vein');
    const bloom = this.trip.lights.list.find((one) => one.room === room && one.n === by)!;
    // It winds a little, as roots do.
    const long = distance(bloom, to);
    const turn = headingTo(bloom, to);
    const count = Math.max(3, Math.round(long / 0.9));
    const at = (i: number): Vec2 => {
      const k = i / count;
      const off = Math.sin(k * Math.PI * 3) * 0.35 * Math.sin(k * Math.PI);
      return {
        x: lerp(bloom.x, to.x, k) + Math.cos(turn) * off,
        z: lerp(bloom.z, to.z, k) - Math.sin(turn) * off,
      };
    };
    for (let i = 0; i < count; i++) {
      const [a, b] = [at(i), at(i + 1)];
      how.makeRotationY(headingTo(a, b)).multiply(sized.makeScale(1, 1, distance(a, b) * 1.06));
      const slot = copies.add(a.x, 0, a.z);
      copies.pose(slot, a.x, 0.02, a.z, how);
      this.veins.push({ bloom, slot, k: -1 });
    }
  }
  private addHeart(): void {
    const { trip, stage } = this;
    if (!trip.plan.rooms.some(({ theme }) => theme === 'heart')) return;
    const at = this.heartAt();
    this.heart = this.things!.of('heart').add(at.x, 0, at.z);
    stage.halo({ x: at.x, y: HEART.high, z: at.z }, palette.hollowRoots.heartDeep, 11, true);
  }
  private heartAt(): Vec2 {
    const { x, z, turn } = this.trip.chest;
    // The chest stands this far in front of the wall.
    const back = 2.6 - HEART.out;
    return { x: x - Math.sin(turn) * back, z: z - Math.cos(turn) * back };
  }

  private listen(): void {
    const { stage, trip } = this;
    const { sparks, chips } = stage;
    const colors = [palette.hollowRoots.glow, palette.hollowRoots.glowDeep];
    stage.on('lightMoved', ({ at, to }) => {
      sparks.burst({ ...at, y: IN_FLOWER }, colors, 18, { speed: 2.2, up: 4 });
      if (to === 'hero') {
        Object.assign(this.carried, { ...at, y: IN_FLOWER });
        this.flying = 1;
        this.shine ??= stage.haloOn(this.carried, palette.hollowRoots.glowDeep, 4.6);
        return;
      }
      const from = { ...this.carried };
      this.shine?.();
      this.shine = null;
      stage.tween(to === 'back' ? 0.6 : JUMPS * 0.7, (k) => {
        for (let i = 0; i < 2; i++)
          sparks.add(
            { x: lerp(from.x, at.x, k), y: lerp(from.y, IN_FLOWER, k) + 0.4, z: lerp(from.z, at.z, k) },
            colors[0]!,
            { velocity: [random(-0.3, 0.3), 0.3, random(-0.3, 0.3)], size: 0.3, life: 0.4 },
          );
      });
    });
    stage.on('budOpened', ({ at }) => {
      sparks.burst({ ...at, y: 0.9 }, colors, 40, { speed: 5, up: 5, life: 0.9 });
      stage.shake(0.08);
    });
    stage.on('foeDazzled', ({ foe }) => {
      const { x, z } = foe.body.position;
      stage.shake(0.35);
      sparks.burst({ x, y: 1.6, z }, colors, 46, { speed: 5, up: 6, life: 1.1 });
      chips.burst({ x, y: 0.4, z }, [palette.hollowRoots.petal, palette.hollowRoots.petalDeep], 22, {
        ...{ speed: 4, up: 6, size: 0.16 },
      });
    });
    stage.on('puzzleSolved', ({ room }) => {
      const way = trip.plan.passages.find((one) => one.from === room && !one.isCracked);
      if (!way) return;
      for (const bloom of trip.lights.of(room)) if (bloom.isGoal) this.lead(bloom, way.out);
    });
  }
  private lead(from: Vec2, to: Vec2): void {
    const { sparks } = this.stage;
    this.stage.tween(0.9, (k) => {
      const at = {
        x: lerp(from.x, to.x, k),
        y: 0.35 + Math.sin(k * Math.PI) * 0.9,
        z: lerp(from.z, to.z, k),
      };
      for (let i = 0; i < 3; i++)
        sparks.add(at, palette.hollowRoots.glow, {
          ...{ velocity: [random(-0.4, 0.4), random(0.2, 0.9), random(-0.4, 0.4)], size: 0.24, life: 0.9 },
        });
    });
  }

  // ---------- Every frame ----------

  update(): void {
    if (!this.things) return;
    for (const flower of this.flowers) this.drawFlower(flower);
    for (const gate of this.gates) this.drawGate(gate);
    for (const vein of this.veins) this.drawVein(vein);
    this.drawCarried();
    this.beat();
    this.darken();
    this.ghostly.opacity = 0.66 + Math.sin(frame.time * 2.6) * 0.2;
    for (const ghost of this.ghosts) {
      const { bloom, mesh } = ghost;
      const shows = (mesh.visible = !bloom.lit && bloom.room === this.trip.room);
      if (shows !== !!ghost.halo) {
        ghost.halo?.();
        ghost.halo = shows
          ? this.stage.halo(
              { x: bloom.x, y: IN_FLOWER, z: bloom.z },
              palette.hollowRoots.petalDeep,
              2.6,
              true,
            )
          : null;
      }
      mesh.scale.setScalar(1.25 + Math.sin(frame.time * 2.6) * 0.12);
      mesh.position.y = IN_FLOWER + 0.1 + Math.sin(frame.time * 1.7 + bloom.x) * 0.06;
    }
  }
  dispose(): void {
    this.ghostly.dispose();
    for (const { pool } of this.flowers) {
      pool?.geometry.dispose();
      pool?.material.dispose();
    }
  }
  private drawFlower(shown: Shown): void {
    const { bloom, open, shut, pool } = shown;
    const { stage, trip } = this;
    const things = this.things!;
    const { x, z, lit, isBud } = bloom;
    const goal = lit ? 1 : 0;
    const wasMoving = shown.up !== goal;
    shown.up += (goal - shown.up) * smooth(lit ? 9 : 6);
    if (Math.abs(goal - shown.up) < 0.004) shown.up = goal;
    const isReady = isBud && !lit && bloom.left <= 0;
    if (wasMoving || frame.time < 1 || isBud) {
      const k = ease.inOut(clamp(shown.up, 0, 1));
      const turn = x * 3 + z;
      const size = isBud ? 0.82 : 1;
      // A bud that sleeps hangs its head.
      const waits = isBud && !isReady ? 0.72 : 1;
      if (k > 0.3) {
        things.of('bloom').set(open, x, 0, z, turn, size, 0.55 + 0.45 * k + Math.sin(k * Math.PI) * 0.25);
        things.of('bud').hide(shut);
      } else {
        const beat = isReady ? 1 + Math.sin(frame.time * 4 + x) * 0.05 : 1;
        things.of('bud').set(shut, x, 0, z, turn, size * beat, waits * beat);
        things.of('bloom').hide(open);
      }
      things.of('bloom').tint(open, tint.setScalar(1 + 0.35 * k));
    }
    if (lit !== !!shown.dark) {
      if (lit) {
        const at = { x, y: IN_FLOWER, z };
        shown.dark = stage.halo(at, palette.hollowRoots.glowDeep, isBud ? 7.5 : 4.6, true);
      } else {
        shown.dark?.();
        shown.dark = null;
      }
    }
    if (pool) {
      pool.visible = shown.up > 0.02;
      // It gets smaller when it is about to go out.
      const ends = lit ? clamp(bloom.left / 1.2, 0, 1) : 1;
      pool.scale.setScalar(shown.up * (0.94 + 0.06 * ends));
      pool.material.opacity = shown.up * (0.5 + 0.5 * ends);
    }
    if (bloom.room !== trip.room) return;
    if ((lit || isReady || (bloom.isGoal && !lit)) && now(lit ? 5 : 2.5)) {
      const a = random(0, Math.PI * 2);
      const far = lit && isBud ? random(0.5, LIGHT.shines) : random(0.2, 0.7);
      const at = { x: x + Math.cos(a) * far, y: random(0.4, 1.2), z: z + Math.sin(a) * far };
      stage.sparks.add(at, lit ? palette.hollowRoots.glow : palette.hollowRoots.petalDeep, {
        ...{ velocity: [0, random(0.3, 0.8), 0], size: 0.13, life: 1.4, wander: 0.4 },
      });
    }
  }
  private drawGate(shown: ShownGate): void {
    const { room, gate, slots } = shown;
    const { stage, trip } = this;
    const goal = trip.lights.isLit(room, gate.by) ? 0 : 1;
    if (shown.there === goal && shown.isDrawn) return;
    shown.isDrawn = true;
    const was = shown.there;
    shown.there += Math.sign(goal - was) * Math.min(Math.abs(goal - was), frame.delta / 0.55);
    const k = ease.inOut(shown.there);
    for (const { copies, slot, x, z, turn } of slots) {
      if (k < 0.03) {
        copies.hide(slot);
        continue;
      }
      how.makeRotationY(turn);
      how.multiply(gate.kind === 'bridge' ? sized.makeScale(1, 1, k) : sized.makeScale(0.6 + 0.4 * k, k, 1));
      copies.pose(slot, x, gate.kind === 'bridge' ? 0 : -0.1 * (1 - k), z, how);
      if (now(20)) stage.dust({ x: x + random(-0.8, 0.8), y: 0.1, z: z + random(-0.5, 0.5) }, 1, 0.24);
    }
  }
  private drawVein(vein: Vein): void {
    const goal = vein.bloom.lit ? 1 : 0;
    if (vein.k === goal) return;
    vein.k =
      vein.k < 0
        ? goal
        : vein.k + Math.sign(goal - vein.k) * Math.min(Math.abs(goal - vein.k), frame.delta * 3);
    this.things!.of('vein').tint(vein.slot, tint.set(palette.hollowRoots.vein).lerp(white, vein.k));
  }
  private drawCarried(): void {
    const { trip, carried, fighter } = this;
    const copies = this.things!.of('seed');
    if (!trip.lights.carries) return copies.hide(this.seed);
    const { position, rotation } = fighter.figure.object;
    const beside = rotation.y + Math.PI / 2;
    const goal = {
      x: position.x + Math.sin(beside) * IN_HAND.aside,
      y: IN_HAND.high + Math.sin(frame.time * 2.4) * 0.1,
      z: position.z + Math.cos(beside) * IN_HAND.aside,
    };
    this.flying = Math.max(0, this.flying - frame.delta / JUMPS);
    const k = smooth(this.flying ? 12 : 10);
    for (const key of ['x', 'y', 'z'] as const) carried[key] += (goal[key] - carried[key]) * k;
    how.makeScale(1, 1, 1);
    copies.pose(this.seed, carried.x, carried.y, carried.z, how);
    if (now(14))
      this.stage.sparks.add(carried, palette.hollowRoots.glow, {
        ...{ velocity: [random(-0.2, 0.2), -0.3, random(-0.2, 0.2)], size: 0.15, life: 0.8, wander: 0.3 },
      });
  }
  /** Twice, and then it waits, as hearts do. It hurries while somebody fights below it. */
  private beat(): void {
    if (this.heart < 0) return;
    const { trip } = this;
    const isNear = isGreat(trip.plan.rooms[trip.room]!);
    const t = (frame.time * (trip.fighting && isNear ? 1.35 : 0.8)) % 1;
    const one = (from: number, by: number) => by * Math.exp(-(((t - from) / 0.06) ** 2));
    const size = 1 + one(0.12, 0.13) + one(0.34, 0.08);
    const at = this.heartAt();
    how.makeRotationY(trip.chest.turn).multiply(sized.makeScale(size, size, size));
    const copies = this.things!.of('heart');
    copies.pose(this.heart, at.x, HEART.high, at.z, how);
    copies.tint(this.heart, tint.setScalar(0.85 + (size - 1) * 4));
  }
  /** The grove is dark until something opens in it, and so is the last hall a little. */
  private darken(): void {
    const { trip, stage } = this;
    const { theme } = trip.plan.rooms[trip.room]!;
    const lit = trip.lights.shiningOn(trip.hero.position) ? 0.3 : 0;
    const goal = theme === 'grove' ? 1 - lit : theme === 'heart' ? 0.42 - lit : 0;
    if (Math.abs(goal - this.dusk) < 0.004) return;
    this.dusk += (goal - this.dusk) * smooth(1.8);
    stage.blend('below-roots', 'below-grove', this.dusk);
  }
}
/** The floor that a bud lights up: it gets brighter towards the edge, so its reach can be seen, and ends softly. */
function poolOfLight() {
  const steps = [0, 0.55, 0.9, 1, 1.05];
  const shown = [0.24, 0.13, 0.17, 0.26, 0];
  const geometry = new RingGeometry(0, 1, 48, steps.length - 1);
  const { position } = geometry.attributes;
  const { r, g, b } = new Color(palette.hollowRoots.glowDeep);
  const colors: number[] = [];
  for (let i = 0; i < position!.count; i++) {
    const [x, y] = [position!.getX(i), position!.getY(i)];
    const n = Math.round(Math.hypot(x, y) * (steps.length - 1));
    const a = Math.atan2(y, x);
    const far = steps[n]! * LIGHT.shines;
    position!.setXY(i, Math.cos(a) * far, Math.sin(a) * far);
    colors.push(r, g, b, shown[n]!);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  geometry.rotateX(-Math.PI / 2);
  return new Mesh(
    geometry,
    new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  );
}
const white = new Color(1.25, 1.25, 1.25);
/** What this view draws. The caves are somebody else's. */
const MINE = ['bloom', 'bud', 'seed', 'hedge', 'thorn', 'bridgeHalf', 'causeway', 'vein', 'heart'] as const;
