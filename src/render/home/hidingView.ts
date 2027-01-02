import { type Group, Matrix4, Mesh, Quaternion, Raycaster, Vector3 } from 'three';
import { pops } from '../../app/pops';
import type { TreeFindId, TreeKind } from '../../core/data';
import type { Tree } from '../../core/home/plants';
import type { GameEvents } from '../../core/gameEvents';
import { distance, type Vec2 } from '../../core/math';
import { levelOf } from '../../core/rules/skills';
import { curio } from '../craft/curios';
import { bee, beesNest, birdsNest, hollowTrunk } from '../craft/finds';
import { treeParts } from '../craft/trees';
import type { Assortment } from '../engine/assortment';
import { ease, frame, now, random } from '../engine/frame';
import type { Flock } from '../engine/flock';
import { bake, build } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { SIGNS_FROM } from './overviewView';
import { fallen, type PlantsView } from './plantsView';

/** Everything in a tree looks at the camera, or nobody would see it. */
const TO_CAMERA = Math.PI / 4;
/** Paces beyond the picture that are ready, so nothing appears at its edge. */
const AHEAD = 10;
/** Bees fly where the hero is this close, around so many nests. */
const BEES = { near: 26, nests: 3, each: 5 } as const;
/** Seconds that bees stay when their tree is gone. */
const ANGRY = 2.6;
const DOWN = new Vector3(0, -1, 0);
const UP = new Vector3(0, 1, 0);
const AWAY = new Vector3(-Math.sin(TO_CAMERA), 0, -Math.cos(TO_CAMERA));
const ray = new Raycaster();
const from = new Vector3();
const pose = new Matrix4();
const step = new Matrix4();
const lean = new Quaternion();
const axis = new Vector3();

interface Hung {
  readonly id: TreeFindId;
  readonly slot: number;
  /** From the foot of the tree. */
  readonly at: Vector3;
  readonly size: number;
}
interface Swarm {
  /** Where they fly around, above the ground. */
  readonly at: Vector3;
  /** When their nest broke, or null while it hangs. */
  left: number | null;
}

/**
 * Nests and hollow trunks. What is in a tree follows from its number, so only what is close to the picture is made. It falls
 * with its tree, and breaks open on the ground.
 */
export class HidingView implements View {
  private readonly stage: Stage;
  private readonly trunks: PlantsView;
  /** The tree that shakes, with what hangs in it. */
  private shaking: Tree | null = null;
  private readonly things: Assortment<TreeFindId>;
  private readonly trees = new Map<Tree, readonly Hung[]>();
  private readonly shapes = new Map<TreeKind, Mesh[]>();
  private readonly bees: Flock;
  private readonly swarm: { readonly slot: number; readonly phase: number; x: number; z: number }[];
  private readonly swarms = new Map<Tree, Swarm>();
  private plants = -1;
  private level = -1;
  private ready = { left: 0, right: 0, top: 0, bottom: 0 };

  constructor(stage: Stage, trunks: PlantsView) {
    this.stage = stage;
    this.trunks = trunks;
    this.things = stage.assortment<TreeFindId>(
      new Map([
        ['bees', beesNest()],
        ['nest', birdsNest()],
        ['hollow', hollowTrunk(stage.models)],
      ]),
      { farCells: 7 },
    );
    const room = BEES.nests * BEES.each;
    this.bees = stage.flock(bee(), { room, cast: false });
    this.swarm = Array.from({ length: room }, () => {
      const slot = this.bees.add(0, 0, 0);
      this.bees.hide(slot);
      return { slot, phase: random(0, 9), x: 0, z: 0 };
    });
    stage.on('treeFalls', ({ tree, away }) => this.falls(tree, away));
    stage.on('treeGave', (gave) => this.opens(gave));
  }

  update(): void {
    const { stage, ready } = this;
    const { left, right, top, bottom } = stage.ground;
    const { plants } = stage.game.home;
    const { level } = levelOf(stage.game.player.xp.woodcutting);
    this.things.lookFrom(stage.overview > SIGNS_FROM);
    const isInside = left >= ready.left && right <= ready.right && top >= ready.top && bottom <= ready.bottom;
    if (!isInside || plants.version !== this.plants || level !== this.level) {
      if (level !== this.level) for (const tree of [...this.trees.keys()]) this.release(tree);
      this.plants = plants.version;
      this.level = level;
      if (!isInside)
        this.ready = {
          left: left - AHEAD,
          right: right + AHEAD,
          top: top - AHEAD,
          bottom: bottom + AHEAD,
        };
      this.sync();
    }
    this.rattle();
    this.fly();
  }
  dispose(): void {
    this.shapes.clear();
  }

  // ---------- Where things are ----------

