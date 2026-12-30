import { Group } from 'three';
import type { LandmarkId } from '../../core/data';
import { LANDMARK_SPOTS, regionAt, type Scenery } from '../../core/home/layout';
import type { Vec2 } from '../../core/math';
import { lighthouse } from '../craft/lighthouse';
import type { Flock } from '../engine/flock';
import { bake, type Part } from '../engine/geometry';
import { type Models, regrass, seeThrough } from '../engine/models';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

interface Look {
  parts: (models: Models) => readonly Part[];
  /** Half as wide and as high as it looks, to know when it hides the hero. */
  half: number;
  height: number;
}
const model =
  (id: Parameters<Models['make']>[0], size: number, lay?: (g: Group) => void) => (models: Models) => {
    const group = models.make(id, size);
    lay?.(group);
    return bake(new Group().add(group));
  };
export const LOOKS: Record<Scenery['id'], Look> = {
  hillSmall: { parts: model('hillSmall', 1), half: 2.3, height: 4 },
  hillSquare: { parts: model('hillSquare', 1), half: 5, height: 4 },
  hillLong: { parts: model('hillLong', 1), half: 5.4, height: 4 },
  lighthouse: { parts: () => lighthouse(), half: 2.2, height: 12 },
  mill: { parts: model('mill', 6.4), half: 3.4, height: 10 },
  oak: { parts: model('treeRound', 3.1), half: 5.4, height: 14 },
  mine: { parts: model('mine', 6), half: 5.6, height: 6.6 },
  wreck: {
    parts: model('ship', 4.6, (ship) => {
      ship.rotation.set(0.16, 0, 0.34);
      ship.position.y = -0.5;
    }),
    half: 3,
    height: 6,
  },
};

interface Copy {
  thing: Scenery;
  look: Look;
  flock: Flock;
  slot: number;
  /** The same thing, see-through, while it stands between the camera and the hero. */
  glass: Flock;
  glassSlot: number | null;
}

/** Hills and landmarks. */
export class SceneryView implements View {
  private readonly stage: Stage;
  private readonly copies: Copy[];

  constructor(stage: Stage) {
    this.stage = stage;
    const kinds = new Map<string, { flock: Flock; glass: Flock }>();
    this.copies = stage.game.home.plants.scenery.map((thing) => {
      const look = LOOKS[thing.id];
      // The top of a hill has the color of the land around it.
      const region = regionAt(thing.x, thing.z);
      const [grass] = palette.regions[region].grass;
      const isHill = thing.id.startsWith('hill');
      const key = isHill ? thing.id + region : thing.id;
      const dress = (parts: readonly Part[]) => (isHill ? regrass(parts, grass) : parts);
      let kind = kinds.get(key);
      if (!kind) {
        const parts = look.parts(stage.models);
        kind = {
          flock: stage.flock(dress(parts), { room: 4 }),
          glass: stage.flock(dress(seeThrough(parts)), { room: 2, cast: 'always' }),
        };
        kinds.set(key, kind);
      }
      const slot = kind.flock.add(thing.x, 0, thing.z, thing.turn, thing.size);
      return { thing, look, ...kind, slot, glassSlot: null };
    });
    const light: LandmarkId = 'lighthouse';
    const { x, z } = LANDMARK_SPOTS[light];
    stage.halo({ x, y: 10.4, z }, palette.lamp, 8, false);
  }

  update(): void {
    const { position } = this.stage.game.home.hero;
    for (const copy of this.copies) this.uncover(copy, position);
  }
  /** The camera looks from the south-east, so what stands there hides the hero. */
  private uncover(copy: Copy, hero: Vec2): void {
    const { thing, look, flock, glass } = copy;
    const [dx, dz] = [thing.x - hero.x, thing.z - hero.z];
    const inFront = (dx + dz) * Math.SQRT1_2;
    const half = look.half * thing.size;
    const hides =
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
