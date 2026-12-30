import { CELL, pieceInfo, ROCKS, type RockKind } from '../core/data';
import { CHART, CHART_CELLS } from '../core/home/explore';
import type { HomeSim } from '../core/home/home';
import { HOME_ISLAND, HOME_RIVER } from '../core/home/island';
import { regionAt } from '../core/home/layout';
import type { Island } from '../core/home/coast';
import { DOCK, LANDS, onDock } from '../core/home/sea';
import type { Plant } from '../core/home/plants';
import { clamp, type Vec2 } from '../core/math';
import { Rng } from '../core/rng';
import { inRoom } from '../core/rules/grid';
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
const ISLAND_VIEW: ChartView = { x: 30, z: -30, half: 119 };
const SEA_VIEW: ChartView = { x: -20, z: -29, half: 158 };
/** With a raft the map shows the islets too. */
export const chartView = (home: HomeSim) => (home.raft.built ? SEA_VIEW : ISLAND_VIEW);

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
const REGION_PIXELS = 110;
const HALF = CELL / 2;
const ROCK_KINDS = Object.keys(ROCKS) as RockKind[];

/** Draws the world as it is now: what was felled is gone, and what was planted and built is there. */
export function drawChart(canvas: HTMLCanvasElement, home: HomeSim): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = palette.chart.sea;
  ctx.fillRect(0, 0, canvas.width, canvas.width);
  inPaces(ctx, chartView(home));
  drawIslands(ctx);
  drawRiver(ctx);
  drawPlants(ctx, home);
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

function drawIslands(ctx: CanvasRenderingContext2D): void {
  const { chart } = palette;
  // Rings in the water, as on old maps.
  for (const [width, alpha] of [
    [13, 0.16],
    [7, 0.26],
  ] as const) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = chart.shallow;
    ctx.lineWidth = width * 2;
    for (const land of LANDS) ctx.stroke(outline(land, 0));
  }
  ctx.globalAlpha = 1;
  for (const land of LANDS) {
    const coast = outline(land, 0);
    ctx.fillStyle = chart.sand;
    ctx.fill(coast);
    ctx.save();
    ctx.clip(outline(land, land.beach));
    if (land === HOME_ISLAND) {
      const reach = land.radius * 1.3;
      ctx.drawImage(regions(), land.x - reach, land.z - reach, reach * 2, reach * 2);
    } else {
      ctx.fillStyle = chart.land;
      ctx.fill(coast);
    }
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.stroke(coast);
  }
}

/** The coast, or a line some paces inland. */
function outline(land: Island, inland: number): Path2D {
  const path = new Path2D();
  for (let i = 0; i < 360; i++) {
    const angle = (i / 180) * Math.PI;
    const d = land.coast(angle) - inland;
    path.lineTo(land.x + Math.cos(angle) * d, land.z + Math.sin(angle) * d);
  }
  path.closePath();
  return path;
}

/** The grass of every region on a small picture. Stretching it makes the borders soft. */
let regionPicture: HTMLCanvasElement | null = null;
function regions(): HTMLCanvasElement {
  if (regionPicture) return regionPicture;
  const picture = newCanvas(REGION_PIXELS);
  const ctx = picture.getContext('2d')!;
  const { x, z, radius } = HOME_ISLAND;
  const step = (radius * 2.6) / REGION_PIXELS;
  for (let j = 0; j < REGION_PIXELS; j++)
    for (let i = 0; i < REGION_PIXELS; i++) {
      const region = regionAt(x - radius * 1.3 + (i + 0.5) * step, z - radius * 1.3 + (j + 0.5) * step);
      ctx.fillStyle = palette.chart.regions[region];
      ctx.fillRect(i, j, 1, 1);
    }
  return (regionPicture = picture);
}

