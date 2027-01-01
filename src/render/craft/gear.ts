import { type Color, Group, Mesh, SkinnedMesh, TorusGeometry, Vector3 } from 'three';
import {
  ARMOUR_SLOTS,
  isArmourSlot,
  itemInfo,
  suitInfo,
  type ItemId,
  type JewelId,
  type SuitId,
} from '../../core/data';
import { bake, build, coarse, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { dye, paint } from '../engine/paint';
import { unshaded } from '../engine/shade';
import { palette } from '../palette';
import { block, shapes, smooth } from './block';
import { capeOf, details, garment, metalColor } from './outfit';
import { tool } from './tools';

/** One hand of a pair of gloves, pointing up as if somebody wears it. */
function gauntlets(models: Models, id: ItemId): Group {
  const pair = garmentAlone(models, id);
  const both = new Group();
  for (const side of [1, -1]) {
    const one = new Group().add(build(sideOf(pair, side)));
    one.rotation.z = side * (Math.PI / 2 - 0.12);
    one.position.set(side * 1.27, 0, side * 0.12);
    both.add(one);
  }
  return both;
}
/** On the hero only the top of these shows under the chestplate, so the picture adds the plates below it. */
function legguards(models: Models, id: ItemId): Group {
  const g = new Group();
  const top = build([garmentAlone(models, id)]);
  top.scale.set(1, 1.35, 1);
  g.add(top);
  const { make, tier } = itemInfo(id);
  if (make === 'cloth') {
    const color = palette.cloth[tier as keyof typeof palette.cloth];
    for (const side of [1, -1])
      block(g, shapes.cylinder, { color, at: [side * 0.18, 0.26, 0], size: [0.17, 0.6, 0.17] });
    return g;
  }
  const metal = metalColor(tier);
  for (const side of [1, -1]) {
    const x = side * 0.17;
    block(g, shapes.cylinder, { color: palette.grip, at: [x, 0.28, 0], size: [0.125, 0.5, 0.125] });
    block(g, shapes.box, { color: metal, at: [x, 0.2, 0.09], size: [0.24, 0.32, 0.17], worn: 0.06 });
    block(g, shapes.ball, { color: metal, at: [x, 0.42, 0.12], size: [0.13, 0.12, 0.1] });
  }
  return g;
}
/** Armour off the body: only its shape, with the arms wide. */
function garmentAlone(models: Models, id: ItemId): Part {
  const { slot } = itemInfo(id);
  if (!isArmourSlot(slot)) throw new Error(`${id} is not worn`);
  let shape: Part | undefined;
  models.dressed([garment(slot, id)], details(slot, id)).traverse((node) => {
    if (node instanceof SkinnedMesh) shape = [unshaded((node as SkinnedMesh).geometry), paint];
  });
  return shape!;
}
/** The triangles left or right of the middle. */
function sideOf([geometry, material]: Part, side: number): Part[] {
  const position = geometry.getAttribute('position');
  const index = geometry.index!;
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3)
    if (position.getX(index.getX(i)) * side > 0)
      kept.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  // Without the corners of the other hand, which would still count for its size.
  const half = geometry.clone().setIndex(kept).toNonIndexed();
  return [[half, material]];
}

