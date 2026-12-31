import { CELL, pieceInfo, roleOf, ROCK_KINDS, WORLD, type RegionId, type TreeKind } from '../core/data';
import { CHART_CELLS, type Explorer } from '../core/home/explore';
import type { HomeSim } from '../core/home/home';
import { HOME_ISLAND, HOME_RIVER, SETTLED, settledInland } from '../core/home/island';
import { regionAt } from '../core/home/layout';
import type { Coast, Island } from '../core/home/coast';
import { naturalHeight } from '../core/home/relief';
import { DOCK, LANDS, onDock } from '../core/home/sea';
import type { Plant } from '../core/home/plants';
import {
  isHouse,
  PAVED,
  SQUARE,
  VILLAGE_BEDS,
  VILLAGE_JETTY,
  VILLAGE_ROADS,
  VILLAGE_THINGS,
} from '../core/home/villageLayout';
import type { Frame } from '../core/input/mapHand';
import { clamp, type Vec2 } from '../core/math';
import { Rng } from '../core/rng';
import { inRoom } from '../core/rules/grid';
import { styleOf } from '../core/rules/houses';
import { palette } from './palette';

/**
 * Draws the map of the world on a flat canvas. The map is turned like the camera, so up on the map is
 * up on the screen: a player who sees something above the hero can walk there with the stick up.
 */
const TURN = Math.PI / 4;
const COS = Math.cos(TURN);
/** The part of the world on the map: the middle, and the paces from there to the edge. */
export interface ChartView extends Vec2 {
  half: number;
}
/** The map never shows less than this. */
const LEAST = 62;
/** Paces of fog around what was explored. */
const BORDER = 16;
/** The map around the player, when they look closer. A small map gets twice as close. */
const CLOSE = 72;
/** The closest that fingers can zoom. */
export const CLOSEST = 40;

/** The map of everything that was explored. It grows with the world that the player knows. */
export function wholeView({ seen }: Explorer): ChartView {
  // Along the sides of the map, which is turned.
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let j = 0; j < CHART_CELLS; j++)
    for (let i = 0; i < CHART_CELLS; i++) {
      if (!seen[j * CHART_CELLS + i]) continue;
      left = Math.min(left, i - j);
      right = Math.max(right, i - j);
      top = Math.min(top, i + j);
      bottom = Math.max(bottom, i + j);
    }
  if (left > right) return { x: 0, z: 0, half: LEAST };
  const [across, down] = [(left + right) / 2, (top + bottom) / 2 + 1];
  const half = (Math.max(right - left, bottom - top) / 2 + 1) * WORLD.cell * COS + BORDER;
  return {
    x: WORLD.x + ((down + across) / 2) * WORLD.cell,
    z: WORLD.z + ((down - across) / 2) * WORLD.cell,
    half: Math.max(LEAST, half),
  };
}
export const closeView = ({ x, z }: Vec2, whole: ChartView): ChartView => ({
  x,
  z,
  half: Math.min(CLOSE, whole.half / 2),
});
/** The same view along the sides of the map, which is turned, and back. */
export const toFrame = ({ x, z, half }: ChartView): Frame => ({ x: (x - z) * COS, y: (x + z) * COS, half });
export const fromFrame = ({ x, y, half }: Frame): ChartView => ({
  x: (x + y) * COS,
  z: (y - x) * COS,
  half,
});

/** Where to write the name of every region that was visited: in the middle of what the player saw of it. */
export function regionLabels({ seen, regions }: Explorer): [RegionId, Vec2][] {
  const sums = new Map(regions.map((id) => [id, { x: 0, z: 0, n: 0 }]));
  for (let i = 0; i < seen.length; i++) {
    if (!seen[i]) continue;
    const x = WORLD.x + ((i % CHART_CELLS) + 0.5) * WORLD.cell;
    const z = WORLD.z + (Math.floor(i / CHART_CELLS) + 0.5) * WORLD.cell;
    if (settledInland(x, z) < 0) continue;
    const sum = sums.get(regionAt(x, z));
    if (sum) Object.assign(sum, { x: sum.x + x, z: sum.z + z, n: sum.n + 1 });
  }
  return [...sums].filter(([, { n }]) => n).map(([id, { x, z, n }]) => [id, { x: x / n, z: z / n }]);
}

