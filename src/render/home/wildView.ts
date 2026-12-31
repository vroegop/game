import type { WildPlant } from '../../core/home/wild';
import type { Copies } from '../engine/flock';
import { now, random } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import type { PiecesView } from './piecesView';

const SIZE = 0.9;
const TALL = 1.5;
/** What grows in a bed starts higher than the earth here. */
const SINKS = 0.16;
/** From this far a wild crop catches the eye. */
const SHINES = 26;

/** Wild crops. They look like the ones in the fields, and share their draw call. */
export class WildView implements View {
  private readonly stage: Stage;
  private readonly pieces: PiecesView;
  private readonly slots = new Map<WildPlant, readonly (readonly [Copies, number])[]>();
  private version = -1;

  constructor(stage: Stage, pieces: PiecesView) {
    this.stage = stage;
    this.pieces = pieces;
    const { crops, soil } = palette;
    stage.on('wildPicked', ({ at }) =>
      stage.chips.burst({ x: at.x, y: 0.4, z: at.z }, [crops.leaf, crops.young, soil.tilled[0]], 12, {
        speed: 3,
        up: 4,
      }),
    );
  }

  update(): void {
    const { wild, hero } = this.stage.game.home;
    if (this.version !== wild.version) {
      this.version = wild.version;
      this.sync(wild.plants);
    }
    if (!now(1.2)) return;
    for (const { x, z } of wild.plants) {
      if (Math.abs(x - hero.position.x) > SHINES || Math.abs(z - hero.position.z) > SHINES) continue;
      const at = { x: x + random(-0.5, 0.5), y: random(0.4, 0.9), z: z + random(-0.5, 0.5) };
      this.stage.sparks.add(at, palette.goldLight, { velocity: [0, 0.6, 0], size: 0.13, life: 0.9 });
    }
  }
  private sync(plants: readonly WildPlant[]): void {
    const standing = new Set(plants);
    for (const [plant, parts] of this.slots) {
      if (standing.has(plant)) continue;
      for (const [flock, slot] of parts) flock.remove(slot);
      this.slots.delete(plant);
    }
    for (const plant of plants) {
      if (this.slots.has(plant)) continue;
      const turn = (plant.x * 7 + plant.z * 3) % 6;
      const { things } = this.pieces;
      const [mound, crop] = [things.of('mound'), things.of(`${plant.crop}Ripe`)];
      const slot = crop.add(plant.x, 0, plant.z);
      crop.set(slot, plant.x, -SINKS, plant.z, turn, SIZE * 0.85, TALL);
      this.slots.set(plant, [
        [mound, mound.add(plant.x, 0, plant.z, turn, SIZE)],
        [crop, slot],
      ]);
    }
  }
}
