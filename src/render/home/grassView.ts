import { Color } from 'three';
import { distance, type Vec2 } from '../../core/math';
import { regionAt } from '../../core/home/layout';
import { Rng } from '../../core/rng';
import { GRASS_REACH, meadowGrass } from '../craft/meadowGrass';
import { smooth } from '../engine/frame';
import type { Flock } from '../engine/flock';
import type { Stage, View } from '../engine/stage';
import { GRASS_SHARE, openGround } from './decor';
import { meadow } from './meadow';

/** The meadow is made in squares of this many paces, and this many tufts where it grows best. */
const PATCH = 6;
const TUFTS = 84;
/** Patches that are made in one frame, the closest first. */
const AT_ONCE = 3;
const REACH = GRASS_REACH.none + PATCH * 0.75;
/** No grass hides a twig, and none grows in the middle of a thicket. */
const CLEAR = { twig: 0.75, bush: 1.1, tree: 0.55 };
const keyOf = (i: number, j: number) => (i + 2048) * 4096 + j + 2048;
const wanted = new Color();

/** Long grass all around a hunter. From above nobody would see it, so it is only there on a hunt. */
export class GrassView implements View {
  private readonly stage: Stage;
  private readonly flock: Flock;
  private readonly uniforms: ReturnType<typeof meadowGrass>['uniforms'];
  private readonly patches = new Map<number, number[]>();

  constructor(stage: Stage) {
    this.stage = stage;
    const { parts, uniforms } = meadowGrass();
    this.uniforms = uniforms;
    this.flock = stage.flock(parts, { room: 1024, cast: false });
  }

  update(): void {
    const { stage, uniforms, patches } = this;
    const { stalk, hero, wind } = stage.game.home;
    uniforms.grown.value = stage.eyes;
    if (!stalk.active && !stage.eyes) {
      if (patches.size) for (const key of [...patches.keys()]) this.mow(key);
      return;
    }
    const { x, z } = hero.position;
    const first = !patches.size;
    const { grass } = meadow(x, z);
    const k = first ? 1 : smooth(1.2);
    uniforms.light.value.lerp(wanted.set(grass[0]), k);
    uniforms.dark.value.lerp(wanted.set(grass[1]), k);
    uniforms.wind.value.set(Math.sin(wind.heading), Math.cos(wind.heading));
    this.grow({ x, z });
  }

  private grow(at: Vec2): void {
    const { patches } = this;
    const middle = (n: number) => (n + 0.5) * PATCH;
    const missing: (readonly [away: number, i: number, j: number])[] = [];
    const square = (v: number) => Math.floor(v / PATCH);
    for (let i = square(at.x - REACH); i <= square(at.x + REACH); i++)
      for (let j = square(at.z - REACH); j <= square(at.z + REACH); j++) {
        const away = distance(at, { x: middle(i), z: middle(j) });
        if (away < REACH && !patches.has(keyOf(i, j))) missing.push([away, i, j]);
      }
    missing.sort(([a], [b]) => a - b);
    for (const [, i, j] of missing.slice(0, AT_ONCE)) patches.set(keyOf(i, j), this.sow(i, j));
    for (const key of [...patches.keys()]) {
      const [i, j] = [Math.floor(key / 4096) - 2048, (key % 4096) - 2048];
      if (distance(at, { x: middle(i), z: middle(j) }) > REACH + PATCH) this.mow(key);
    }
  }
  /** The same place always grows the same. */
  private sow(i: number, j: number): number[] {
    const { stage, flock } = this;
    const { plants, stalk } = stage.game.home;
    const { isOpen } = openGround(stage);
    const rng = new Rng(keyOf(i, j));
    const middle = { x: (i + 0.5) * PATCH, z: (j + 0.5) * PATCH };
    const twigs = stalk.cover.twigs(middle, PATCH);
    const bushes = stalk.cover.bushes(middle, PATCH);
    const slots: number[] = [];
    for (let n = 0; n < TUFTS; n++) {
      const at = { x: (i + rng.next()) * PATCH, z: (j + rng.next()) * PATCH };
      const [turn, size, chance] = [rng.range(0, 6.28), rng.range(0.7, 1.25), rng.next()];
      if (chance > (GRASS_SHARE[regionAt(at.x, at.z)] ?? 0) || !isOpen(at.x, at.z)) continue;
      if (twigs.some((twig) => distance(twig, at) < CLEAR.twig)) continue;
      if (bushes.some((bush) => distance(bush, at) < CLEAR.bush)) continue;
      if (plants.near.around(at, CLEAR.tree).length) continue;
      slots.push(flock.add(at.x, 0, at.z, turn, size));
    }
    return slots;
  }
  private mow(key: number): void {
    for (const slot of this.patches.get(key) ?? []) this.flock.remove(slot);
    this.patches.delete(key);
  }
}
