import { type BoneId, BONE_IDS } from '../../core/data';
import type { Bone } from '../../core/home/bones';
import { MAMMOTH } from '../../core/home/villageLayout';
import { distance } from '../../core/math';
import { boneStand, BURIED, diggings, lyingBones, mammothPart } from '../craft/oldBones';
import type { Assortment } from '../engine/assortment';
import { ease, now, random, smooth } from '../engine/frame';
import type { Part } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { SIGNS_FROM } from './overviewView';

/** They lie so that the camera sees their long side. */
const TURN = Math.PI / 4;
const NEAR = 22;
const FAR_CELLS = 12;

type Look = `lying-${BoneId}` | BoneId | 'stand' | 'diggings';
interface Shown {
  readonly bone: Bone;
  readonly slot: number;
  readonly earth: number;
  /** How far it is out of the ground, as it is drawn. */
  part: number;
}

/** Old bones that stick out of the ground all over the isles, and the mammoth that they become in the village. */
export class BonesView implements View {
  private readonly stage: Stage;
  private readonly things: Assortment<Look>;
  private readonly shown = new Map<BoneId, Shown>();
  private stand: number | null = null;

  constructor(stage: Stage) {
    this.stage = stage;
    const looks = new Map<Look, readonly Part[]>([
      ['stand', boneStand()],
      ['diggings', diggings()],
    ]);
    for (const id of BONE_IDS) {
      looks.set(`lying-${id}`, lyingBones(id));
      looks.set(id, mammothPart(id));
    }
    this.things = stage.assortment(looks, { farCells: FAR_CELLS });
    const { bones } = stage.game.home;
    for (const bone of bones.list) {
      if (bone.isOut) {
        this.put(bone.id);
        continue;
      }
      const { id, x, z, part } = bone;
      const shown: Shown = {
        bone,
        slot: this.things.of(`lying-${id}`).add(x, depth(part), z, TURN),
        earth: this.things.of('diggings').add(x, 0, z, TURN),
        part,
      };
      this.shown.set(id, shown);
    }
    stage.on('boneDug', ({ at }) => {
      stage.chips.burst({ ...at, y: 0.3 }, palette.hole, 14, { speed: 3.4, up: 6, size: 0.17 });
      stage.dust({ ...at, y: 0.2 }, 5, 0.24);
      stage.shake(0.04);
    });
    stage.on('boneFound', ({ bone }) => this.comesOut(bone));
  }

  update(): void {
    const { stage } = this;
    const { hero } = stage.game.home;
    this.things.lookFrom(stage.overview > SIGNS_FROM);
    for (const one of this.shown.values()) {
      const { bone } = one;
      if (distance(bone, hero.position) > NEAR) continue;
      if (Math.abs(bone.part - one.part) > 0.002) {
        // It jumps up a little further than where it ends.
        one.part += (bone.part - one.part) * smooth(7);
        this.things.of(`lying-${bone.id}`).set(one.slot, bone.x, depth(one.part), bone.z, TURN);
      }
      if (now(1.3))
        stage.sparks.add(
          { x: bone.x + random(-1.2, 1.2), y: random(0.3, 1), z: bone.z + random(-1.2, 1.2) },
          palette.goldLight,
          { velocity: [0, 0.6, 0], size: 0.2, life: 1.2 },
        );
    }
  }

  /** Out of the ground, into the light, and off to the village. */
  private comesOut(id: BoneId): void {
    const { stage, things } = this;
    const one = this.shown.get(id);
    if (!one) return;
    this.shown.delete(id);
    const { x, z } = one.bone;
    const copies = things.of(`lying-${id}`);
    stage.shake(0.26);
    stage.dust({ x, y: 0.3, z }, 18, 0.4);
    stage.chips.burst({ x, y: 0.5, z }, palette.hole, 26, { speed: 5, up: 7, size: 0.2, spread: 0.8 });
    stage.sparks.burst({ x, y: 1.4, z }, [palette.gold, palette.goldLight], 34, { speed: 6, up: 5 });
    const from = depth(one.part);
    stage.tween(
      2.2,
      (k) => {
        const up = ease.back(Math.min(1, k * 3.4));
        const go = Math.max(0, (k - 0.8) / 0.2) ** 2;
        const y = from + (0.55 - from) * up + Math.sin(k * 9) * 0.05 + go * 1.6;
        copies.set(one.slot, x, y, z, TURN + ease.inOut(k) * 0.5, Math.max(0.01, 1 - go));
      },
      () => {
        copies.remove(one.slot);
        stage.sparks.burst({ x, y: 2.4, z }, [palette.goldLight, palette.white], 20, { speed: 4, up: 4 });
        this.put(id);
      },
    );
    stage.after(5, () =>
      stage.tween(
        0.8,
        (k) => things.of('diggings').set(one.earth, x, -0.5 * k, z, TURN),
        () => things.of('diggings').remove(one.earth),
      ),
    );
  }
  /** In its place on the stand in Lantern Cove. */
  private put(id: BoneId): void {
    const { x, z, turn, top, size } = MAMMOTH;
    this.things.of(id).add(x, top, z, turn, size);
    this.stand ??= this.things.of('stand').add(x, top, z, turn, size);
  }
}
const depth = (part: number) => -BURIED * (1 - part);
