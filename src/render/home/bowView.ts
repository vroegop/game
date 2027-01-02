import { Box3, Group, type Material, Mesh, Quaternion, Vector3, type WebGLRenderer } from 'three';
import { showsCircle } from '../../app/circles';
import { useGame } from '../../app/store';
import { SHOT, type Tier } from '../../core/data';
import { clamp } from '../../core/math';
import { arrowBefore, bowBefore, NOCK, STRING, stringPart } from '../craft/bowInHand';
import { leafFrame } from '../craft/cover';
import { calm, ease, frame, smooth } from '../engine/frame';
import type { Part } from '../engine/geometry';
import { copyMaterial } from '../engine/models';
import { drawGleam } from '../engine/mark';
import type { Stage, View } from '../engine/stage';
import type { Eyes } from './eyes';

/** It is drawn over everything, so that no leaf or trunk goes through it. */
const ORDER = 60;
/** How the bow is held: carried low, held ready for a deer, and with the string pulled. */
interface Hold {
  at: readonly [x: number, y: number, z: number];
  /** Leaning over to the side, and turned to the left. */
  lean: number;
  turn: number;
  nod: number;
}
const HOLDS = {
  away: { at: [-0.1, -1.15, -0.9], lean: -0.5, turn: 0.3, nod: -0.3 },
  low: { at: [-0.13, -0.6, -1.02], lean: -0.66, turn: 0.22, nod: -0.16 },
  ready: { at: [-0.08, -0.4, -1.0], lean: -0.8, turn: 0.1, nod: -0.06 },
  drawn: { at: [-0.035, -0.235, -0.92], lean: -0.95, turn: 0, nod: 0 },
} as const satisfies Record<string, Hold>;
const SIZE = 0.62;
/** How far the string comes back, in paces of the bow, and how much the limbs give. */
const PULL = 0.62;
const BENDS = { along: 0.07, back: 0.55 };
/** Seconds for the next arrow to come from the quiver. */
const NEXT = 0.85;
/** How far the pulled bow sways while an arrow would miss, in paces from the eyes. */
const SWAYS = { aside: 0.03, high: 0.022 };
/** The leaves around the view of who hides, in paces from the eyes, and how far they go aside. */
const LEAVES = { far: 0.62, aside: 0.17 };
/** The lens for which the holds were chosen. */
const LENS = Math.tan((62 * Math.PI) / 360);

const UP = new Vector3(0, 1, 0);
const nock = new Vector3();
const tip = new Vector3();
const way = new Vector3();
const spin = new Quaternion();

/**
 * The bow and the arrow, as the hunter sees them. There are no hands: from so close they ask for far more detail than
 * anything else in this world has, and they hide what the player looks at.
 */
export class BowView implements View {
  private readonly stage: Stage;
  private readonly eyes: Eyes;
  /** Moves with the head. */
  private readonly all = new Group();
  private readonly bow = new Group();
  private readonly limbs = new Group();
  private readonly strings: readonly [Mesh, Mesh];
  private readonly arrow = new Group();
  private readonly hold = { x: 0, y: -1, z: -0.9, lean: 0, turn: 0, nod: 0 };
  private readonly materials = new Map<Material, Material>();
  private readonly leaves: readonly Group[];
  /** How far the leaves are in the view, 0 to 1. */
  private hides = 0;
  private made: Tier | null = null;
  /** How far the string is back, 0 to 1. */
  private pull = 0;
  /** Seconds since the last shot. */
  private since = NEXT;
  /** The point of the arrow, from its middle. */
  private readonly point = new Vector3();
  /** How restless the pulled bow is, 0 to 1. */
  private sways = 0;
  private was = { pitch: 0 };
  private lag = { x: 0, y: 0 };

  constructor(stage: Stage, eyes: Eyes) {
    this.stage = stage;
    this.eyes = eyes;
    const string = () => this.meshes(stringPart())[0]!;
    this.strings = [string(), string()];
    this.limbs.scale.setScalar(SIZE);
    this.bow.add(this.limbs, ...this.strings, this.arrow);
    this.leaves = ([1, -1] as const).map((side) => {
      const frame = new Group().add(...this.meshes(leafFrame(side)));
      for (const mesh of frame.children) mesh.renderOrder = ORDER + 2;
      return frame;
    });
    this.all.add(this.bow, ...this.leaves);
    this.all.visible = false;
    stage.root.add(this.all);
    stage.on('arrowLoosed', () => (this.since = 0));
    stage.on('huntStarts', () => {
      Object.assign(this.hold, { x: HOLDS.away.at[0], y: HOLDS.away.at[1] });
      this.since = NEXT;
    });
  }

