import { Group } from 'three';
import { SEEDS, type LooseId } from '../../core/data';
import { bake, build } from '../engine/geometry';
import { tint, type Models } from '../engine/models';
import { dye } from '../engine/paint';
import { palette } from '../palette';
import { looseAntler, venison } from './antlers';
import { block, shapes } from './block';
import { crystal, star } from './crystal';
import { eggs, wool } from './barns';
import { beef, milk, rolledHide } from './cow';
import { featheredArrows, feathers, muttonLeg, rawChicken } from './game';
import { cropSeeds, harvestGood, harvestMeal } from './farm';
import { fish } from './fish';
import { blossomRoast, fishPlatter, glowcap, grilledFish } from './food';
import { charcoal, fineSand, ironOre, tinOre } from './ores';
import { emberStone, oldGear, spiritGlass } from './rare';
import { geode } from './geodes';
import { heartwood, honey, mushrooms, syrupBottle } from './woodland';
import { betterLog } from './logs';
import { foldedCloth } from './loom';
import { runes } from './spells';
import { looseStone } from './stones';
import { timber } from './timber';

/** A piece of goods as it lies on the ground. */
export function goods(models: Models, what: LooseId): Group {
  switch (what) {
    case 'flint':
      return tint(models.make('rockSharp', 0.42), palette.flintGoodTint);
    case 'string':
      return coil(models);
    case 'worm':
      return lying(models.make('worm', 2.6), 0.24);
    case 'glowcap':
      return glowcap(models);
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
    case 'charcoal':
      return charcoal();
    case 'sand':
      return fineSand();
    case 'ore':
      return models.make('copperNugget', 1.1);
    case 'iron':
      return ironOre();
    case 'bar':
      return models.make('bar');
    case 'tin':
      return tinOre();
    case 'bronzebar':
      return tint(models.make('bar'), palette.bronzeBarTint, 'solid');
    case 'ironbar':
      return tint(models.make('bar'), palette.ironBarTint, 'solid');
    case 'oak':
    case 'willow':
    case 'amberwood':
    case 'frostpine':
    case 'starwood':
      return betterLog(models, what);
    case 'amber':
    case 'moonstone':
    case 'jade':
    case 'aquamarine':
    case 'sapphire':
    case 'amethyst':
    case 'diamond':
      return looseStone(what);
    case 'heartwood':
      return heartwood();
    case 'geode':
    case 'farstone':
    case 'starstone':
      return build(geode(what));
    case 'honey':
      return honey();
    case 'syrup':
      return syrupBottle();
    case 'mushroom':
      return mushrooms(models);
    case 'star':
      return star();
    case 'embersteelbar':
      return tint(models.make('bar'), palette.embersteelBarTint, 'solid');
    case 'starbar':
      return tint(models.make('bar'), palette.starBarTint, 'solid');
    case 'nails':
      return nails(models);
    case 'arrow':
      return arrows(models);
    case 'featherarrow':
      return featheredArrows(models);
    case 'feather':
      return feathers();
    case 'chicken':
      return rawChicken(models);
    case 'mutton':
      return muttonLeg(models);
    case 'rune':
      return runes();
    case 'cloth':
      return foldedCloth();
    case 'blossom':
      return betterLog(models, what);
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
      return fishPlatter(models);
    case 'roast':
      return blossomRoast(models);
    case 'milk':
      return milk();
    case 'egg':
      return eggs();
    case 'wool':
      return wool();
    case 'beef':
      return beef();
    case 'venison':
      return venison();
    case 'antler':
      return looseAntler();
    case 'silverantler':
      return looseAntler(true);
    case 'hide':
      return rolledHide();
    case 'fish':
      return fish();
    case 'grilled':
      return grilledFish(models);
    case 'stew':
      return models.make('stew', 0.85);
    case 'feast':
      return models.make('feast', 0.8);
    case 'carrot':
    case 'potato':
    case 'onion':
    case 'cotton':
    case 'tomato':
    case 'wheat':
    case 'pumpkin':
    case 'flour':
      return harvestGood(models, what);
    case 'carrotseed':
    case 'potatoseed':
    case 'onionseed':
    case 'cottonseed':
    case 'tomatoseed':
    case 'wheatseed':
    case 'pumpkinseed':
      return cropSeeds(models, SEEDS[what]);
    case 'carrotsoup':
    case 'minerstew':
    case 'fisherpie':
    case 'tomatosoup':
    case 'bread':
    case 'pumpkinpie':
    case 'steak':
    case 'creamsoup':
    case 'beefstew':
    case 'pancakes':
    case 'omelette':
    case 'cake':
    case 'venisonroast':
    case 'gamepie':
    case 'roastchicken':
    case 'chickensoup':
    case 'muttonstew':
    case 'mushroomsoup':
    case 'honeycake':
    case 'waffles':
      return harvestMeal(models, what);
    case 'seed': {
      const seed = build(timber('seed'));
      seed.scale.setScalar(0.75);
      return seed;
    }
  }
}

const lying = (model: Group, y: number): Group => {
  model.position.y = y;
  return new Group().add(model);
};
/** A coil of string with its ends tucked in. */
function coil(models: Models): Group {
  const [light, dark] = palette.string;
  const one = build(dye(models.parts('rope'), ({ r }) => (r > 0.18 ? light : dark)));
  one.scale.set(0.82, 1.15, 0.82);
  return new Group().add(one);
}

/** A handful of nails, one across the other. */
function nails(models: Models): Group {
  const g = new Group();
  const [metal] = palette.nail;
  const parts = dye(models.parts('nail'), () => metal);
  for (const [x, y, z, turn] of [
    [-0.12, 0.13, -0.16, 0.35],
    [0.08, 0.13, 0.04, -0.3],
    [-0.02, 0.13, 0.26, 0.15],
    [0.04, 0.29, 0.05, 1.2],
  ] as const) {
    const nail = build(parts);
    nail.scale.set(1.5, 2.1, 1.5);
    nail.rotation.set(0, turn, Math.PI / 2, 'YXZ');
    nail.position.set(x, y, z);
    g.add(nail);
  }
  return build(bake(g));
}

/** Three arrows, crossed. */
function arrows(models: Models): Group {
  const g = new Group();
  for (const [x, y, turn] of [
    [-0.12, 0.1, 0.3],
    [0.12, 0.1, -0.25],
    [0, 0.24, 0.05],
  ] as const) {
    const arrow = models.make('arrow', 0.9);
    arrow.rotation.y = turn;
    arrow.position.set(x, y, 0);
    g.add(arrow);
  }
  return build(bake(g));
}

/** With its eye and some thread, which is wound around it. */
export function needle(models: Models): Group {
  const g = new Group();
  const metal = palette.blade.steel[0];
  block(g, shapes.cone, { color: metal, at: [0, 0.55, 0], size: [0.07, 1.5, 0.07], turn: [Math.PI, 0, 0] });
  block(g, shapes.cylinder, { color: metal, at: [0, 1.38, 0], size: [0.07, 0.2, 0.07] });
  const thread = coil(models);
  thread.scale.setScalar(0.8);
  thread.position.set(0.35, 0, 0.1);
  g.add(thread);
  g.rotation.z = -0.35;
  return new Group().add(g);
}
