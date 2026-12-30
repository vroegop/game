import { Color } from 'three';
import { REGION_IDS, regionInfo, type IsleId, type RegionId } from '../../core/data';
import { HOME_ISLAND } from '../../core/home/island';
import { isleAt, regionAt } from '../../core/home/layout';
import type { Meadow } from '../engine/land';
import { palette } from '../palette';

type Mixed = Record<'light' | 'dark' | 'dry', Color>;
const colors = Object.fromEntries(
  REGION_IDS.map((id) => {
    const { grass, dry } = palette.regions[id];
    return [id, { light: new Color(grass[0]), dark: new Color(grass[1]), dry: new Color(dry) }];
  }),
) as Record<RegionId, Mixed>;

/** How wide the border between two regions is. */
const SOFT = 5;
const AROUND = [
  [0, 0],
  [1, 0],
  [-0.5, 0.87],
  [-0.5, -0.87],
  [0.5, 0.5],
  [-0.6, 0.1],
] as const;
const cache = new Map<RegionId, ReturnType<Meadow>>();

const isles = Object.fromEntries(
  REGION_IDS.flatMap((id) => {
    const { isle } = regionInfo(id);
    return isle ? [[isle, { ...palette.regions[id], sand: palette.sands[isle] }]] : [];
  }),
) as Record<IsleId, ReturnType<Meadow>>;

/** The grass of the world. Every region has its own, and those of Homestead Isle run into each other. */
export const meadow: Meadow = (x, z) => {
  const isle = isleAt(x, z);
  if (isle) return isles[isle];
  if (HOME_ISLAND.inland(x, z) < -8) return palette.islet;
  const here = AROUND.map(([u, v]) => regionAt(x + u * SOFT, z + v * SOFT));
  const { sand } = palette.homeLand;
  if (here.every((id) => id === here[0])) {
    const id = here[0]!;
    const known = cache.get(id) ?? { ...palette.regions[id], sand };
    cache.set(id, known);
    return known;
  }
  const mix = (key: keyof Mixed) => {
    const sum = new Color(0, 0, 0);
    for (const id of here) sum.add(colors[id][key]);
    return `#${sum.multiplyScalar(1 / here.length).getHexString()}`;
  };
  return { grass: [mix('light'), mix('dark')], dry: mix('dry'), sand };
};
