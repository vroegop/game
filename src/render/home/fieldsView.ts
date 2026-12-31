import { BufferGeometry, Mesh } from 'three';
import type { Bed } from '../../core/home/fields';
import type { HomeSim } from '../../core/home/home';
import { grownPart, isRipe } from '../../core/rules/fields';
import { SINKS, type FarmLook } from '../craft/farm';
import { fieldShape, type Patch } from '../craft/field';
import { now, random } from '../engine/frame';
import type { Copies } from '../engine/flock';
import type { Stage, View } from '../engine/stage';
import { paint } from '../engine/paint';
import { palette } from '../palette';
import type { PiecesView } from './piecesView';

/** Parts of the time to ripe at which a plant changes its shape. */
const SPROUTS = 0.12;
const YOUNG = 0.45;
/** A plant grows in this many small steps, so a field is not drawn again in every frame. */
const STEPS = 60;
const PERFECT_SIZE = 1.22;

interface Copy {
  weeds: { look: FarmLook; slot: number } | null;
  plants: { look: FarmLook; slot: number } | null;
  key: string;
  step: number;
  version: number;
  /** 1 when nothing moves. It bounces with every bit of work. */
  bounce: number;
}

/** The fields: patches side by side are one shape of earth, and what grows stands on it. */
export class FieldsView implements View {
  private readonly stage: Stage;
  private readonly pieces: PiecesView;
  private readonly flocks = new Map<FarmLook, Copies>();
  private readonly copies = new Map<Bed, Copy>();
  private listed = -1;
  private readonly earth = new Mesh(new BufferGeometry(), paint);
  /** What the shape of the earth was made for. */
  private laid = '';

  constructor(stage: Stage, pieces: PiecesView) {
    this.stage = stage;
    this.pieces = pieces;
    this.earth.receiveShadow = true;
    stage.root.add(this.earth);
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
        copy = { weeds: null, plants: null, key: '', step: -1, version: -1, bounce: 1 };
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
    this.lay();
  }
  dispose(): void {
    this.earth.geometry.dispose();
  }

  /** Makes the earth again when it changed. The fields that stand open up to a patch in build mode. */
  private lay(): void {
    const { fields, builder } = this.stage.game.home;
    const patches: Patch[] = [];
    for (const bed of fields.beds) {
      const rise = builder.moving === bed ? 0 : this.pieces.heightOf(bed);
      if (rise) patches.push(patchOf(bed, rise));
    }
    const planned = plannedPatch(this.stage.game.home)?.patch ?? null;
    const key = [...patches, planned].map((p) => p && `${p.x},${p.z}${p.earth}${p.rise.toFixed(2)}`).join();
    const { relief } = this.stage;
    const laid = `${key} ${relief?.version}`;
    if (laid === this.laid) return;
    this.laid = laid;
    this.earth.geometry.dispose();
    this.earth.geometry = fieldShape(patches, { beside: planned });
    // One shape can lie in several camps, and each has a height of its own.
    const corners = this.earth.geometry.getAttribute('position');
    for (let i = 0; i < corners.count; i++)
      corners.setY(i, corners.getY(i) + this.stage.heightAt(corners.getX(i), corners.getZ(i)));
    this.earth.visible = patches.length > 0;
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
    for (const part of [copy.weeds, copy.plants]) if (part) this.flock(part.look).remove(part.slot);
    copy.weeds = copy.plants = null;
    copy.key = '';
  }
  private place(bed: Bed, copy: Copy): void {
    const { tilled, perfect } = bed.soil;
    copy.weeds = this.show(bed, copy.weeds, tilled ? null : 'weeds', 1, 1);
    // Weeds never stand in rows.
    if (copy.weeds) this.flock('weeds').set(copy.weeds.slot, bed.x, 0, bed.z, bed.x * 1.7 + bed.z * 2.9);
    const [look, size] = plantsOf(bed);
    const large = perfect ? PERFECT_SIZE : 1;
    copy.plants = this.show(bed, copy.plants, look, large, size * large * copy.bounce);
  }
  private show(bed: Bed, was: Copy['weeds'], look: FarmLook | null, size: number, height: number) {
    let slot = was?.slot;
    if (was && was.look !== look) {
      this.flock(was.look).remove(was.slot);
      slot = undefined;
    }
    if (!look) return null;
    const flock = this.flock(look);
    slot ??= flock.add(bed.x, 0, bed.z);
    flock.set(slot, bed.x, look === 'weeds' ? 0 : -SINKS, bed.z, 0, size, height);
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

const patchOf = ({ x, z, soil }: Bed, rise = 1): Patch => ({
  x,
  z,
  earth: soil.tilled ? (soil.wet ? 'wet' : 'tilled') : 'dry',
  rise,
});
/** The patch in build mode, when it fits where it is, and what it would lie beside. */
export function plannedPatch({ builder, fields }: HomeSim): { patch: Patch; others: Patch[] } | null {
  const { active, id, problem, moving, spot } = builder;
  if (!active || id !== 'field' || problem) return null;
  const old = moving && fields.beds.find((bed) => bed === moving);
  return {
    patch: old ? { ...patchOf(old), x: spot.x, z: spot.z } : { x: spot.x, z: spot.z, earth: 'dry', rise: 1 },
    others: fields.beds.filter((bed) => bed !== moving).map((bed) => patchOf(bed)),
  };
}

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