function drawRiver(ctx: CanvasRenderingContext2D): void {
  const { chart } = palette;
  const { points, fords } = HOME_RIVER;
  // It ends where the sea begins.
  const end = points.findIndex((p) => HOME_ISLAND.inland(p.x, p.z) < 0.5);
  const flow = end < 0 ? points : points.slice(0, end);
  for (const [color, more] of [
    [INK, 1.4],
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

function drawPlants(ctx: CanvasRenderingContext2D, home: HomeSim): void {
  const { chart } = palette;
  for (const thing of home.plants.scenery) {
    if (!thing.id.startsWith('hill')) continue;
    const reach = thing.id === 'hillSmall' ? 5 : 8;
    hill(ctx, thing.x, thing.z, reach * thing.size);
  }
  const { trees, saplings, list } = home.plants;
  const dots = (color: string, plants: readonly Plant[], dx: number, dz: number, share: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const { x, z, size } of plants) {
      const r = 1.25 * size * share;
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
  dots(chart.treeShade, trees, 0.5, 0.5, 1.15);
  dots(chart.tree, trees, 0, 0, 1);
  dots(chart.treeShade, saplings, 0, 0, 0.9);
  dots(chart.sapling, saplings, 0, 0, 0.6);
}

/** Two strokes with the point up, whatever way the map is turned. */
function hill(ctx: CanvasRenderingContext2D, x: number, z: number, size: number): void {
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
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();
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
  for (const { x, z, id } of list) if (id === 'floor') ctx.fillRect(x - HALF, z - HALF, CELL, CELL);
  ctx.fillStyle = chart.roof;
  for (const { squares } of rooms) for (const [x, z] of squares) ctx.fillRect(x - HALF, z - HALF, CELL, CELL);
  for (const { x, z, id, turn } of list) {
    const { kind } = pieceInfo(id);
    if (kind === 'edge') {
      const [dx, dz] = turn % 2 ? [0, HALF] : [HALF, 0];
      ctx.strokeStyle = id === 'fence' ? chart.trail : chart.wall;
      ctx.lineWidth = id === 'wall' ? 0.9 : 0.5;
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

/** Dots of fog per square of the map. */
const FOG_DETAIL = 8;
const FOG_SIZE = CHART_CELLS * FOG_DETAIL;
const PUFFS = 1500;
/** How far the border of the fog curls, in squares of the map. */
const CURL = 0.6;
const ease = (k: number) => k * k * (3 - 2 * k);
interface Fog {
  /** Nothing but clouds. They run on from one side to the other. */
  sky: HTMLCanvasElement;
  picture: HTMLCanvasElement;
  image: ImageData;
  /** Where every dot looks for clear squares: a bit beside its own place, so the border curls like a cloud. */
  from: Float32Array;
}
let fog: Fog | null = null;
/** Puffs of cloud, light on top. They stay the same, only how much of them is left changes. */
function clouds(): Fog {
  if (fog) return fog;
  const sky = newCanvas(FOG_SIZE);
  const ctx = sky.getContext('2d')!;
  const [light, middle, dark] = palette.chart.fog;
  ctx.fillStyle = middle;
  ctx.fillRect(0, 0, FOG_SIZE, FOG_SIZE);
  const rng = new Rng(12);
  const puffs = Array.from({ length: PUFFS }, () => ({
    x: rng.range(0, FOG_SIZE),
    y: rng.range(0, FOG_SIZE),
    r: rng.range(0.9, 2.3) * FOG_DETAIL,
  })).flatMap((puff) =>
    [-1, 0, 1].flatMap((i) =>
      [-1, 0, 1].map((k) => ({ ...puff, x: puff.x + i * FOG_SIZE, y: puff.y + k * FOG_SIZE })),
    ),
  );
  // Up on the map is where x and y are small. Lower puffs lie over the higher ones.
  puffs.sort((p, q) => p.x + p.y - q.x - q.y);
  for (const { x, y, r } of puffs) {
    if (Math.min(x, y) < -r || Math.max(x, y) > FOG_SIZE + r) continue;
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
  const from = new Float32Array(FOG_SIZE * FOG_SIZE * 2);
  for (let y = 0; y < FOG_SIZE; y++)
    for (let x = 0; x < FOG_SIZE; x++) {
      const [u, v] = [x / FOG_DETAIL, y / FOG_DETAIL];
      const i = (y * FOG_SIZE + x) * 2;
      from[i] = u - 0.5 + CURL * Math.sin(v * 1.7 + 1.2 * Math.sin(u * 0.8));
      from[i + 1] = v - 0.5 + CURL * Math.sin(u * 1.6 + 1.4 * Math.sin(v * 0.9 + 1));
    }
  const image = ctx.getImageData(0, 0, FOG_SIZE, FOG_SIZE);
  return (fog = { sky, picture: newCanvas(FOG_SIZE), image, from });
}

/** Fog over everything the player did not see yet. `clear` says for every square how clear it is, 0 to 1. */
export function drawFog(canvas: HTMLCanvasElement, clear: Float32Array, view: ChartView): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { sky, picture, image, from } = clouds();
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
    image.data[n * 4 + 3] = 255 * (1 - ease(clamp((top * (1 - b) + bottom * b - 0.3) / 0.45, 0, 1)));
  }
  picture.getContext('2d')!.putImageData(image, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.width);
  inPaces(ctx, view);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(picture, CHART.x, CHART.z, CHART.size, CHART.size);
  // A wide view shows more than can be explored. The clouds go on there.
  for (const [i, j] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const)
    ctx.drawImage(sky, CHART.x + i * CHART.size, CHART.z + j * CHART.size, CHART.size, CHART.size);
}

function newCanvas(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}
