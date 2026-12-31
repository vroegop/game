import { Color } from 'three';
import { REGION_IDS, type RegionId } from '../../core/data';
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

/** Corners of the land next to each other ask for the same places, so the answers are kept, in squares of so many paces. */
const GRID = 2;
const MOST = 20_000;
const regionsNear = new Map<number, RegionId>();
function regionNear(x: number, z: number): RegionId {
  const [i, j] = [Math.round(x / GRID), Math.round(z / GRID)];
  const key = (i + 2048) * 4096 + j + 2048;
  let region = regionsNear.get(key);
  if (!region) {
    if (regionsNear.size > MOST) regionsNear.clear();
    region = regionAt(i * GRID, j * GRID);
    regionsNear.set(key, region);
  }
  return region;
}

/** The grass of the world. Every region has its own, and those of one island run into each other. */
export const meadow: Meadow = (x, z) => {
  const isle = isleAt(x, z);
  if (!isle && HOME_ISLAND.atMost(x, z) < 0 && HOME_ISLAND.inland(x, z) < -8) return palette.islet;
  const here = AROUND.map(([u, v]) => regionNear(x + u * SOFT, z + v * SOFT));
  const sand = isle ? palette.sands[isle] : palette.homeLand.sand;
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
