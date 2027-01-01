import {
  AdditiveBlending,
  type BufferGeometry,
  ConeGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isDungeon, LANDMARK_IDS, repairInfo, type LandmarkId } from '../../core/data';
import { LANDMARK_SPOTS, regionAt, type HillId, type Scenery } from '../../core/home/layout';
import { distance, type Vec2 } from '../../core/math';
import { landmark, LIGHT_HEIGHT, MILL_HUB, millSails, MINE_LAMP } from '../craft/ruins';
import type { Flock } from '../engine/flock';
import { ease, frame, now, random, smooth } from '../engine/frame';
import { bake, build, type Part } from '../engine/geometry';
import { type Models, regrass, seeThrough } from '../engine/models';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

interface Look {
  parts: (models: Models) => readonly Part[];
  /** Half as wide and as high as it looks, to know when it hides the hero. */
  half: number;
  height: number;
}
const hill =
  (id: HillId) =>
  (models: Models): Part[] =>
    bake(new Group().add(models.make(id)));
/** A landmark as it looks once it is repaired. */
const whole = (id: LandmarkId) => (models: Models) => {
  const g = new Group().add(build(landmark(models, id, repairInfo(id).steps.length)));
  if (id === 'mill') {
    const sails = build(millSails(models));
    sails.position.set(...MILL_HUB);
    g.add(sails);
  }
  return bake(g);
};
export const LOOKS: Record<Scenery['id'], Look> = {
  hillSmall: { parts: hill('hillSmall'), half: 2.3, height: 4 },
  hillSquare: { parts: hill('hillSquare'), half: 5, height: 4 },
  hillLong: { parts: hill('hillLong'), half: 5.4, height: 4 },
  lighthouse: { parts: whole('lighthouse'), half: 2.2, height: 12 },
  mill: { parts: whole('mill'), half: 3.4, height: 10 },
  oak: { parts: whole('oak'), half: 5.4, height: 14 },
  mine: { parts: whole('mine'), half: 5.6, height: 6.6 },
  wreck: { parts: whole('wreck'), half: 3, height: 10 },
};
/** Paces from which a heavy step is felt. */
const NEARBY = 25;
/** Radians per second. */
const SAIL_SPEED = 0.75;
/** Colors that fly around at a blow. */
const CHIPS = { mine: palette.stone, chop: palette.wood, hammer: palette.wood, use: palette.dust } as const;

interface Kind {
  flock: Flock;
  /** The same thing, see-through, while it stands between the camera and the hero. */
  glass: Flock;
}
interface Copy extends Kind {
  readonly thing: Scenery;
  readonly look: Look;
  slot: number;
  glassSlot: number | null;
}

/** Hills and landmarks. A landmark looks different after every step of its repair. */
export class SceneryView implements View {
  private readonly stage: Stage;
  private readonly copies: Copy[];
  private readonly kinds = new Map<string, Kind>();
  private readonly landmarks = new Map<LandmarkId, Copy>();
  /** The sails of the mill turn, so they are a model of their own. */
  private sails: { solid: Group; glass: Group; speed: number; turned: number } | null = null;
  private beam: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;

  constructor(stage: Stage) {
    this.stage = stage;
    const { repairs, plants, crew } = stage.game.home;
    this.copies = plants.scenery.map((thing) => {
      const look = LOOKS[thing.id];
      const kind = isHill(thing.id)
        ? this.hill(thing, look)
        : this.ruin(thing.id, repairs.stepOf(thing.id), !!crew.of(thing.id));
      const slot = kind.flock.add(thing.x, 0, thing.z, thing.turn, thing.size);
      const copy: Copy = { thing, look, ...kind, slot, glassSlot: null };
      if (!isHill(thing.id)) this.landmarks.set(thing.id, copy);
      return copy;
    });
    for (const id of LANDMARK_IDS) if (repairs.isDone(id)) this.revive(id, 1);

    stage.on('repairFed', ({ id }) => {
      const at = stage.game.home.repairs.edgeOf(id);
      stage.dust({ x: at.x, y: 1, z: at.z }, 2, 0.16);
    });
    stage.on('repairBlow', ({ at, move }) => {
      stage.chips.burst({ x: at.x, y: 0.9, z: at.z }, CHIPS[move], 9, { speed: 3.4, up: 3.2, size: 0.17 });
      stage.shake(0.05);
    });
    stage.on('repairStep', ({ id, step }) => this.change(id, step));
    // Material lies ready, also when nobody has time yet.
    for (const type of ['buildBegan', 'buildWaits'] as const)
      stage.on(type, ({ id }) => !isDungeon(id) && this.prepare(id));
    stage.on('repaired', ({ id }) => this.celebrate(id));
  }

