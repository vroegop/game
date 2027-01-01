import { Euler, Matrix4 } from 'three';
import { DUNGEON_IDS, dungeonAt, DUNGEONS, ENTRANCE, type DungeonId } from '../../core/data';
import { rubbleAt } from '../../core/home/dungeons';
import { distance, type Vec2 } from '../../core/math';
import {
  BOWL_FIRE,
  BOWLS,
  entrance,
  fireBowl,
  MOUTH,
  rubbleStone,
  rubbleStones,
  type RubbleStone,
} from '../craft/entrance';
import { GreatFlame, Smoke } from '../craft/nature';
import type { Assortment } from '../engine/assortment';
import type { Flock } from '../engine/flock';
import { ease, now, random } from '../engine/frame';
import { type Part } from '../engine/geometry';
import { seeThrough } from '../engine/models';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** Paces between the hero and an entrance that moves and glows. The mist above it reaches the screen first. */
const DRAWN = 45;
const DRAWN_ABOVE = 90;
/** Paces from which a heavy stone is felt. */
const NEARBY = 20;
const FLAME = 0.62;
/** Half as wide and as high as it looks, to know when it hides the hero. */
const LOOK = { half: 2.2, height: 5 } as const;

type Look = `${'crypt' | 'stone' | 'bowl'}-${DungeonId}`;
const how = new Matrix4();
const turned = new Matrix4();
const euler = new Euler();

interface Entrance extends Vec2 {
  readonly id: DungeonId;
  readonly crypt: number;
  /** The stones that lie in the door, those on top last. */
  readonly stones: { readonly stone: RubbleStone; readonly slot: number }[];
  /** How many of them are still there. */
  left: number;
  flames: readonly GreatFlame[];
  /** Mist that rises from the cracks as long as its captain is down there. */
  mist: Smoke | null;
  dark: () => void;
  glass: { flock: Flock; slot: number | null } | null;
}

/** Every way down: a crypt in the colors of its halls, the rubble in its door, and what glows behind it. */
export class EntrancesView implements View {
  private readonly stage: Stage;
  private readonly things: Assortment<Look>;
  private readonly parts: ReadonlyMap<Look, readonly Part[]>;
  private readonly entrances: readonly Entrance[];

  constructor(stage: Stage) {
    this.stage = stage;
    const { models } = stage;
    this.parts = new Map<Look, readonly Part[]>(
      DUNGEON_IDS.flatMap((id): [Look, readonly Part[]][] => [
        [`crypt-${id}`, entrance(models, id)],
        [`stone-${id}`, rubbleStone(id)],
        [`bowl-${id}`, fireBowl(id)],
      ]),
    );
    this.things = stage.assortment(this.parts);
    this.entrances = DUNGEON_IDS.map((id) => this.make(id));

    const { chips } = stage;
    stage.on('rubbleBlow', ({ id, at }) => {
      chips.burst({ ...at, y: 0.8 }, palette.halls[DUNGEONS[id].hall].stone, 9, {
        speed: 3.6,
        up: 3.4,
        size: 0.16,
      });
      stage.shake(0.05);
    });
    stage.on('dungeonCleared', ({ id }) => this.opens(this.entrances.find((one) => one.id === id)!));
  }

  // ---------- What stands there ----------

  private make(id: DungeonId): Entrance {
    const { stage } = this;
    const { dungeons } = stage.game.home;
    const { x, z } = dungeonAt(id);
    const crypt = this.things.of(`crypt-${id}`).add(x, 0, z, ENTRANCE.turn);
    const stones = rubbleStones(id).map((stone) => ({
      stone,
      slot: this.things.of(`stone-${id}`).add(x, 0, z),
    }));
    const one: Entrance = {
      ...{ id, x, z, crypt, stones, left: stones.length, flames: [], mist: null, glass: null },
      dark: () => undefined,
    };
    for (const { slot, stone } of stones) this.lay(one, slot, stone);
    one.left = this.leftOf(one);
    for (const { slot } of stones.slice(one.left)) this.things.of(`stone-${id}`).hide(slot);
    if (dungeons.open.has(id)) this.light(one, 1);
    else this.glow(one);
    return one;
  }
  /** A place in front of the entrance, in the world. */
  private at({ x, z }: Vec2, across: number, ahead: number): Vec2 {
    const [sin, cos] = [Math.sin(ENTRANCE.turn), Math.cos(ENTRANCE.turn)];
    return { x: x + cos * across + sin * ahead, z: z - sin * across + cos * ahead };
  }
  private lay(one: Entrance, slot: number, { at, size, turn, tilt }: RubbleStone, k = 0): void {
    const [x, y, z] = at;
    // A loose stone rolls down and out of the way, and is gone.
    const small = size * (1 - k ** 3);
    how
      .makeRotationY(ENTRANCE.turn)
      .multiply(turned.makeTranslation(x * (1 + k * 0.9), Math.max(0.15, y * (1 - k * k)), z + k * 1.5))
      .multiply(turned.makeRotationFromEuler(euler.set(tilt + k * 3.4, turn, 0)))
      .multiply(turned.makeScale(small, small, small));
    this.things.of(`stone-${one.id}`).pose(slot, one.x, 0, one.z, how);
  }
  private leftOf({ id, stones }: Entrance): number {
    return Math.ceil(this.stage.game.home.dungeons.rubbleOf(id) * stones.length - 0.001);
  }

  // ---------- Light ----------