  private meshes(parts: readonly Part[]): Mesh[] {
    return parts.map(([geometry, source]) => {
      let material = this.materials.get(source);
      if (!material) {
        material = copyMaterial(source);
        // It waits for everything that is see-through, as the ground with the signs of a hunt is.
        material.transparent = true;
        this.materials.set(source, material);
      }
      const mesh = new Mesh(geometry, material);
      mesh.renderOrder = ORDER + 1;
      mesh.frustumCulled = false;
      return mesh;
    });
  }
  private make(): void {
    const { game } = this.stage;
    const tier = game.player.gear.bow;
    if (tier === this.made) return;
    this.made = tier;
    this.empty();
    this.limbs.add(...this.meshes(bowBefore(tier)));
    this.arrow.add(...this.meshes(arrowBefore()));
    this.point.set(0, 0, new Box3().setFromObject(this.arrow).min.z);
    // The first of them starts with a clean slate for what is near and far.
    const first = this.limbs.children[0] as Mesh;
    first.renderOrder = ORDER;
    first.onBeforeRender = (gl: WebGLRenderer) => {
      gl.state.buffers.depth.setMask(true);
      gl.clearDepth();
    };
    this.arrow.scale.setScalar(SIZE);
  }
  private empty(): void {
    for (const group of [this.limbs, this.arrow]) {
      group.traverse((node) => node instanceof Mesh && (node.geometry as Mesh['geometry']).dispose());
      group.clear();
    }
  }

  update(): void {
    const { stage, all, eyes } = this;
    const { stalk } = stage.game.home;
    all.visible = stage.eyes > 0.6;
    if (!all.visible) return drawGleam(null, 0, false);
    this.make();
    const { camera } = stage;
    all.position.copy(camera.position);
    all.quaternion.copy(camera.quaternion);
    // A closer lens would make the bow larger too.
    const lens = Math.tan((camera.fov * Math.PI) / 360) / LENS;
    // Whoever holds the phone with the left hand draws with that one.
    all.scale.set(useGame.getState().settings.leftHand ? -lens : lens, lens, 1);

    const { drawn } = stalk;
    this.since += frame.delta;
    const wanted = drawn === null ? 0 : ease.out(clamp(drawn / SHOT.draw, 0, 1));
    // It snaps forward.
    this.pull = wanted > this.pull ? wanted : Math.max(wanted, this.pull - frame.delta * 14);
    this.carry(
      !stalk.active || stage.eyes < 0.9 ? 'away' : drawn !== null ? 'drawn' : stalk.target ? 'ready' : 'low',
    );
    this.string();
    this.shine();
    this.look(camera.aspect);
    this.was.pitch = eyes.pitch;
  }
  /** Light runs to the arrowhead, and it shines for as long as an arrow would hit. */
  private shine(): void {
    const { stage, arrow, point } = this;
    const { stalk } = stage.game.home;
    const isOn = stalk.drawn !== null && stalk.drawn >= SHOT.draw && stalk.isClear && !showsCircle('hunting');
    if (!isOn) return drawGleam(null, 0, false);
    drawGleam(stage.pageOf(arrow.localToWorld(tip.copy(point))), 1 - (stalk.ring ?? 1), stalk.isSteady);
  }
  /** Out between the leaves of a bush. */
  private look(aspect: number): void {
    const { leaves, eyes, lag } = this;
    const isIn = this.stage.game.home.stalk.bush !== null;
    this.hides += ((isIn ? 1 : 0) - this.hides) * smooth(isIn ? 5 : 7);
    const wide = LENS * LEAVES.far * aspect;
    leaves.forEach((half, i) => {
      const side = i ? 1 : -1;
      half.visible = this.hides > 0.02;
      const sways = calm ? 0 : Math.sin(frame.time * 1.3 + i * 2) * 0.004;
      half.position.set(
        side * (wide + (1 - this.hides) * LEAVES.aside + sways) + lag.x * 0.25,
        lag.y * 0.4 - eyes.walks * Math.abs(Math.cos(eyes.stride * Math.PI)) * 0.006,
        -LEAVES.far,
      );
      half.rotation.z = sways * 2;
    });
  }