  update(): void {
    const { stage, sails, beam } = this;
    const { position } = stage.game.home.hero;
    for (const copy of this.copies) this.uncover(copy, position);
    if (sails) {
      const isGrinding = stage.game.home.works.coming('flour') > 0;
      sails.speed += (SAIL_SPEED * (isGrinding ? 2 : 1) - sails.speed) * smooth(0.5);
      sails.turned += sails.speed * frame.delta;
      const hidden = this.landmarks.get('mill')!.glassSlot !== null;
      sails.solid.visible = !hidden;
      sails.glass.visible = hidden;
      for (const mill of [sails.solid, sails.glass]) mill.children[0]!.rotation.z = sails.turned;
    }
    if (beam) {
      beam.rotation.y = frame.time * 0.5;
      beam.material.opacity = Math.max(0, stage.glow - 0.4) * 0.42;
      beam.visible = beam.material.opacity > 0.01;
    }
    // Leaves float down from the healed oak.
    const { oak } = LANDMARK_SPOTS;
    const nearOak = Math.hypot(oak.x - position.x, oak.z - position.z) < 25;
    if (nearOak && stage.game.home.repairs.isDone('oak') && now(2)) {
      const at = { x: oak.x + random(-4, 4), y: random(5, 8), z: oak.z + random(-4, 4) };
      const velocity = [random(-0.3, 0.3), -0.9, random(-0.3, 0.3)] as const;
      stage.sparks.add(at, palette.leavesGrown, { velocity, size: 0.2, life: 5, wander: 0.7 });
    }
  }
  dispose(): void {
    this.beam?.geometry.dispose();
    this.beam?.material.dispose();
  }

  private hill(thing: Scenery, look: Look): Kind {
    // The top of a hill has the color of the land around it.
    const region = regionAt(thing.x, thing.z);
    const [grass] = palette.regions[region].grass;
    return this.kind(
      thing.id + region,
      () => look.parts(this.stage.models),
      (parts) => regrass(parts, grass),
    );
  }
  private ruin(id: LandmarkId, step: number, isBuilding = false): Kind {
    const key = `${id}${step}${isBuilding ? 'builds' : ''}`;
    return this.kind(key, () => landmark(this.stage.models, id, step, isBuilding));
  }
  private kind(
    key: string,
    make: () => readonly Part[],
    dress: (parts: readonly Part[]) => readonly Part[] = (parts) => parts,
  ): Kind {
    let kind = this.kinds.get(key);
    if (!kind) {
      const parts = make();
      kind = {
        flock: this.stage.flock(dress(parts), { room: 4 }),
        glass: this.stage.flock(dress(seeThrough(parts)), { room: 2, cast: 'always' }),
      };
      this.kinds.set(key, kind);
    }
    return kind;
  }

  // ---------- Repairs ----------

