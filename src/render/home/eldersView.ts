import { type Color } from 'three';
import { ELDER, type WoodId } from '../../core/data';
import type { Elder } from '../../core/home/elders';
import { distance, type Vec2 } from '../../core/math';
import { elderHeart, elderTree } from '../craft/elderTree';
import type { Assortment } from '../engine/assortment';
import { now, random } from '../engine/frame';
import type { Part } from '../engine/geometry';
import { seeThrough } from '../engine/models';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { SIGNS_FROM } from './overviewView';

/** The cut looks at the camera. */
const TURN = Math.PI / 4;
/** How high the heart is. */
const HEART = 1.75;
/** Paces from which leaves fall and the heart sparkles. */
const NEAR = 22;
/** Whoever stands so far behind it, and so far to the side, is hidden by it. */
const HIDES = { behind: 11, side: 4.2 } as const;
const FAR_CELLS = 16;

type HeartId = `heart-${WoodId}-${number}`;
type GlassId = `glass-${WoodId}`;
type Look = WoodId | HeartId;
interface Shown {
  readonly elder: Elder;
  readonly slot: number;
  heart: { look: HeartId; slot: number };
  /** The same tree, see-through, while the hero is behind it. */
  glass: number | null;
  dark: (() => void) | null;
}

/** One very old tree for every wood. Its heart glows, and there is less of it after every piece that was cut. */
export class EldersView implements View {
  private readonly stage: Stage;
  private readonly things: Assortment<Look>;
  private readonly glass: Assortment<GlassId>;
  private readonly shown: readonly Shown[];

  constructor(stage: Stage) {
    this.stage = stage;
    const { list } = stage.game.home.elders;
    const looks = new Map<Look, readonly Part[]>();
    const clear = new Map<GlassId, readonly Part[]>();
    const see = new Map<object, Part[1]>();
    for (const { id } of list) {
      const body = elderTree(stage.models, id);
      looks.set(id, body);
      for (let cut = 0; cut <= ELDER.holds; cut++)
        looks.set(heartLook(id, cut), elderHeart(id, cut / ELDER.holds));
      clear.set(
        `glass-${id}`,
        body.map(([shape, material]) => {
          const glassy = see.get(material) ?? seeThrough([[shape, material]])[0]![1];
          see.set(material, glassy);
          return [shape, glassy] as const;
        }),
      );
    }
    this.things = stage.assortment(looks, { farCells: FAR_CELLS });
    this.glass = stage.assortment(clear, { cast: false });
    this.shown = list.map((elder) => {
      const look = heartLook(elder.id, ELDER.holds - elder.left);
      return {
        elder,
        slot: this.things.of(elder.id).add(elder.x, 0, elder.z, TURN),
        heart: { look, slot: this.things.of(look).add(elder.x, 0, elder.z, TURN) },
        glass: null,
        dark: null,
      };
    });
    stage.on('elderHit', ({ elder, at, part }) => {
      const leaves = palette.elders[elder].leaves;
      stage.shake(0.06 + part * 0.05);
      stage.chips.burst({ ...at, y: 1.2 }, palette.elders[elder].bark, 9, { speed: 4, up: 3 });
      stage.sparks.burst({ ...at, y: 1.3 }, palette.elders.heart.slice(1), 2 + Math.round(part * 6), {
        speed: 3,
        up: 4,
      });
      this.leavesFall(this.of(elder), leaves, 4);
    });
    stage.on('heartwoodCut', ({ elder, at }) => {
      const { leaves } = palette.elders[elder];
      stage.shake(0.2);
      stage.chips.burst({ ...at, y: 1.3 }, palette.elders.heart, 22, { speed: 5, up: 5, size: 0.17 });
      stage.sparks.burst({ ...at, y: 1.5 }, [palette.gold, palette.goldLight], 24, { speed: 5, up: 5 });
      this.leavesFall(this.of(elder), leaves, 16);
    });
    stage.on('elderFound', ({ elder }) => {
      const { x, z } = this.of(elder);
      for (const y of [1.6, 4, 6.5])
        stage.sparks.burst({ x: x + 1, y, z: z + 1 }, [palette.gold, palette.goldLight], 20, {
          speed: 6,
          up: 4,
          life: 1.6,
          gravity: 2,
        });
    });
  }

  update(): void {
    const { stage, things } = this;
    const { hero } = stage.game.home;
    things.lookFrom(stage.overview > SIGNS_FROM);
    for (const one of this.shown) {
      const { elder } = one;
      const look = heartLook(elder.id, ELDER.holds - elder.left);
      if (look !== one.heart.look) {
        things.of(one.heart.look).remove(one.heart.slot);
        one.heart = { look, slot: things.of(look).add(elder.x, 0, elder.z, TURN) };
      }
      if (elder.left > 0 !== (one.dark !== null)) {
        one.dark?.();
        one.dark = elder.left
          ? stage.halo({ x: elder.x + 0.95, y: HEART, z: elder.z + 0.95 }, palette.elders.heart[1]!, 4.2, true)
          : null;
      }
      this.uncover(one, hero.position);
      if (distance(elder, hero.position) > NEAR || stage.overview > SIGNS_FROM) continue;
      if (now(1.4)) this.leavesFall(elder, palette.elders[elder.id].leaves, 1);
      if (elder.left && now(2.5))
        stage.sparks.add(
          { x: elder.x + 1 + random(-0.5, 0.5), y: random(1, 2.4), z: elder.z + 1 + random(-0.5, 0.5) },
          palette.elders.heart[2]!,
          { velocity: [0.15, random(0.4, 0.9), 0.15], size: 0.13, life: 1.6 },
        );
    }
  }

  private of(id: WoodId): Elder {
    return this.shown.find(({ elder }) => elder.id === id)!.elder;
  }
  private leavesFall({ x, z }: Vec2, colors: readonly (string | Color)[], n: number): void {
    for (let i = 0; i < n; i++) {
      const [a, r] = [random(0, Math.PI * 2), random(1.2, 3.6)];
      this.stage.chips.burst(
        { x: x + Math.sin(a) * r, y: random(4, 6), z: z + Math.cos(a) * r },
        colors as string[],
        1,
        { speed: 0.8, up: 0.2, size: 0.17, gravity: 1.6, life: 2.6 },
      );
    }
  }
  /** The camera looks over the front of it at whoever is behind. */
  private uncover(one: Shown, hero: Vec2): void {
    const { elder } = one;
    const [dx, dz] = [elder.x - hero.x, elder.z - hero.z];
    const front = (dx + dz) * Math.SQRT1_2;
    const side = Math.abs(dx - dz) * Math.SQRT1_2;
    const { stage } = this;
    const hides =
      !stage.eyes && stage.overview < 0.3 && front > 0.9 && front < HIDES.behind && side < HIDES.side;
    if (hides === (one.glass !== null)) return;
    const solid = this.things.of(elder.id);
    const glass = this.glass.of(`glass-${elder.id}`);
    if (hides) {
      one.glass = glass.add(elder.x, 0, elder.z, TURN);
      solid.hide(one.slot);
    } else {
      glass.remove(one.glass!);
      one.glass = null;
      solid.set(one.slot, elder.x, 0, elder.z, TURN);
    }
  }
}
const heartLook = (id: WoodId, cut: number): HeartId => `heart-${id}-${Math.max(0, cut)}`;
