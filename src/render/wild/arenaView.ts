import { clamp } from '../../core/math';
import type { Vec2 } from '../../core/math';
import { ARENA, arenaLayout, type Scenery, type SceneryId } from '../../core/wild/arena';
import { Rng } from '../../core/rng';
import { arch, portal } from '../craft/gate';
import { toadstool } from '../craft/nature';
import { now, random } from '../engine/frame';
import type { Copies } from '../engine/flock';
import { bake, build, type Part } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

interface Standing extends Scenery {
  copies: Copies;
  slot: number;
  hidden: boolean;
}

/** Beyond this, trees stand in the dark and nobody misses their shadows. */
const SHADOWS_WITHIN = 24;
/** Trees hide more with their leaves than with their trunk. */
const LEAFY = new Set<SceneryId>(['treePine', 'treePineTall', 'treeBlockAutumn', 'treeRoundAutumn']);
const CROWN = 1.3;

/** The field: graves, lanterns, dark trees and the gate home. */
export class ArenaView implements View {
  private readonly stage: Stage;
  private readonly standing: Standing[] = [];
  private readonly gate = build(bake(arch(true).object));

  constructor(stage: Stage) {
    this.stage = stage;
    const { models, root } = stage;
    stage.sparks.covering = false;
    const layout = arenaLayout();
    const ids = [...new Set(layout.map(({ id }) => id))];
    // A few copies of nine kinds, so together they take far fewer draw calls than a flock for each.
    const kindsOf = (ids: readonly SceneryId[], cast: boolean) => {
      const things = stage.assortment(new Map(ids.map((id) => [id, models.parts(id)])), { cast });
      return new Map(ids.map((id) => [id, things.of(id)]));
    };
    const near = kindsOf(ids, true);
    const far = kindsOf(
      ids.filter((id) => id.startsWith('tree')),
      false,
    );
    for (const thing of layout) {
      const { id, x, z, turn, size } = thing;
      const isTree = id.startsWith('tree');
      const copies = (isTree && Math.hypot(x, z) > SHADOWS_WITHIN ? far : near).get(id)!;
      const slot = copies.add(x, 0, z, turn, size);
      this.standing.push({
        ...thing,
        r: LEAFY.has(id) ? CROWN * size : thing.r,
        copies,
        slot,
        hidden: false,
      });
      if (id !== 'lantern') continue;
      const lamp = { x: x + Math.sin(turn) * 0.75, y: 2.2, z: z + Math.cos(turn) * 0.75 };
      stage.halo(lamp, palette.lamp, 5.5, true);
    }

    const rng = new Rng(5);
    const scatter = (parts: readonly Part[], count: number, smallest: number, largest: number) => {
      const flock = stage.flock(parts, { room: count, cast: false });
      for (let i = 0; i < count; i++) {
        const angle = rng.range(0, Math.PI * 2);
        const d = 34 * Math.sqrt(rng.next());
        const [x, z] = [Math.cos(angle) * d, Math.sin(angle) * d];
        if (d > 2 && ARENA.inland(x, z) > 5)
          flock.add(x, 0, z, rng.range(0, Math.PI * 2), rng.range(smallest, largest));
      }
    };
    scatter(models.parts('grass'), 360, 0.45, 0.9);
    scatter(models.parts('grassTall'), 130, 0.35, 0.65);
    scatter(models.parts('pebble'), 60, 0.4, 1.1);
    scatter(toadstool(stage.models), 40, 0.8, 1.6);

    this.gate.add(portal(palette.portalWild, 1.2));
    root.add(this.gate);
    stage.halo({ x: 0, y: 2, z: 0 }, palette.portalWildGlow, 7, true);
  }

  update(): void {
    const { stage } = this;
    const { trip } = stage.game;
    if (now(6))
      stage.sparks.add(
        { x: random(-0.8, 0.8), y: random(0.5, 2.8), z: random(-0.2, 0.2) },
        palette.portalWildSpark,
        { velocity: [0, random(0.4, 1), random(-0.5, 0.5)], size: 0.2, life: 1.4 },
      );
    if (trip && now(7)) {
      const { x, z } = trip.hero.position;
      stage.sparks.add(
        { x: x + random(-11, 11), y: random(0.2, 3), z: z + random(-11, 11) },
        palette.wildFireflies,
        { velocity: [0, 0.3, 0], size: 0.2, life: random(3, 5), wander: 0.8 },
      );
    }
  }
  /** Whatever stands between the camera and the fight steps aside. */
  clearView(hero: Vec2, foes: readonly Vec2[]): void {
    const hides = (at: Vec2, r: number) =>
      this.between(hero, at, r) || foes.some((foe) => this.between(foe, at, r));
    for (const s of this.standing) {
      const hide = hides(s, s.r);
      if (hide === s.hidden) continue;
      s.hidden = hide;
      if (hide) s.copies.hide(s.slot);
      else s.copies.set(s.slot, s.x, 0, s.z, s.turn, s.size);
    }
    this.gate.visible = !hides(ORIGIN, 1.5);
  }
  private between(who: Vec2, at: Vec2, r: number): boolean {
    const { position: eye } = this.stage.camera;
    const dx = who.x - eye.x;
    const dz = who.z - eye.z;
    const along = clamp(((at.x - eye.x) * dx + (at.z - eye.z) * dz) / (dx * dx + dz * dz), 0, 1);
    return along < 0.93 && Math.hypot(eye.x + dx * along - at.x, eye.z + dz * along - at.z) < r + 0.8;
  }
}
const ORIGIN: Vec2 = { x: 0, z: 0 };