  private sync(): void {
    const { stage, ready } = this;
    const { plants, finds } = stage.game.home;
    const middle = { x: (ready.left + ready.right) / 2, z: (ready.top + ready.bottom) / 2 };
    const reach = Math.hypot(ready.right - ready.left, ready.bottom - ready.top) / 2;
    const close = new Set<Tree>();
    for (const plant of plants.near.around(middle, reach)) if (plant.type === 'tree') close.add(plant);
    for (const tree of [...this.trees.keys()]) if (!close.has(tree)) this.release(tree);
    for (const tree of close) {
      if (this.trees.has(tree)) continue;
      const ids = finds.in(tree);
      if (!ids.length) continue;
      this.trees.set(
        tree,
        ids.map((id, i) => {
          const { at, size } = this.placeIn(tree, id, i);
          const slot = this.things.of(id).add(tree.x + at.x, at.y, tree.z + at.z, TO_CAMERA, size);
          return { id, slot, at, size };
        }),
      );
      const nest = this.trees.get(tree)!.find(({ id }) => id === 'bees');
      if (nest) this.swarms.set(tree, { at: nest.at, left: null });
    }
  }
  private release(tree: Tree): void {
    for (const { id, slot } of this.trees.get(tree) ?? []) this.things.of(id).remove(slot);
    this.trees.delete(tree);
    if (this.swarms.get(tree)?.left === null) this.swarms.delete(tree);
  }

  /** On or in the crown that this tree has, on the side of the camera. */
  private placeIn(tree: Tree, id: TreeFindId, i: number): { at: Vector3; size: number } {
    const { size } = tree;
    if (id === 'hollow') return { at: new Vector3(0, -0.02, 0), size: size * 1.06 };
    // A little to one side, so that no two trees look the same. The second thing goes to the other side.
    const side = (((tree.index ?? 0) % 2) * 2 - 1) * (i ? -1 : 1);
    if (id === 'nest') {
      const front = 0.62;
      const top = this.hit(tree, side * 0.3, front, DOWN) ?? 3.2;
      return { at: spotOf(side * 0.3, top - 0.16, front).multiplyScalar(size), size: 1.25 };
    }
    // Under the edge of the crown, where one is high enough, or else against it.
    for (let front = 1.5; front > 0.7; front -= 0.2) {
      const under = this.hit(tree, side * 0.55, front, UP);
      if (under !== null && under > 1.75 && under < 3.2)
        return { at: spotOf(side * 0.55, under + 0.14, front).multiplyScalar(size), size: 1.15 };
    }
    const front = this.hit(tree, side * 0.35, 2.35, AWAY) ?? 0.6;
    return { at: spotOf(side * 0.35, 2.75, front + 0.18).multiplyScalar(size), size: 1.1 };
  }
  /** Where a line meets the crown: how high, or for a level line how far to the front. In the size of the model. */
  private hit(tree: Tree, right: number, other: number, way: Vector3): number | null {
    let meshes = this.shapes.get(tree.kind);
    if (!meshes) {
      meshes = treeParts(this.stage.models, tree.kind).map(
        ([geometry, material]) => new Mesh(geometry, material),
      );
      this.shapes.set(tree.kind, meshes);
    }
    if (way === AWAY) from.copy(spotOf(right, other, 6));
    else from.copy(spotOf(right, way === DOWN ? 9 : 0.4, other));
    ray.set(from, way);
    let best: Vector3 | null = null;
    for (const mesh of meshes) {
      mesh.rotation.y = tree.turn;
      mesh.updateMatrixWorld();
      const [first] = ray.intersectObject(mesh, false);
      if (first && (!best || first.point.distanceTo(from) < best.distanceTo(from))) best = first.point;
    }
    if (!best) return null;
    return way === AWAY ? (best.x + best.z) * Math.SQRT1_2 : best.y;
  }

  // ---------- Bees ----------

  /** They circle the closest nests. */
  private fly(): void {
    const { stage, swarms, bees } = this;
    const { hero } = stage.game.home;
    const near = [...swarms]
      .filter(([tree]) => distance(tree, hero.position) < BEES.near && stage.overview < 0.3)
      .sort(([a], [b]) => distance(a, hero.position) - distance(b, hero.position));
    this.swarm.forEach((one, i) => {
      const at = near[Math.floor(i / BEES.each)];
      if (!at) return bees.hide(one.slot);
      const [tree, { at: nest, left }] = at;
      const t = frame.time * (left === null ? 1.5 : 4) + one.phase * 3;
      const wide = (left === null ? 0.75 : 0.9 + (ANGRY - left) * 1.3) + 0.3 * Math.sin(t * 0.7 + i);
      const x = tree.x + nest.x + Math.sin(t) * wide;
      const z = tree.z + nest.z + Math.cos(t * 1.1) * wide;
      const rise = left === null ? 0 : (ANGRY - left) * 1.1;
      const y =
        Math.max(0.5, nest.y * (left === null ? 1 : 0.3)) + rise + 0.35 * Math.sin(t * 1.7 + one.phase);
      const size = (left === null ? 1 : Math.min(1, left)) * 1.15;
      bees.set(one.slot, x, y, z, Math.atan2(x - one.x, z - one.z), Math.max(0.01, size));
      one.x = x;
      one.z = z;
    });
    for (const [tree, swarm] of swarms)
      if (swarm.left !== null && (swarm.left -= frame.delta) <= 0) swarms.delete(tree);
  }

