import { Group, type Object3D } from 'three';
import { GOOD_IDS, type GoodId, type Goods } from '../../core/data';
import type { Models } from '../engine/models';
import { bake, type Part } from '../engine/geometry';
import { goods } from './goods';

type Spot = readonly [x: number, y: number, z: number, turn: number, size: number];

/** Each upgrade of a kind of goods puts more of it round the chest. A heap starts with a few spots of its list. */
const HEAPS: Partial<Record<GoodId, readonly Spot[]>> = {
  wood: [
    [-0.74, 0.17, 0.26, 0.04, 0.8],
    [-0.98, 0.17, 0.24, -0.06, 0.8],
    [-0.86, 0.45, 0.26, 0.05, 0.8],
    [-0.76, 0.73, 0.24, -0.04, 0.76],
    [-0.98, 0.73, 0.26, 0.06, 0.76],
    [-0.87, 1, 0.25, 0, 0.74],
  ],
  stone: [
    [-0.22, 0, 0.82, 0.3, 0.72],
    [-0.3, 0.22, 0.8, 1.9, 0.68],
    [-0.12, 0.24, 0.86, 2.6, 0.6],
    [0, 0, -0.78, 1.2, 0.8],
    [-0.2, 0.44, 0.82, 0.8, 0.56],
  ],
  ore: [
    [-0.76, 0.76, -0.7, 0.4, 1],
    [-0.62, 0.74, -0.56, 1.9, 0.9],
    [-0.88, 0.74, -0.54, 2.6, 0.9],
    [-0.72, 0.92, -0.62, 1.1, 0.9],
    [-0.42, 0.1, -0.2, 0.7, 0.9],
  ],
  iron: [
    [0.76, 0.76, -0.7, 0.8, 1],
    [0.64, 0.74, -0.54, 2.3, 0.9],
    [0.88, 0.74, -0.56, 1.6, 0.9],
    [0.74, 0.92, -0.62, 0.3, 0.9],
    [0.9, 0.1, -0.24, 1.4, 0.9],
  ],
  bar: [
    [0.38, 0, 0.8, 0, 0.8],
    [0.38, 0.2, 0.8, 1.57, 0.8],
    [0.38, 0.4, 0.8, 0.1, 0.8],
    [0.6, 0, 0.8, 0.12, 0.8],
    [0.38, 0.6, 0.8, 1.5, 0.8],
  ],
  ironbar: [
    [0.86, 0, 0.5, 0, 0.8],
    [0.86, 0.2, 0.5, 1.57, 0.8],
    [0.86, 0.4, 0.5, 0.1, 0.8],
    [0.86, 0, 0.02, 0.12, 0.8],
    [0.86, 0.6, 0.5, 1.5, 0.8],
  ],
};
/** Loose ore stands in barrels. */
const BARREL = 0.36;

/** The goods round the chest, as big as what the player made room for. */
export function stockpile(models: Models, upgrades: Goods): Part[] {
  const pile = new Group();
  const put = (object: Object3D, [x, y, z, turn, size]: Spot) => {
    const holder = new Group().add(object);
    holder.position.set(x, y, z);
    holder.rotation.y = turn;
    holder.scale.setScalar(size);
    pile.add(holder);
  };
  for (const good of GOOD_IDS) {
    const heap = HEAPS[good];
    const level = upgrades[good] ?? 0;
    if (!heap || !level) continue;
    for (const spot of heap.slice(0, good === 'wood' ? level + 2 : level + 1)) put(goods(models, good), spot);
    if (good === 'ore' || good === 'iron')
      put(models.make('barrel', BARREL), [good === 'ore' ? -0.75 : 0.75, 0, -0.62, 0.5, 1]);
  }
  return pile.children.length ? bake(new Group().add(pile)) : [];
}
