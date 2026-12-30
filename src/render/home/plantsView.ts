import { Matrix4, Quaternion, Vector3 } from 'three';
import { hitsNeeded, saplingSize, type Plant, type Rock, type Tree } from '../../core/home/plants';
import { TREE_FALL_SECONDS } from '../../core/home/home';
import type { Vec2 } from '../../core/math';
import { rock } from '../craft/goods';
import type { Flock } from '../engine/flock';
import type { Part } from '../engine/geometry';
import { seeThrough } from '../engine/models';
import type { Stage, Tween, View } from '../engine/stage';
import { palette } from '../palette';

const UP = new Vector3(0, 1, 0);
const axis = new Vector3();
const lean = new Quaternion();
const turn = new Quaternion();
const matrix = new Matrix4();
const position = new Vector3();
const scale = new Vector3();

/** A tree further away than this never hides the hero. */
const HIDES = 5.5;

interface Copy {
  flock: Flock;
  slot: number;
  size: number;
  /** The same tree, see-through, while it stands between the camera and the hero. */
  glass: number | null;
  tween: Tween | null;
}

/** Trees, saplings and rocks. Each kind is one draw call, and it stays one while a tree shakes or falls. */
export class PlantsView implements View {
  private readonly stage: Stage;
  private readonly copies = new Map<Plant, Copy>();
  private readonly flocks = new Map<string, Flock>();
  private version = -1;
  /** Trees that are see-through now. */
  private readonly inFront = new Set<Tree>();

  constructor(stage: Stage) {
    this.stage = stage;
    stage.on('treeHit', ({ tree, away }) => this.treeHit(tree, away));
    stage.on('treeFalls', ({ tree, away }) => this.treeFalls(tree, away));
    stage.on('treeDown', ({ tree, away }) => this.treeDown(tree, away));
    stage.on('rockHit', ({ rock }) => this.rockHit(rock));
    stage.on('rockBreaks', ({ rock }) => this.rockBreaks(rock));
    stage.on('treeGrown', ({ tree, from }) => {
      this.sync();
      const copy = this.copies.get(tree);
      if (!copy) return;
      copy.tween = stage.tween(0.5, (k) => {
        copy.size = from + (tree.size - from) * (1 + 0.25 * Math.sin(k * Math.PI)) * k;
        this.place(tree, copy);
      });
      stage.chips.burst({ x: tree.x, y: 2, z: tree.z }, palette.leavesGrown, 14, { up: 3 });
    });
    stage.on('seedPlanted', ({ at }) => stage.dust({ x: at.x, y: 0.2, z: at.z }, 8, 0.2));
  }

  update(): void {
    const { plants, hero } = this.stage.game.home;
    if (plants.version !== this.version) this.sync();
    for (const sapling of plants.saplings) this.grow(sapling);
    const close = plants.near.around(hero.position, HIDES).filter((p): p is Tree => p.type === 'tree');
    for (const tree of new Set([...this.inFront, ...close])) this.uncover(tree, hero.position);
  }

  // ---------- Keeping up with the simulation ----------

  private flock(key: string, parts: () => readonly Part[], cast: true | 'always' = true): Flock {
    let flock = this.flocks.get(key);
    if (!flock) {
      flock = this.stage.flock(parts(), { cast });
      this.flocks.set(key, flock);
    }
    return flock;
  }
  private sync(): void {
    const { models, game } = this.stage;
    const { plants } = game.home;
    this.version = plants.version;
    const standing = new Set(plants.list);
    for (const [plant, copy] of this.copies)
      if (!standing.has(plant)) {
        this.stage.stop(copy.tween);
        this.release(plant, copy);
      }
    for (const plant of plants.list) {
      if (this.copies.has(plant)) continue;
      let size: number;
      let flock: Flock;
      if (plant.type === 'rock') {
        const look = rock(models, plant.kind);
        flock = this.flock(plant.kind, () => look.parts);
        size = look.size * plant.size;
      } else {
        flock = this.flock(plant.kind, () => models.parts(TREE_MODELS[plant.kind]));
        size = plant.type === 'sapling' ? saplingSize(plant) : plant.size;
      }
      const slot = flock.add(plant.x, 0, plant.z, plant.turn, size);
      this.copies.set(plant, { flock, slot, size, glass: null, tween: null });
    }
  }
  private release(plant: Plant, copy: Copy): void {
    copy.flock.remove(copy.slot);
    if (copy.glass !== null) this.glass(plant).remove(copy.glass);
    this.copies.delete(plant);
  }
  private place(plant: Plant, copy: Copy, height = copy.size): void {
    copy.flock.set(copy.slot, plant.x, 0, plant.z, plant.turn, copy.size, height);
  }
  /** Leans a tree over in the direction it was hit. */
  private tilt(tree: Tree, copy: Copy, away: Vec2, angle: number, size = copy.size): void {
    lean.setFromAxisAngle(axis.set(away.z, 0, -away.x), angle);
    turn.setFromAxisAngle(UP, tree.turn);
    matrix.compose(position.set(tree.x, 0, tree.z), lean.multiply(turn), scale.setScalar(size));
    if (copy.glass === null) copy.flock.setMatrix(copy.slot, matrix);
    else this.glass(tree).setMatrix(copy.glass, matrix);
  }