/** Where a place is on the map: from 0 to 1, from the left and from the top. */
export function onChart({ x, z }: Vec2, view: ChartView): { left: number; top: number } {
  const [dx, dz] = [x - view.x, z - view.z];
  return {
    left: 0.5 + ((dx - dz) * COS) / (2 * view.half),
    top: 0.5 + ((dx + dz) * COS) / (2 * view.half),
  };
}
/** The turn of an arrow that points up when it is not turned. `heading` is as in the simulation. */
export const headingOnChart = (heading: number) => Math.PI * 1.25 - heading;

const INK = palette.chart.ink;
/** Paces per dot of the picture with the regions. */
const REGION_DOT = 5;
const HALF = CELL / 2;

/** Draws the world as it is now: what was felled is gone, and what was planted and built is there. */
export function drawChart(canvas: HTMLCanvasElement, home: HomeSim, view: ChartView): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = palette.chart.sea;
  ctx.fillRect(0, 0, canvas.width, canvas.width);
  inPaces(ctx, view);
  // On a map of the whole world, lines and trees are drawn larger than they are.
  const bold = Math.max(1, view.half / 150);
  drawIslands(ctx, bold);
  drawRiver(ctx, bold);
  drawPlants(ctx, home, bold, view);
  drawVillage(ctx, home, bold);
  drawBuildings(ctx, home);
}
/** From here on everything is drawn in paces. */
function inPaces(ctx: CanvasRenderingContext2D, view: ChartView): void {
  const size = ctx.canvas.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / (2 * view.half), size / (2 * view.half));
  ctx.rotate(TURN);
  ctx.translate(-view.x, -view.z);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
}

function drawIslands(ctx: CanvasRenderingContext2D, bold: number): void {
  const { chart } = palette;
  // Rings in the water, as on old maps.
  for (const [width, alpha] of [
    [13, 0.16],
    [7, 0.26],
  ] as const) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = chart.shallow;
    ctx.lineWidth = width * 2;
    for (const land of LANDS) ctx.stroke(outline(land.outlines, 0));
  }
  ctx.globalAlpha = 1;
  for (const land of LANDS) {
    const coast = outline(land.outlines, 0);
    // The land covers the half of the line that lies on it, also where two outlines run into each other.
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2 * bold;
    ctx.stroke(coast);
    ctx.fillStyle = chart.sand;
    ctx.fill(coast);
    ctx.save();
    ctx.clip(outline(land.outlines, land.beach));
    if (SETTLED.includes(land)) {
      const { left, right, top, bottom } = land.box;
      ctx.drawImage(regions(land), left, top, right - left, bottom - top);
    } else {
      ctx.fillStyle = chart.land;
      ctx.fill(coast);
    }
    ctx.restore();
    if (!land.lakes.length) continue;
    const water = outline(land.lakes, 0);
    ctx.fillStyle = chart.sand;
    ctx.fill(outline(land.lakes, -land.beach));
    ctx.fillStyle = chart.sea;
    ctx.fill(water);
    ctx.lineWidth = bold;
    ctx.stroke(water);
  }
}

/** The coast, or a line some paces inland. */
function outline(lines: readonly Island[], inland: number): Path2D {
  const path = new Path2D();
  for (const line of lines) {
    for (let i = 0; i < 360; i++) {
      const angle = (i / 180) * Math.PI;
      const d = line.coast(angle) - inland;
      const [x, z] = [line.x + Math.cos(angle) * d, line.z + Math.sin(angle) * d];
      if (i) path.lineTo(x, z);
      else path.moveTo(x, z);
    }
    path.closePath();
  }
  return path;
}

/** The grass of every region on a small picture. Stretching it makes the borders soft. */
const regionPictures = new Map<Coast, HTMLCanvasElement>();
function regions(land: Coast): HTMLCanvasElement {
  const known = regionPictures.get(land);
  if (known) return known;
  const { left, right, top, bottom } = land.box;
  const [across, down] = [(right - left) / REGION_DOT, (bottom - top) / REGION_DOT].map(Math.ceil) as [
    number,
    number,
  ];
  const picture = newCanvas(across, down);
  const ctx = picture.getContext('2d')!;
  const heights = new Float32Array(across * down);
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++) {
      const [x, z] = [
        left + ((i + 0.5) / across) * (right - left),
        top + ((j + 0.5) / down) * (bottom - top),
      ];
      ctx.fillStyle = palette.chart.regions[regionAt(x, z)];
      ctx.fillRect(i, j, 1, 1);
      // Hills have a light side at the top of the map and a dark one below, as in the world.
      const height = naturalHeight(x, z);
      const rise = i && j ? height - heights[(j - 1) * across + i - 1]! : 0;
      heights[j * across + i] = height;
      if (Math.abs(rise) < 0.3) continue;
      ctx.globalAlpha = Math.min(0.3, Math.abs(rise) * 0.1);
      ctx.fillStyle = rise > 0 ? palette.white : INK;
      ctx.fillRect(i, j, 1, 1);
      ctx.globalAlpha = 1;
    }
  regionPictures.set(land, picture);
  return picture;
}