  /** Something burns behind the stones, and it shows more with every stone that is gone. */
  private glow(one: Entrance): void {
    const { stage } = this;
    one.dark();
    const { x, z } = this.at(one, 0, MOUTH.z + 0.5);
    const gone = 1 - one.left / one.stones.length;
    const [color] = palette.halls[DUNGEONS[one.id].hall].flame;
    one.dark = stage.halo({ x, y: MOUTH.y + 0.5, z }, color, 2.2 + gone * 1.6, true);
  }
  /** Fire in both bowls. The door between them stays dark, so that it looks like a way down. */
  private light(one: Entrance, size: number): void {
    const { stage } = this;
    const { id } = one;
    const [outer, inner] = palette.halls[DUNGEONS[id].hall].flame;
    one.dark();
    const darks: (() => void)[] = [];
    one.flames = BOWLS.map(({ x, z }, i) => {
      const at = this.at(one, x, z);
      this.things.of(`bowl-${id}`).add(at.x, 0, at.z);
      const flame = new GreatFlame(true, [outer, outer, inner, inner]);
      flame.object.position.set(at.x, BOWL_FIRE, at.z);
      flame.object.scale.setScalar(size * FLAME || 0.001);
      stage.stand(flame.object);
      const catchFire = () => darks.push(stage.halo({ ...at, y: 1.5 }, outer, 2.7, true));
      if (size) catchFire();
      else
        stage.after(0.7 + i * 0.45, () => {
          stage.sparks.burst({ ...at, y: 1.2 }, [outer, inner], 22, { speed: 2.4, up: 4.5, life: 0.9 });
          stage.tween(0.5, (k) => flame.object.scale.setScalar(Math.max(0.001, FLAME * ease.back(k))));
          catchFire();
        });
      return flame;
    });
    one.dark = () => darks.forEach((dark) => dark());
  }
  /** The last stone is gone: dust rolls out, and the fires light up one after the other. */
  private opens(one: Entrance): void {
    const { stage } = this;
    this.sync(one);
    this.light(one, 0);
    if (distance(one, stage.game.home.hero.position) > DRAWN) return;
    stage.shake(0.3);
    for (const across of [-1, 0, 1]) stage.dust({ ...this.at(one, across, 3), y: 0.4 }, 9, 0.5);
  }

  // ---------- Every frame ----------

  update(): void {
    const { stage } = this;
    const { hero, dungeons } = stage.game.home;
    const { hunts } = stage.game.player;
    const reach = stage.overview ? DRAWN_ABOVE : DRAWN;
    for (const one of this.entrances) {
      const away = distance(one, hero.position);
      const isNear = away < reach;
      this.sync(one);
      this.uncover(one, hero.position);
      const calls = isNear && !hunts.isWon(one.id) && dungeons.canClear(one.id);
      if (calls !== !!one.mist) this.rise(one, calls);
      for (const flame of one.flames) flame.object.visible = isNear;
      if (!isNear) continue;
      for (const flame of one.flames) flame.update();
      one.mist?.update();
      if (!now(3.5)) continue;
      const at = { ...this.at(one, random(-0.9, 0.9), 2.2), y: random(0.3, 1.6) };
      stage.sparks.add(at, palette.halls[DUNGEONS[one.id].hall].flame, {
        ...{ velocity: [random(-0.2, 0.2), random(0.5, 1.2), random(-0.2, 0.2)], size: 0.15 },
        ...{ life: 1.9, wander: 0.5 },
      });
    }
  }
  /** Takes away the stones that are cleared by now. */
  private sync(one: Entrance): void {
    const left = this.leftOf(one);
    if (left === one.left) return;
    const { stage } = this;
    const gone = one.stones.slice(left, one.left);
    one.left = left;
    const isSeen = distance(one, stage.game.home.hero.position) < NEARBY;
    const stones = this.things.of(`stone-${one.id}`);
    gone.forEach(({ slot, stone }) => {
      if (!isSeen) return stones.hide(slot);
      stage.tween(
        0.55,
        (k) => this.lay(one, slot, stone, k),
        () => stones.hide(slot),
      );
    });
    if (isSeen) stage.dust({ ...rubbleAt(one.id), y: 0.7 }, 6, 0.3);
    if (left) this.glow(one);
  }
  private rise(one: Entrance, calls: boolean): void {
    if (!calls) {
      one.mist!.object.removeFromParent();
      one.mist!.dispose();
      one.mist = null;
      return;
    }
    one.mist = new Smoke(palette.halls[DUNGEONS[one.id].hall].flame[0], 0.1);
    const { x, z } = this.at(one, 0, 1.2);
    one.mist.object.position.set(x, 2.6, z);
    this.stage.stand(one.mist.object);
  }
  /** See-through while the hero is behind it. */
  private uncover(one: Entrance, hero: Vec2): void {
    const [dx, dz] = [one.x - hero.x, one.z - hero.z];
    const inFront = (dx + dz) * Math.SQRT1_2;
    const { half, height } = LOOK;
    const hides =
      !this.stage.eyes &&
      inFront > 0 &&
      inFront < half + height * 0.95 &&
      Math.abs(dx - dz) * Math.SQRT1_2 < half + 0.5;
    if (hides === (one.glass !== null && one.glass.slot !== null)) return;
    const crypt = this.things.of(`crypt-${one.id}`);
    if (hides) {
      one.glass ??= {
        flock: this.stage.flock(seeThrough(this.parts.get(`crypt-${one.id}`)!), { room: 1, cast: 'always' }),
        slot: null,
      };
      one.glass.slot = one.glass.flock.add(one.x, 0, one.z, ENTRANCE.turn);
      crypt.hide(one.crypt);
    } else {
      one.glass!.flock.remove(one.glass!.slot!);
      one.glass!.slot = null;
      crypt.set(one.crypt, one.x, 0, one.z, ENTRANCE.turn);
    }
  }

  dispose(): void {
    for (const { mist, flames } of this.entrances) {
      mist?.dispose();
      for (const flame of flames) flame.dispose();
    }
  }
}
