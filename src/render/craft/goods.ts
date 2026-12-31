import { Group } from 'three';
import { SEEDS, type DutyId, type LooseId, type RockKind } from '../../core/data';
import { Rng } from '../../core/rng';
import { bake, build, type Part } from '../engine/geometry';
import { tint, type Models } from '../engine/models';
import { palette } from '../palette';
import { block, shapes } from './block';
import { crystal, crystalRock, star, starRock } from './crystal';
import { cropSeeds, harvestGood, harvestMeal } from './farm';
import { blossomRoast, fish, fishPlatter, glowcap, grilledFish, worm } from './food';
import { emberStone, oldGear, spiritGlass } from './rare';
import { coil } from './string';
import { timber } from './timber';

/** A piece of goods as it lies on the ground. */
export function goods(models: Models, what: LooseId): Group {
  switch (what) {
    case 'flint':
      return tint(models.make('rockSharp', 0.42), palette.flintGoodTint);
    case 'string':
      return coil();
    case 'worm':
      return worm();
    case 'glowcap':
      return glowcap();
    case 'ember':
      return emberStone();
    case 'cog':
      return oldGear(models);
    case 'glass':
      return spiritGlass();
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
    case 'tin':
      return tint(models.make('ironNugget', 1.1), palette.tinTint);
    case 'bronzebar':
      return tint(models.make('bar'), palette.bronzeBarTint, 'solid');
    case 'ironbar':
      return tint(models.make('bar'), palette.ironBarTint, 'solid');
    case 'oak':
    case 'willow':
    case 'amberwood':
    case 'frostpine':
    case 'starwood':
      return log(what);
    case 'star':
      return star();
    case 'embersteelbar':
      return tint(models.make('bar'), palette.embersteelBarTint, 'solid');
    case 'starbar':
      return tint(models.make('bar'), palette.starBarTint, 'solid');
    case 'nails':
      return nails();
    case 'blossom':
      return tint(models.make('woodLog', 0.62), palette.blossomLogTint);
    case 'gold':
      return models.make('goldNugget', 1.1);
    case 'steelbar':
      return tint(models.make('bar'), palette.steelBarTint, 'solid');
    case 'froststeelbar':
      return tint(models.make('bar'), palette.froststeelBarTint, 'solid');
    case 'goldbar':
      return models.make('goldBar');
    case 'crystal':
      return crystal();
    case 'platter':
      return fishPlatter();
    case 'roast':
      return blossomRoast();
    case 'fish':
      return fish();
    case 'grilled':
      return grilledFish();
    case 'stew':
      return models.make('stew', 0.85);
    case 'feast':
      return models.make('feast', 0.8);
    case 'carrot':
    case 'potato':
    case 'onion':
    case 'tomato':
    case 'wheat':
    case 'pumpkin':
    case 'flour':
      return harvestGood(what);
    case 'carrotseed':
    case 'potatoseed':
    case 'onionseed':
    case 'tomatoseed':
    case 'wheatseed':
    case 'pumpkinseed':
      return cropSeeds(SEEDS[what]);
    case 'carrotsoup':
    case 'minerstew':
    case 'fisherpie':
    case 'tomatosoup':
    case 'bread':
    case 'pumpkinpie':
      return harvestMeal(what);
    case 'seed': {
      const seed = build(timber('seed'));
      seed.scale.setScalar(0.75);
      return seed;
    }
  }
}

/** As large as the log of KayKit, but bark, wood and leaf each have their own color. */
function log(kind: keyof typeof palette.logs): Group {
  const g = new Group();
  const { bark, end, leaf } = palette.logs[kind];
  const along = [Math.PI / 2, 0, 0] as const;
  const y = 0.03;
  block(g, shapes.cylinder, { color: bark, at: [0, y, 0], size: [0.2, 0.9, 0.2], turn: along });
  block(g, shapes.cylinder, { color: end, at: [0, y, 0], size: [0.155, 0.93, 0.155], turn: along });
  block(g, shapes.cylinder, {
    color: bark,
    ends: end,
    at: [0.02, y + 0.22, -0.18],
    size: [0.07, 0.24, 0.07],
    turn: [-0.55, 0, 0],
  });
  for (const side of [-1, 1])
    block(g, shapes.ball, {
      color: leaf,
      at: [0.04 + side * 0.07, y + 0.23, 0.14],
      size: [0.1, 0.035, 0.06],
      turn: [0, side * 0.5, side * 0.5],
    });
  return build(bake(g));
}

/** A handful of nails, one across the other. */
function nails(): Group {
  const g = new Group();
  const [shaft, head] = palette.nail;
  for (const [x, y, z, turn] of [
    [-0.1, 0.05, -0.14, 0.35],
    [0.06, 0.05, 0.02, -0.3],
    [-0.02, 0.05, 0.2, 0.15],
    [0.02, 0.15, 0.04, 1.2],
  ] as const) {
    const nail = new Group();
    block(nail, shapes.cylinder, { color: shaft, at: [0, 0.02, 0], size: [0.038, 0.44, 0.038] });
    block(nail, shapes.cone, {
      color: shaft,
      at: [0, -0.27, 0],
      size: [0.04, 0.14, 0.04],
      turn: [Math.PI, 0, 0],
    });
    block(nail, shapes.cylinder, { color: head, at: [0, 0.25, 0], size: [0.1, 0.05, 0.1] });
    nail.rotation.set(0, turn, Math.PI / 2, 'YXZ');
    nail.position.set(x, y, z);
    g.add(nail);
  }
  return build(bake(g));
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
const ORES = {
  ore: { nugget: 'copperNugget', seed: 9, tint: null, rock: null },
  iron: { nugget: 'ironNugget', seed: 4, tint: palette.ironNuggetTint, rock: palette.ironRockTint },
  tin: { nugget: 'ironNugget', seed: 6, tint: palette.tinNuggetTint, rock: palette.tinRockTint },
  gold: { nugget: 'goldNugget', seed: 13, tint: palette.goldNuggetTint, rock: palette.goldRockTint },
} as const;
/** Ore rocks are a KayKit rock with nuggets sticking out. */
function makeRock(models: Models, kind: RockKind): RockLook {
  if (kind === 'stone') return { parts: models.parts('rockStack'), size: 0.55 };
  if (kind === 'crystal') return { parts: bake(new Group().add(crystalRock(models))), size: 0.82 };
  if (kind === 'star') return { parts: bake(new Group().add(starRock(models))), size: 0.7 };
  const ore = ORES[kind];
  const group = new Group();
  const body = models.make('rockRound');
  body.position.y = 0.75;
  group.add(ore.rock ? tint(body, ore.rock) : body);
  const rng = new Rng(ore.seed);
  for (const at of NUGGETS) {
    const nugget = models.make(ore.nugget, 1.3 + rng.next() * 0.5);
    nugget.position.set(...at);
    nugget.rotation.set(rng.next() * 3, rng.next() * 3, rng.next() * 3);
    group.add(ore.tint ? tint(nugget, ore.tint) : nugget);
  }
  group.scale.setScalar(0.82);
  return { parts: bake(new Group().add(group)), size: 1 };
}