  // ---------- When the tree shakes or falls ----------

  private rattle(): void {
    const { shake } = this.trunks;
    const tree = shake?.tree ?? null;
    if (this.shaking && this.shaking !== tree) this.tilt(this.shaking, { x: 1, z: 0 }, 0);
    this.shaking = tree;
    if (shake) this.tilt(shake.tree, shake.away, shake.angle);
  }
  /** Leans what hangs in a tree over, as the tree does. */
  private tilt(tree: Tree, away: Vec2, angle: number, hung = this.trees.get(tree)): void {
    if (!hung) return;
    lean.setFromAxisAngle(axis.set(away.z, 0, -away.x), angle);
    for (const { id, slot, at, size } of hung) {
      if (id === 'hollow') continue;
      pose
        .makeRotationFromQuaternion(lean)
        .multiply(step.makeTranslation(at.x, at.y, at.z))
        .multiply(step.makeRotationY(TO_CAMERA))
        .multiply(step.makeScale(size, size, size));
      this.things.of(id).pose(slot, tree.x, 0, tree.z, pose);
    }
  }

  /** Nests go down with the crown. A hollow trunk stays where it is until the tree lies on the ground. */
  private falls(tree: Tree, away: Vec2): void {
    const { stage, things } = this;
    const hung = this.trees.get(tree);
    if (!hung) return;
    this.trees.delete(tree);
    const swarm = this.swarms.get(tree);
    if (swarm) swarm.left = ANGRY;
    const { seconds, end } = fallen(stage, tree, away);
    stage.tween(
      seconds,
      (k) => this.tilt(tree, away, end * k ** 3, hung),
      () => {
        for (const { id, slot } of hung) things.of(id).remove(slot);
      },
    );
  }

  /** It breaks open, and shows what was in it. */
  private opens({ at, away, find, coins, curio: old }: GameEvents['treeGave']): void {
    const { stage } = this;
    const { finds } = palette;
    const spot = find === 'hollow' ? { x: at.x, z: at.z } : { x: at.x + away.x * 3, z: at.z + away.z * 3 };
    const colors =
      find === 'bees'
        ? [...finds.comb, finds.honey]
        : find === 'nest'
          ? [...finds.twigs, ...finds.eggs]
          : finds.hollow.slice(1);
    stage.chips.burst({ ...spot, y: 0.7 }, colors, 26, { speed: 5, up: 6, size: 0.17, spread: 0.5 });
    stage.sparks.burst({ ...spot, y: 0.9 }, [palette.gold, palette.goldLight], find === 'hollow' ? 26 : 12, {
      speed: 4,
      up: 6,
    });
    stage.dust({ ...spot, y: 0.3 }, 10, 0.3);
    stage.shake(0.12);
    if (coins) {
      const on = stage.toScreen(at.x, 1.6, at.z);
      if (on) pops.emit('float', { ...on, text: `+${coins} coins`, tone: 'gold' });
    }
    if (old) stage.after(0.25, () => this.show(build(bake(curio(old))), at));
  }
  /** Something old rises out of the trunk, turns in the light, and goes to the hero. */
  private show(object: Group, at: Vec2): void {
    const { stage } = this;
    const { hero } = stage.game.home;
    const dark = stage.halo({ ...at, y: 1.9 }, palette.goldLight, 4, true);
    stage.stand(object);
    stage.tween(
      2.6,
      (k) => {
        const rise = ease.back(Math.min(1, k * 4));
        const go = Math.max(0, (k - 0.82) / 0.18) ** 2;
        object.position.set(
          at.x + (hero.position.x - at.x) * go,
          0.4 + rise * 1.35 * (1 - go * 0.4) + Math.sin(k * 14) * 0.04,
          at.z + (hero.position.z - at.z) * go,
        );
        object.rotation.y = TO_CAMERA + k * Math.PI * 2;
        object.scale.setScalar(Math.max(0.01, 1.7 * rise * (1 - go)));
        if (now(14))
          stage.sparks.add(
            { x: at.x + random(-0.7, 0.7), y: random(0.8, 2.5), z: at.z + random(-0.7, 0.7) },
            palette.goldLight,
            { velocity: [0, 0.8, 0], size: 0.14, life: 0.9 },
          );
      },
      () => {
        dark();
        stage.root.remove(object);
      },
    );
  }
}

/** So far to the right and to the front as the camera sees it. */
function spotOf(right: number, y: number, front: number): Vector3 {
  return new Vector3((right + front) * Math.SQRT1_2, y, (front - right) * Math.SQRT1_2);
}