  private grow(plant: Extract<Plant, { type: 'sapling' }>): void {
    const copy = this.copies.get(plant);
    const size = saplingSize(plant);
    if (!copy || copy.tween || Math.abs(copy.size - size) < 1e-4) return;
    const from = copy.size;
    copy.tween = this.stage.tween(
      0.4,
      (k) => {
        copy.size = from + (size - from) * k;
        this.place(plant, copy);
      },
      () => (copy.tween = null),
    );
  }

  // ---------- Trees in front of the hero ----------

  private glass(plant: Plant): Flock {
    return this.flock(
      `glass-${plant.kind}`,
      () => seeThrough(this.stage.models.parts(TREE_MODELS[plant.kind as Tree['kind']])),
      'always',
    );
  }
  /** The camera looks from the south-east, so a tree there hides the hero. */
  private uncover(tree: Tree, hero: Vec2): void {
    const copy = this.copies.get(tree);
    if (!copy) return void this.inFront.delete(tree);
    const dx = tree.x - hero.x;
    const dz = tree.z - hero.z;
    const inFront = (dx + dz) * Math.SQRT1_2;
    const hides = inFront > 0.2 && inFront < 4.4 && Math.abs(dx - dz) * Math.SQRT1_2 < 1.25;
    if (hides === (copy.glass !== null)) return;
    if (hides) {
      this.inFront.add(tree);
      copy.glass = this.glass(tree).add(tree.x, 0, tree.z, tree.turn, copy.size);
      copy.flock.hide(copy.slot);
    } else {
      this.inFront.delete(tree);
      this.glass(tree).remove(copy.glass!);
      copy.glass = null;
      this.place(tree, copy);
    }
  }

  // ---------- Work ----------

  private treeHit(tree: Tree, away: Vec2): void {
    const { stage } = this;
    const { x, z } = tree;
    stage.shake(0.05);
    stage.chips.burst({ x: x - away.x * 0.4, y: 1.1, z: z - away.z * 0.4 }, palette.chips, 8);
    stage.chips.burst({ x, y: 3.2, z }, palette.leaves, 5, {
      speed: 2,
      up: 1,
      size: 0.14,
      gravity: 5,
      spread: 0.8,
    });
    const copy = this.copies.get(tree);
    if (!copy || tree.hits <= 0) return;
    stage.stop(copy.tween);
    copy.tween = stage.tween(0.45, (k) => this.tilt(tree, copy, away, 0.075 * Math.sin(k * 14) * (1 - k)));
  }
  private treeFalls(tree: Tree, away: Vec2): void {
    const { stage } = this;
    const copy = this.copies.get(tree);
    if (!copy) return;
    // It has left the simulation, so from here this tween owns the copy.
    this.copies.delete(tree);
    stage.stop(copy.tween);
    const end = Math.PI * 0.485;
    stage.tween(
      TREE_FALL_SECONDS,
      (k) => this.tilt(tree, copy, away, end * k ** 3),
      () =>
        stage.tween(
          0.3,
          (k) => this.tilt(tree, copy, away, end, copy.size * (1 - k)),
          () => this.release(tree, copy),
        ),
    );
    const stump = stage.models.make('stump');
    stump.scale.set(5.2, 2.2, 5.2);
    stump.position.set(tree.x, 0, tree.z);
    stage.root.add(stump);
    stage.after(2.6, () =>
      stage.tween(
        0.5,
        (k) => (stump.position.y = -k * 1.2),
        () => stage.root.remove(stump),
      ),
    );
  }
  private treeDown({ x, z }: Tree, away: Vec2): void {
    const { stage } = this;
    stage.shake(0.26);
    for (let i = 1; i < 5; i++) stage.dust({ x: x + away.x * i, y: 0.2, z: z + away.z * i }, 5);
    stage.chips.burst({ x: x + away.x * 3, y: 0.5, z: z + away.z * 3 }, palette.leavesDown, 16, {
      speed: 5,
      size: 0.16,
      spread: 1,
    });
  }

  private rockHit(target: Rock): void {
    const { stage } = this;
    const at = { x: target.x, y: 1.1, z: target.z };
    stage.shake(0.07);
    stage.chips.burst(at, palette.rock[target.kind], 10, { speed: 5 });
    if (target.kind !== 'stone') stage.sparks.burst(at, palette.oreSpark[target.kind], 5, { speed: 4 });
    const copy = this.copies.get(target);
    if (!copy) return;
    const whole = rock(stage.models, target.kind).size * target.size;
    const size = whole * (0.8 + (0.2 * target.hits) / hitsNeeded(target));
    stage.stop(copy.tween);
    copy.tween = stage.tween(0.2, (k) => {
      const squash = Math.sin(k * Math.PI);
      copy.size = size * (1 + squash * 0.12);
      this.place(target, copy, size * (1 - squash * 0.1));
    });
  }
  private rockBreaks({ x, z, kind }: Rock): void {
    const { stage } = this;
    stage.shake(0.25);
    stage.chips.burst({ x, y: 1.1, z }, palette.rock[kind], 26, { speed: 7, up: 6, size: 0.2, spread: 0.7 });
    stage.dust({ x, y: 0.3, z }, 14);
  }
}

export const TREE_MODELS = {
  pine: 'treePine',
  pineTall: 'treePineTall',
  round: 'treeRound',
  block: 'treeBlock',
  cone: 'treeCone',
  autumnRound: 'treeRoundAutumn',
  autumnBlock: 'treeBlockAutumn',
} as const satisfies Record<Tree['kind'], string>;
/** Height of a full-grown tree, for the arrow above it. */
export const TREE_HEIGHT = 5.2;
