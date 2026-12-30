import type { Bed } from '../../core/home/fields';
import { grownPart, isRipe } from '../../core/rules/fields';
import type { FarmLook } from '../craft/farm';
import { now, random } from '../engine/frame';
import type { Copies } from '../engine/flock';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import type { PiecesView } from './piecesView';

/** Parts of the time to ripe at which a plant changes its shape. */
const SPROUTS = 0.12;
const YOUNG = 0.45;
/** A plant grows in this many small steps, so a field is not drawn again in every frame. */
const STEPS = 60;
const PERFECT_SIZE = 1.22;

interface Copy {
  earth: { look: FarmLook; slot: number } | null;
  plants: { look: FarmLook; slot: number } | null;
  key: string;
  step: number;
  version: number;
  /** 1 when nothing moves. It bounces with every bit of work. */
  bounce: number;
}

/** Earth and crops in the field beds. The beds themselves are pieces like any other. */
export class FieldsView implements View {
  private readonly stage: Stage;
  private readonly pieces: PiecesView;
  private readonly flocks = new Map<FarmLook, Copies>();
  private readonly copies = new Map<Bed, Copy>();
  private listed = -1;

  constructor(stage: Stage, pieces: PiecesView) {
    this.stage = stage;
    this.pieces = pieces;
    const { soil, crops, water } = palette;
    stage.on('tilled', ({ bed }) => {
      stage.chips.burst(over(bed, 0.4), [...soil.tilled, soil.dry], 9, { speed: 2.4, up: 3 });
      this.bounce(bed);
    });
    stage.on('sown', ({ bed }) => {
      for (let i = 0; i < 6; i++)
        stage.chips.burst(over(bed, 0.8), [crops.seed], 1, { speed: 0.9, up: 1.2, size: 0.09 });
      this.bounce(bed);
    });
    stage.on('watered', ({ bed }) => {
      for (let i = 0; i < 12; i++)
        stage.sparks.burst(over(bed, 1.1), water, 1, { speed: 0.6, up: 0.4, size: 0.13, life: 0.5 });
      this.bounce(bed);
    });
    stage.on('harvested', ({ bed, perfect }) => {
      stage.chips.burst(over(bed, 0.5), [crops.leaf, crops.young, soil.tilled[0]], 10, { speed: 3, up: 4 });
      const gold = [palette.gold, palette.goldLight, palette.goldDeep];
      if (perfect) stage.sparks.burst({ x: bed.x, y: 0.8, z: bed.z }, gold, 26, { speed: 5, up: 6 });
    });
    stage.on('cropRipe', ({ bed }) => {
      stage.sparks.burst({ x: bed.x, y: 0.7, z: bed.z }, [palette.gold, palette.goldLight], 8, { up: 3 });
      this.bounce(bed);
    });
    stage.on('ground', ({ at }) =>
      stage.chips.burst({ x: at.x, y: 1.2, z: at.z }, [palette.flour.sack, palette.white], 8, {
        speed: 1.4,
        up: 1.6,
        size: 0.16,
        gravity: 1,
      }),
    );
  }

  update(): void {
    const { fields, pieces, builder } = this.stage.game.home;
    const { beds, version } = fields;
    if (this.listed !== pieces.version) {
      this.listed = pieces.version;
      const standing = new Set(beds);
      for (const [bed, copy] of this.copies) {
        if (standing.has(bed)) continue;
        this.clear(copy);
        this.copies.delete(bed);
      }
    }
    for (const bed of beds) {
      let copy = this.copies.get(bed);
      if (!copy) {
        copy = { earth: null, plants: null, key: '', step: -1, version: -1, bounce: 1 };
        this.copies.set(bed, copy);
      }
      if (builder.moving === bed || !this.pieces.heightOf(bed)) {
        if (copy.key) this.clear(copy);
        continue;
      }
      const step = Math.floor(grownPart(bed.soil) * STEPS);
      if (copy.version !== version || copy.step !== step || copy.key !== bed.key) {
        copy.version = version;
        copy.step = step;
        copy.key = bed.key;
        this.place(bed, copy);
      }
      if (isRipe(bed.soil) && now(bed.soil.perfect ? 5 : 0.5)) this.shine(bed);
    }
  }

  private flock(look: FarmLook): Copies {
    let flock = this.flocks.get(look);
    if (!flock) {
      flock = this.pieces.things.of(look);
      this.flocks.set(look, flock);
    }
    return flock;
  }
  private clear(copy: Copy): void {
    for (const part of [copy.earth, copy.plants]) if (part) this.flock(part.look).remove(part.slot);
    copy.earth = copy.plants = null;
    copy.key = '';
  }
  private place(bed: Bed, copy: Copy): void {
    const { tilled, wet, perfect } = bed.soil;
    copy.earth = this.show(bed, copy.earth, tilled ? (wet ? 'wet' : 'tilled') : 'weeds', 1, 1);
    const [look, size] = plantsOf(bed);
    const large = perfect ? PERFECT_SIZE : 1;
    copy.plants = this.show(bed, copy.plants, look, large, size * large * copy.bounce);
  }
  private show(bed: Bed, was: Copy['earth'], look: FarmLook | null, size: number, height: number) {
    let slot = was?.slot;
    if (was && was.look !== look) {
      this.flock(was.look).remove(was.slot);
      slot = undefined;
    }
    if (!look) return null;
    const flock = this.flock(look);
    slot ??= flock.add(bed.x, 0, bed.z);
    flock.set(slot, bed.x, 0, bed.z, 0, size, height);
    return { look, slot };
  }
  private bounce(bed: Bed): void {
    this.stage.tween(0.4, (k) => {
      const copy = this.copies.get(bed);
      if (!copy?.key) return;
      copy.bounce = 1 + Math.sin(k * Math.PI * 2) * (1 - k) * 0.3;
      this.place(bed, copy);
    });
  }
  private shine({ x, z }: Bed): void {
    const at = { x: x + random(-0.7, 0.7), y: random(0.5, 1), z: z + random(-0.7, 0.7) };
    this.stage.sparks.add(at, palette.goldLight, {
      velocity: [0, random(0.4, 0.9), 0],
      size: 0.13,
      life: 0.9,
    });
  }
}

const over = ({ x, z }: Bed, y: number) => ({ x: x + random(-0.6, 0.6), y, z: z + random(-0.6, 0.6) });

/** What stands in a bed, and how high. Everything goes on growing until it is ripe. */
function plantsOf({ soil }: Bed): readonly [FarmLook | null, number] {
  const { crop } = soil;
  if (!crop) return [null, 1];
  if (isRipe(soil)) return [`${crop}Ripe`, 1];
  const part = grownPart(soil);
  if (part < SPROUTS) return ['seeds', 1];
  if (part < YOUNG) return ['sprouts', 0.95 + ((part - SPROUTS) / (YOUNG - SPROUTS)) * 0.35];
  return [`${crop}Young`, 0.75 + ((part - YOUNG) / (1 - YOUNG)) * 0.5];
}