const band = smooth(new TorusGeometry(1, 0.2, 8, 24));
/** Large enough to see what it is. On the hero it is as small as it should be. */
function jewel(id: JewelId): Group {
  const g = new Group();
  const isPlain = id === 'plainring' || id === 'plainnecklace';
  // A plain one has an empty place where a stone can come.
  const [gold, goldDeep, goldLight] = isPlain
    ? palette.plainJewel
    : [palette.gold, palette.goldDeep, palette.goldLight];
  const stone = isPlain ? palette.dark : palette.jewels[id];
  if (itemInfo(id).slot === 'ring') {
    block(g, band, { color: gold, at: [0, 0, 0], size: [0.5, 0.5, 0.62] });
    block(g, shapes.cylinder, { color: goldDeep, at: [0, 0.56, 0], size: [0.24, 0.14, 0.24] });
    if (isPlain) block(g, shapes.cylinder, { color: stone, at: [0, 0.63, 0], size: [0.16, 0.03, 0.16] });
    else block(g, shapes.lump, { color: stone, at: [0, 0.72, 0], size: [0.23, 0.2, 0.23], fade: 0.3 });
    return g;
  }
  const beads = 15;
  for (let i = 0; i < beads; i++) {
    const turn = (i / (beads - 1) - 0.5) * 5;
    const at = new Vector3(Math.sin(turn) * 0.56, -Math.cos(turn) * 0.62, 0);
    block(g, shapes.ball, {
      color: i % 2 ? goldLight : gold,
      at: [at.x, at.y, at.z],
      size: [0.085, 0.085, 0.085],
    });
  }
  if (id === 'helperbell') {
    block(g, shapes.cone, { color: gold, at: [0, -0.86, 0], size: [0.24, 0.42, 0.24] });
    block(g, shapes.cylinder, { color: goldDeep, at: [0, -1.05, 0], size: [0.26, 0.07, 0.26] });
    block(g, shapes.ball, { color: stone, at: [0, -1.12, 0], size: [0.08, 0.08, 0.08] });
    return g;
  }
  block(g, shapes.cylinder, {
    color: goldDeep,
    at: [0, -0.84, 0],
    size: [0.27, 0.12, 0.27],
    turn: [Math.PI / 2, 0, 0],
  });
  block(g, shapes.ball, { color: stone, at: [0, -0.84, 0.06], size: [0.18, 0.18, 0.1], fade: 0.3 });
  return g;
}

/** A whole suit as somebody would stand in it. */
export function worn(models: Models, id: SuitId): Part {
  const { items } = suitInfo(id);
  return models.standing(
    [...ARMOUR_SLOTS.map((slot, i) => garment(slot, items[i])), ...capeOf(items[1])],
    ARMOUR_SLOTS.flatMap((slot, i) => details(slot, items[i])),
  );
}

/** How much of the detail of a suit is left on a stand, in cells along its height. */
const STAND_CELLS = 30;
/** A whole suit on a wooden stand. It never moves, so it is one shape with the material of everything else. */
export function armourStand(models: Models, id: SuitId): readonly Part[] {
  const g = new Group();
  const { wood } = palette;
  block(g, shapes.cylinder, { color: wood[1], at: [0, 0.07, 0], size: [0.56, 0.14, 0.56] });
  block(g, shapes.cylinder, { color: wood[0], at: [0, 0.6, 0], size: [0.08, 1.1, 0.08] });
  block(g, shapes.ball, { color: wood[2], at: [0, 1.62, 0], size: [0.34, 0.36, 0.34] });
  const [suit, material] = worn(models, id);
  const shown = new Mesh(coarse(suit, STAND_CELLS), material);
  shown.position.y = 0.16;
  return bake(g.add(shown));
}
/** A chest with bands of iron and a shield in front, so nobody takes it for the one with the wood. */
export function gearChest(models: Models): readonly Part[] {
  const { wood, iron, field, cross } = palette.gearChest;
  // The bands and the lock are bright, and the planks are brown.
  const recolored = ({ r, g }: Color) => (g > r * 0.3 || r > 0.72 ? iron : wood);
  const g = build(dye(models.parts('chestGear'), recolored));
  const flat: [number, number, number] = [Math.PI / 2, 0, 0];
  block(g, shapes.cylinder, { color: iron, at: [0, 0.5, 0.93], size: [0.42, 0.1, 0.42], turn: flat });
  block(g, shapes.cylinder, { color: field, at: [0, 0.5, 0.97], size: [0.34, 0.1, 0.34], turn: flat });
  block(g, shapes.box, { color: cross, at: [0, 0.5, 1.01], size: [0.12, 0.6, 0.08] });
  block(g, shapes.box, { color: cross, at: [0, 0.5, 1.01], size: [0.6, 0.12, 0.08] });
  block(g, shapes.ball, { color: iron, at: [0, 0.5, 1.04], size: [0.12, 0.12, 0.08] });
  g.scale.setScalar(0.72);
  return bake(new Group().add(g));
}

/** An item by itself, as on its picture. */
export function itemModel(models: Models, id: ItemId): Group {
  const { slot, tier } = itemInfo(id);
  if (slot === 'gloves') return gauntlets(models, id);
  if (slot === 'legs') return legguards(models, id);
  if (isArmourSlot(slot)) return build([garmentAlone(models, id)]);
  if (slot === 'ring' || slot === 'necklace') return build(bake(jewel(id as JewelId)));
  return tool(models, slot, tier);
}