  /** Poles and planks for a helper. */
  private prepare(id: LandmarkId): void {
    const kind = this.ruin(id, this.stage.game.home.repairs.stepOf(id), true);
    if (kind.flock !== this.landmarks.get(id)!.flock) this.change(id, kind);
  }
  /** The next step stands there, with a little bounce and a lot of dust. */
  private change(id: LandmarkId, to: number | Kind): void {
    const { stage } = this;
    const copy = this.landmarks.get(id)!;
    const { thing, look } = copy;
    copy.flock.remove(copy.slot);
    if (copy.glassSlot !== null) copy.glass.remove(copy.glassSlot);
    copy.glassSlot = null;
    Object.assign(copy, typeof to === 'number' ? this.ruin(id, to) : to);
    copy.slot = copy.flock.add(thing.x, 0, thing.z, thing.turn, thing.size);
    stage.tween(0.5, (k) => {
      if (copy.glassSlot !== null) return;
      const high = 0.9 + 0.1 * ease.back(k);
      copy.flock.set(copy.slot, thing.x, 0, thing.z, thing.turn, 2 - high, high);
    });
    // A helper may finish it while the player is somewhere else.
    if (distance(stage.game.home.hero.position, thing) < NEARBY) stage.shake(0.18);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const at = { x: thing.x + Math.cos(a) * look.half, y: 0.4, z: thing.z + Math.sin(a) * look.half };
      stage.dust(at, 4, 0.4);
    }
  }
  private celebrate(id: LandmarkId): void {
    const { stage } = this;
    const { x, z } = LANDMARK_SPOTS[id];
    const { height, half } = LOOKS[id];
    this.revive(id, 0);
    if (distance(stage.game.home.hero.position, { x, z }) < NEARBY) stage.shake(0.25);
    for (let i = 0; i < 4; i++)
      stage.after(i * 0.28, () => {
        const at = { x: x + random(-half, half), y: height * random(0.4, 0.9), z: z + random(-half, half) };
        stage.sparks.burst(at, [palette.gold, palette.goldLight, palette.goldDeep], 22, { speed: 6, up: 5 });
      });
  }
  /** What moves and shines once a landmark works again. `speed` is how fast it runs already, 0 to 1. */
  private revive(id: LandmarkId, speed: number): void {
    const { stage } = this;
    const { x, z, turn } = LANDMARK_SPOTS[id];
    if (id === 'lighthouse') {
      stage.halo({ x, y: LIGHT_HEIGHT, z }, palette.lamp, 9, false);
      this.beam = beam();
      this.beam.position.set(x, LIGHT_HEIGHT, z);
      stage.stand(this.beam);
    }
    if (id === 'mine') {
      const [, y, off] = MINE_LAMP;
      const at = { x: x + Math.sin(turn) * off, y, z: z + Math.cos(turn) * off };
      stage.halo(at, palette.lamp, 5, false);
    }
    if (id !== 'mill') return;
    const parts = millSails(stage.models);
    const [solid, glass] = [parts, seeThrough(parts)].map((p) => {
      const hub = build(p);
      hub.position.set(...MILL_HUB);
      const mill = new Group().add(hub);
      mill.position.set(x, 0, z);
      mill.rotation.y = turn;
      stage.stand(mill);
      return mill;
    });
    this.sails = { solid: solid!, glass: glass!, speed: speed * SAIL_SPEED, turned: 0.35 };
  }
  /** The camera looks from the south-east, so what stands there hides the hero. */
  private uncover(copy: Copy, hero: Vec2): void {
    const { thing, look, flock, glass } = copy;
    const [dx, dz] = [thing.x - hero.x, thing.z - hero.z];
    const inFront = (dx + dz) * Math.SQRT1_2;
    const half = look.half * thing.size;
    const hides =
      !this.stage.eyes &&
      inFront > 0 &&
      inFront < half + look.height * thing.size * 0.95 &&
      Math.abs(dx - dz) * Math.SQRT1_2 < half + 0.5;
    if (hides === (copy.glassSlot !== null)) return;
    if (hides) {
      copy.glassSlot = glass.add(thing.x, 0, thing.z, thing.turn, thing.size);
      flock.hide(copy.slot);
    } else {
      glass.remove(copy.glassSlot!);
      copy.glassSlot = null;
      flock.set(copy.slot, thing.x, 0, thing.z, thing.turn, thing.size);
    }
  }
}
const isHill = (id: Scenery['id']): id is HillId => id.startsWith('hill');

/** Two beams of light that point away from each other. They only show in the dark. */
function beam(): Mesh<BufferGeometry, MeshBasicMaterial> {
  const LONG = 26;
  const cone = (side: number) =>
    new ConeGeometry(2.6, LONG, 10, 1, true).rotateZ((side * Math.PI) / 2).translate((side * LONG) / 2, 0, 0);
  const material = new MeshBasicMaterial({
    color: palette.lighthouse.glass,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    fog: false,
  });
  return new Mesh(mergeGeometries([cone(1), cone(-1)]), material);
}
