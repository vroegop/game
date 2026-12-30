import { Group } from 'three';
import type { DutyId, LooseId, RockKind } from '../../core/data';
import { Rng } from '../../core/rng';
import { bake, build, type Part } from '../engine/geometry';
import { tint, type Models } from '../engine/models';
import { palette } from '../palette';
import { fish, grilledFish } from './food';
import { timber } from './timber';

/** A piece of goods as it lies on the ground. */
export function goods(models: Models, what: LooseId): Group {
  switch (what) {
    case 'flint':
      return tint(models.make('rockSharp', 0.42), palette.flintGoodTint);
    case 'wood':
      return models.make('woodLog', 0.62);
    case 'stone':
      return models.make('stoneChunks', 0.7);
    case 'ore':
      return models.make('copperNugget', 1.1);
    case 'iron':
      return tint(models.make('ironNugget', 1.1), palette.ironTint);
    case 'bar':
      return models.make('bar');
    case 'ironbar':
      return tint(models.make('bar'), palette.ironBarTint, true);
    case 'fish':
      return fish();
    case 'grilled':
      return grilledFish();
    case 'stew':
      return models.make('stew', 0.85);
    case 'feast':
      return models.make('feast', 0.8);
    case 'seed': {
      const seed = build(timber('seed'));
      seed.scale.setScalar(0.75);
      return seed;
    }
  }
}

/** What helpers carry: a branch from under the trees, or a small piece of something else. */
export function inHand(models: Models, duty: DutyId): Group {
  if (duty !== 'wood') {
    const piece = goods(models, duty);
    piece.scale.multiplyScalar(0.7);
    return new Group().add(piece);
  }
  const branch = models.make('branch', 0.3);
  branch.rotation.z = Math.PI / 2;
  branch.position.y = 0.12;
  return branch;
}

const NUGGETS: readonly (readonly [number, number, number])[] = [
  [0.95, 1.1, 0.6],
  [-0.6, 1.35, 0.9],
  [0.1, 1.75, -0.35],
  [-1.05, 0.8, -0.3],
  [0.5, 0.55, 1.15],
  [0.7, 1.2, -0.8],
];

interface RockLook {
  parts: readonly Part[];
  size: number;
}
const rocks = new Map<RockKind, RockLook>();
export function rock(models: Models, kind: RockKind): RockLook {
  const look = rocks.get(kind) ?? makeRock(models, kind);
  rocks.set(kind, look);
  return look;
}
/** Ore rocks are a KayKit rock with nuggets sticking out. */
function makeRock(models: Models, kind: RockKind): RockLook {
  if (kind === 'stone') return { parts: models.parts('rockStack'), size: 0.55 };
  const iron = kind === 'iron';
  const group = new Group();
  const body = models.make('rockRound');
  body.position.y = 0.75;
  group.add(iron ? tint(body, palette.ironRockTint) : body);
  const rng = new Rng(iron ? 4 : 9);
  for (const at of NUGGETS) {
    const nugget = models.make(iron ? 'ironNugget' : 'copperNugget', 1.3 + rng.next() * 0.5);
    nugget.position.set(...at);
    nugget.rotation.set(rng.next() * 3, rng.next() * 3, rng.next() * 3);
    group.add(iron ? tint(nugget, palette.ironNuggetTint) : nugget);
  }
  group.scale.setScalar(0.82);
  return { parts: bake(new Group().add(group)), size: 1 };
}