  /** Brings the bow to where it belongs, a little behind every movement of the head. */
  private carry(how: keyof typeof HOLDS): void {
    const { hold, eyes, bow, lag, since, was } = this;
    const { at, lean, turn, nod } = HOLDS[how];
    const k = smooth(how === 'drawn' ? 11 : 6);
    const go = (from: number, to: number) => from + (to - from) * k;
    Object.assign(hold, {
      x: go(hold.x, at[0]),
      y: go(hold.y, at[1]),
      z: go(hold.z, at[2]),
      lean: go(hold.lean, lean),
      turn: go(hold.turn, turn),
      nod: go(hold.nod, nod),
    });
    const nods = frame.delta ? (eyes.pitch - was.pitch) / frame.delta : 0;
    lag.x += (clamp(eyes.swings * 0.03, -0.07, 0.07) - lag.x) * smooth(7);
    lag.y += (clamp(-nods * 0.025, -0.05, 0.05) - lag.y) * smooth(7);
    const still = calm ? 0 : 1 - 0.75 * this.pull;
    const step = eyes.stride * Math.PI;
    // It sways while the archer is not ready, and holds still when an arrow would hit.
    const { stalk } = this.stage.game.home;
    const restless = stalk.drawn === null || stalk.isSteady ? 0 : this.pull;
    this.sways += (restless - this.sways) * smooth(restless ? 5 : 16);
    const sway = calm ? 0 : this.sways;
    const swayX = sway * Math.sin(frame.time * 5.3) * SWAYS.aside;
    const swayY = sway * Math.sin(frame.time * 7.9 + 1) * SWAYS.high;
    const x = hold.x + swayX + lag.x + still * eyes.walks * Math.sin(step) * 0.014;
    const breath = Math.sin(frame.time * 1.7) * 0.0045;
    const y = hold.y + swayY + lag.y + still * (breath - eyes.walks * Math.abs(Math.cos(step)) * 0.016);
    // The bow jumps forward when the arrow goes.
    const kick = since < 0.4 ? Math.sin((since / 0.4) * Math.PI) * (1 - since / 0.4) : 0;
    bow.position.set(x, y, hold.z - kick * 0.09);
    bow.rotation.set(hold.nod - kick * 0.1, hold.turn + lag.x * 1.2, hold.lean + kick * 0.16, 'YXZ');
  }

  /** The string, and the arrow on it. */
  private string(): void {
    const { pull, limbs, strings, arrow, since } = this;
    const [along, back] = [1 - BENDS.along * pull, 1 + BENDS.back * pull];
    limbs.scale.set(SIZE, SIZE * along, SIZE * back);
    const shakes = since < 0.35 ? Math.sin(since * 95) * (1 - since / 0.35) * 0.02 : 0;
    nock.set(shakes, 0, STRING.back * SIZE + pull * PULL);
    for (const [i, side] of [1, -1].entries()) {
      const string = strings[i]!;
      tip.set(0, side * STRING.tip * along * SIZE, STRING.back * back * SIZE);
      way.copy(tip).sub(nock);
      string.position.copy(nock);
      string.scale.set(1, way.length(), 1);
      string.quaternion.copy(spin.setFromUnitVectors(UP, way.normalize()));
    }
    // The next arrow comes from behind the shoulder.
    const fetch = clamp(since / NEXT, 0, 1);
    const gone = since < NEXT ? Math.sin(Math.min(1, fetch * 1.05) * Math.PI) : 0;
    arrow.visible = fetch > 0.55 && this.stage.game.player.stock.arrows > 0;
    arrow.position.set(0.012 + gone * 0.3, 0.02 - gone * 0.5, nock.z - NOCK * SIZE + gone * 0.2);
    arrow.rotation.set(gone * 0.7, gone * -0.4, 0);
  }

  dispose(): void {
    this.empty();
    for (const string of this.strings) string.geometry.dispose();
    for (const half of this.leaves) for (const mesh of half.children) (mesh as Mesh).geometry.dispose();
    for (const material of this.materials.values()) material.dispose();
  }
}