function drawRiver(ctx: CanvasRenderingContext2D, bold: number): void {
  const { chart } = palette;
  const { points, fords } = HOME_RIVER;
  // It ends where the sea begins.
  const end = points.findIndex((p) => HOME_ISLAND.inland(p.x, p.z) < 0.5);
  const flow = end < 0 ? points : points.slice(0, end);
  for (const [color, more] of [
    [INK, 1.4 * bold],
    [chart.sea, 0],
  ] as const) {
    ctx.strokeStyle = color;
    for (let i = 1; i < flow.length; i++) {
      const [a, b] = [flow[i - 1]!, flow[i]!];
      ctx.lineWidth = b.half * 2 + more;
      ctx.beginPath();
      ctx.moveTo(a.x, a.z);
      ctx.lineTo(b.x, b.z);
      ctx.stroke();
    }
  }
  // Stones to cross.
  ctx.fillStyle = chart.stone;
  for (const ford of fords)
    for (const k of [-0.6, 0.2, 1]) {
      const at = HOME_RIVER.bank(ford, 1, (k - 1) * ford.half);
      ctx.beginPath();
      ctx.arc(at.x, at.z, 0.95, 0, Math.PI * 2);
      ctx.fill();
    }
}

function drawPlants(ctx: CanvasRenderingContext2D, home: HomeSim, bold: number, view: ChartView): void {
  const { chart } = palette;
  const reach = view.half * Math.SQRT2 + 10;
  const shows = ({ x, z }: Vec2) => Math.abs(x - view.x) < reach && Math.abs(z - view.z) < reach;
  for (const thing of home.plants.scenery) {
    if (!thing.id.startsWith('hill') || !shows(thing)) continue;
    const reach = thing.id === 'hillSmall' ? 5 : 8;
    hill(ctx, thing.x, thing.z, reach * thing.size, bold);
  }
  const { trees, saplings, list } = {
    trees: home.plants.trees.filter(shows),
    saplings: home.plants.saplings.filter(shows),
    list: home.plants.list.filter(shows),
  };
  const dots = (color: string, plants: readonly Plant[], dx: number, dz: number, share: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const { x, z, size } of plants) {
      const r = 1.25 * size * share * Math.sqrt(bold);
      ctx.moveTo(x + dx + r, z + dz);
      ctx.arc(x + dx, z + dz, r, 0, Math.PI * 2);
    }
    ctx.fill();
  };
  for (const kind of ROCK_KINDS) {
    const rocks = list.filter((p) => p.type === 'rock' && p.kind === kind);
    dots(INK, rocks, 0, 0, 1.15);
    dots(chart.rocks[kind], rocks, 0, 0, 0.8);
  }
  // Every tree casts a small shadow, so a forest reads as a forest.
  for (const [color, shade, kinds] of TREES) {
    const some = trees.filter((tree) => kinds.includes(tree.kind));
    dots(shade, some, 0.5, 0.5, 1.15);
    dots(color, some, 0, 0, 1);
  }
  dots(chart.treeShade, saplings, 0, 0, 0.9);
  dots(chart.sapling, saplings, 0, 0, 0.6);
  if (view.half < SITES_TO)
    for (const { x, z, kind } of home.plants.sites.filter(shows)) cut(ctx, x, z, 3.5, chart.rocks[kind]);
}
/** On a map of more paces than this from its middle, mining sites would cover everything else. */
const SITES_TO = 200;
/** A cut stone in the color of what a site gives, with a bright side. */
function cut(ctx: CanvasRenderingContext2D, x: number, z: number, size: number, color: string): void {
  ctx.save();
  ctx.translate(x, z);
  ctx.rotate(-TURN);
  const shape = (points: readonly (readonly [number, number])[]) => {
    ctx.beginPath();
    for (const [u, v] of points) ctx.lineTo(u * size, v * size);
    ctx.closePath();
  };
  shape([
    [-0.55, -0.6],
    [0.55, -0.6],
    [1, -0.05],
    [0, 0.95],
    [-1, -0.05],
  ]);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.save();
  ctx.clip();
  shape([
    [-0.55, -0.6],
    [0.55, -0.6],
    [0.3, -0.05],
    [-1, -0.05],
  ]);
  ctx.fillStyle = 'rgb(255 255 255 / 0.4)';
  ctx.fill();
  ctx.restore();
  shape([
    [-0.55, -0.6],
    [0.55, -0.6],
    [1, -0.05],
    [0, 0.95],
    [-1, -0.05],
  ]);
  ctx.strokeStyle = INK;
  ctx.lineWidth = size * 0.28;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

/** What color trees have, and their shade. */
const TREES: readonly (readonly [string, string, readonly TreeKind[]])[] = [
  [palette.chart.tree, palette.chart.treeShade, ['pine', 'pineTall', 'round', 'block', 'cone', 'palm']],
  [...palette.chart.oakTree, ['oak']],
  [...palette.chart.willowTree, ['willow']],
  [...palette.chart.autumnTree, ['autumnRound', 'autumnBlock']],
  [...palette.chart.snowTree, ['snowPine', 'snowCone']],
  [...palette.chart.starTree, ['starPine']],
  [...palette.chart.blossomTree, ['blossomRound', 'blossomBlock']],
];

/** Two strokes with the point up, whatever way the map is turned. */
function hill(ctx: CanvasRenderingContext2D, x: number, z: number, size: number, bold: number): void {
  ctx.save();
  ctx.translate(x, z);
  ctx.rotate(-TURN);
  ctx.beginPath();
  ctx.moveTo(-size * 0.8, size * 0.4);
  ctx.quadraticCurveTo(0, -size * 1.1, size * 0.8, size * 0.4);
  ctx.closePath();
  ctx.fillStyle = palette.chart.stone;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.9 * bold;
  ctx.stroke();
  ctx.restore();
}

/** Roads, square, fields and roofs of the village. */
function drawVillage(ctx: CanvasRenderingContext2D, home: HomeSim, bold: number): void {
  const { chart, styles, soil } = palette;
  ctx.strokeStyle = chart.trail;
  for (const { half, line } of VILLAGE_ROADS) {
    ctx.lineWidth = half * 2;
    ctx.beginPath();
    line.forEach(({ x, z }, i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
    ctx.stroke();
  }
  const { x, z, heading, length, half } = VILLAGE_JETTY;
  ctx.lineWidth = half * 2;
  ctx.beginPath();
  ctx.moveTo(x, z);
  ctx.lineTo(x + Math.sin(heading) * length, z + Math.cos(heading) * length);
  ctx.stroke();
  ctx.fillStyle = chart.sand;
  ctx.beginPath();
  ctx.arc(SQUARE.x, SQUARE.z, PAVED, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = chart.sea;
  ctx.beginPath();
  ctx.arc(SQUARE.x, SQUARE.z, 2, 0, Math.PI * 2);
  ctx.fill();
  const box = (at: Vec2 & { turn: number }, wide: number, deep: number, color: string) => {
    ctx.save();
    ctx.translate(at.x, at.z);
    ctx.rotate(-at.turn);
    ctx.fillStyle = color;
    ctx.fillRect(-wide, -deep, wide * 2, deep * 2);
    ctx.restore();
  };
  for (const bed of VILLAGE_BEDS) box(bed, 1, 1, soil.tilled[0]);
  for (const thing of VILLAGE_THINGS) {
    if (thing.step > home.village.level || !(isHouse(thing.id) || thing.id === 'caravan')) continue;
    const half = thing.size * (thing.id === 'caravan' ? 0.4 : 0.52);
    box(thing, half + 0.5 * bold, half + 0.5 * bold, INK);
    const isGold = /Gold$|market|stables|caravan/.test(thing.id);
    box(thing, half, half, isGold ? styles.timber.roof[0] : styles.stone.roof[0]);
  }
  ctx.fillStyle = chart.tree;
  ctx.beginPath();
  for (const { id, x, z, size } of VILLAGE_THINGS) {
    if (!id.startsWith('tree')) continue;
    ctx.moveTo(x + size, z);
    ctx.arc(x, z, 1.25 * size, 0, Math.PI * 2);
  }
  ctx.fill();
}

function drawBuildings(ctx: CanvasRenderingContext2D, home: HomeSim): void {
  const { chart } = palette;
  const { list, rooms } = home.pieces;
  if (home.dock.open) {
    const end = onDock(DOCK.length);
    ctx.strokeStyle = chart.trail;
    ctx.lineWidth = DOCK.half * 2;
    ctx.beginPath();
    ctx.moveTo(DOCK.x, DOCK.z);
    ctx.lineTo(end.x, end.z);
    ctx.stroke();
  }
  ctx.fillStyle = chart.sand;
  for (const { x, z, id } of list) if (roleOf(id) === 'floor') ctx.fillRect(x - HALF, z - HALF, CELL, CELL);
  for (const room of rooms) {
    [ctx.fillStyle] = palette.styles[styleOf(room, list)].roof;
    for (const [x, z] of room.squares) ctx.fillRect(x - HALF, z - HALF, CELL, CELL);
  }
  for (const { x, z, id, turn } of list) {
    const { kind } = pieceInfo(id);
    if (kind === 'edge') {
      const [dx, dz] = turn % 2 ? [0, HALF] : [HALF, 0];
      ctx.strokeStyle = id === 'fence' ? chart.trail : chart.wall;
      ctx.lineWidth = roleOf(id) === 'wall' ? 0.9 : 0.5;
      ctx.beginPath();
      ctx.moveTo(x - dx, z - dz);
      ctx.lineTo(x + dx, z + dz);
      ctx.stroke();
    } else if (kind === 'thing' && !rooms.some((room) => inRoom(room, { x, z }))) {
      ctx.fillStyle = chart.wall;
      ctx.fillRect(x - 0.7, z - 0.7, 1.4, 1.4);
    }
  }
}

/** Dots along each side of the picture that says where the fog is, however much of the world it covers. */
const FOG_SIZE = 420;
/** The clouds repeat after so many dots. A dot covers more of the world on a map that shows more. */
const TILE = 640;
const PUFFS = 2600;
/** Size of a puff, in dots of its tile. */
const PUFF = [10, 26] as const;
/** Dots of the clouds from the middle of a map to its side. */
const SIDE = 230;
/** Clouds of the next size fade in over this last part of the way there, so they never jump. */
const FADE = 0.25;
/** How far the border of the fog curls, in squares of the map. */
const CURL = 0.6;
const ease = (k: number) => k * k * (3 - 2 * k);

let tile: HTMLCanvasElement | null = null;
/** Puffs of cloud, light on top, on a square that fits to itself on every side. */
function clouds(): HTMLCanvasElement {
  if (tile) return tile;
  tile = newCanvas(TILE);
  const ctx = tile.getContext('2d')!;
  const [light, middle, dark] = palette.chart.fog;
  ctx.fillStyle = middle;
  ctx.fillRect(0, 0, TILE, TILE);
  const rng = new Rng(12);
  const puffs = [];
  for (let i = 0; i < PUFFS; i++) {
    const [x, y, r] = [rng.range(0, TILE), rng.range(0, TILE), rng.range(...PUFF)];
    // Whatever sticks out on one side comes in on the other.
    for (const dx of [-TILE, 0, TILE])
      for (const dy of [-TILE, 0, TILE]) {
        const [px, py] = [x + dx, y + dy];
        if (Math.min(px, py) > -r && Math.max(px, py) < TILE + r) puffs.push({ x: px, y: py, r });
      }
  }
  // Up on the map is where x and y are small. Lower puffs lie over the higher ones.
  puffs.sort((p, q) => p.x + p.y - q.x - q.y);
  for (const { x, y, r } of puffs) {
    const shade = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    shade.addColorStop(0, light);
    shade.addColorStop(0.6, light);
    shade.addColorStop(0.92, middle);
    shade.addColorStop(1, dark);
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return tile;
}
/** The clouds hang still over the world, so they stay where they are when the map moves. */
function drawClouds(ctx: CanvasRenderingContext2D, view: ChartView): void {
  const pattern = ctx.createPattern(clouds(), 'repeat')!;
  const size = Math.log2(view.half / SIDE);
  const step = Math.floor(size);
  const next = clamp((size - step - 1 + FADE) / FADE, 0, 1);
  const { left, top, size: across } = fogArea(view);
  ctx.fillStyle = pattern;
  for (const [power, alpha] of [
    [step, 1],
    [step + 1, ease(next)],
  ] as const) {
    if (!alpha) continue;
    const dot = 2 ** power;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.scale(dot, dot);
    ctx.fillRect(left / dot, top / dot, across / dot, across / dot);
    ctx.restore();
  }
}

/**
 * Where every dot of the fog looks for clear squares: a bit beside its own place, so the border curls
 * like a cloud. It depends on the part of the world that the map shows.
 */
export function fogOver(view: ChartView): Float32Array {
  const from = new Float32Array(FOG_SIZE * FOG_SIZE * 2);
  const { left, top, size } = fogArea(view);
  const step = size / FOG_SIZE / WORLD.cell;
  const [a, b] = [(left - WORLD.x) / WORLD.cell, (top - WORLD.z) / WORLD.cell];
  for (let y = 0; y < FOG_SIZE; y++)
    for (let x = 0; x < FOG_SIZE; x++) {
      const [u, v] = [a + (x + 0.5) * step, b + (y + 0.5) * step];
      const i = (y * FOG_SIZE + x) * 2;
      from[i] = u - 0.5 + CURL * Math.sin(v * 1.7 + 1.2 * Math.sin(u * 0.8));
      from[i + 1] = v - 0.5 + CURL * Math.sin(u * 1.6 + 1.4 * Math.sin(v * 0.9 + 1));
    }
  return from;
}
/** The map is turned, so the square of fog around it is larger. */
function fogArea({ x, z, half }: ChartView) {
  const reach = half * Math.SQRT2;
  return { left: x - reach, top: z - reach, size: reach * 2 };
}

let clearing: { picture: HTMLCanvasElement; image: ImageData } | null = null;
/** Fog over everything the player did not see yet. `clear` says for every square how clear it is, 0 to 1. */
export function drawFog(
  canvas: HTMLCanvasElement,
  clear: Float32Array,
  view: ChartView,
  from: Float32Array,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  clearing ??= { picture: newCanvas(FOG_SIZE), image: new ImageData(FOG_SIZE, FOG_SIZE) };
  const { picture, image } = clearing;
  const cell = (i: number, j: number) =>
    i < 0 || j < 0 || i >= CHART_CELLS || j >= CHART_CELLS ? 0 : clear[j * CHART_CELLS + i]!;
  for (let n = 0; n < FOG_SIZE * FOG_SIZE; n++) {
    const u = from[n * 2]!;
    const v = from[n * 2 + 1]!;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = ease(u - i);
    const top = cell(i, j) * (1 - a) + cell(i + 1, j) * a;
    const bottom = cell(i, j + 1) * (1 - a) + cell(i + 1, j + 1) * a;
    const b = ease(v - j);
    image.data[n * 4 + 3] = 255 * ease(clamp((top * (1 - b) + bottom * b - 0.3) / 0.45, 0, 1));
  }
  picture.getContext('2d')!.putImageData(image, 0, 0);
  inPaces(ctx, view);
  drawClouds(ctx, view);
  ctx.imageSmoothingQuality = 'high';
  const { left, top, size } = fogArea(view);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.drawImage(picture, left, top, size, size);
  ctx.globalCompositeOperation = 'source-over';
}

/** Fog for a small map: soft squares instead of clouds, which is quick enough to draw at sea. */
let haze: HTMLCanvasElement | null = null;
export function drawHaze(canvas: HTMLCanvasElement, { seen }: Explorer, view: ChartView): void {
  const ctx = canvas.getContext('2d');
  haze ??= newCanvas(CHART_CELLS);
  const small = haze.getContext('2d');
  if (!ctx || !small) return;
  small.clearRect(0, 0, CHART_CELLS, CHART_CELLS);
  [, , small.fillStyle] = palette.chart.fog;
  for (let i = 0; i < seen.length; i++)
    if (!seen[i]) small.fillRect(i % CHART_CELLS, Math.floor(i / CHART_CELLS), 1, 1);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.width);
  inPaces(ctx, view);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(haze, WORLD.x, WORLD.z, WORLD.size, WORLD.size);
}

function newCanvas(width: number, height = width): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
