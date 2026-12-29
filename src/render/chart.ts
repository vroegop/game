import { CHART, CHART_CELLS } from '../core/home/explore';
import type { HomeSim } from '../core/home/home';
import { HOME_ISLAND, HOME_RIVER } from '../core/home/island';
import { regionAt } from '../core/home/layout';
import { clamp, type Vec2 } from '../core/math';
import { palette } from './palette';

/**
 * Draws the map of the world on a flat canvas. The map is turned like the camera, so up on the map is
 * up on the screen: a player who sees something above the hero can walk there with the stick up.
 */
const TURN = Math.PI / 4;
const COS = Math.cos(TURN);
/** The part of the world on the map, in paces from the middle to the edge. */
export const VIEW = { x: 30, z: -30, half: 119 } as const;

/** Where a place is on the map: from 0 to 1, from the left and from the top. */
export function onChart({ x, z }: Vec2): { left: number; top: number } {
  const [dx, dz] = [x - VIEW.x, z - VIEW.z];
  return {
    left: 0.5 + ((dx - dz) * COS) / (2 * VIEW.half),
    top: 0.5 + ((dx + dz) * COS) / (2 * VIEW.half),
  };
}
/** The turn of an arrow that points up when it is not turned. `heading` is as in the simulation. */
export const headingOnChart = (heading: number) => Math.PI * 1.25 - heading;

const INK = palette.chart.ink;
const REGION_PIXELS = 110;

export function drawChart(canvas: HTMLCanvasElement, home: HomeSim): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = canvas.width;
  const { chart } = palette;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = chart.sea;
  ctx.fillRect(0, 0, size, size);
  // From here on everything is drawn in paces.
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / (2 * VIEW.half), size / (2 * VIEW.half));
  ctx.rotate(TURN);
  ctx.translate(-VIEW.x, -VIEW.z);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  drawIsland(ctx);
  drawRiver(ctx);
  drawPlants(ctx, home);
  drawHouses(ctx, home);
  drawUnseen(ctx, home.explorer.seen);
}

function drawIsland(ctx: CanvasRenderingContext2D): void {
  const { chart } = palette;
  // Rings in the water, as on old maps.
  for (const [width, alpha] of [
    [13, 0.16],
    [7, 0.26],
  ] as const) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = chart.shallow;
    ctx.lineWidth = width * 2;
    ctx.stroke(outline(0));
  }
  ctx.globalAlpha = 1;
  const coast = outline(0);
  ctx.fillStyle = chart.sand;
  ctx.fill(coast);
  ctx.save();
  ctx.clip(outline(HOME_ISLAND.beach));
  const { x, z, radius } = HOME_ISLAND;
  const reach = radius * 1.3;
  ctx.drawImage(regions(), x - reach, z - reach, reach * 2, reach * 2);
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  ctx.stroke(coast);
}

/** The coast, or a line some paces inland. */
function outline(inland: number): Path2D {
  const path = new Path2D();
  const { x, z } = HOME_ISLAND;
  for (let i = 0; i < 360; i++) {
    const angle = (i / 180) * Math.PI;
    const d = HOME_ISLAND.coast(angle) - inland;
    path.lineTo(x + Math.cos(angle) * d, z + Math.sin(angle) * d);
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
  // Every tree casts a small shadow, so a forest reads as a forest.
  const { trees } = home.plants;
  const dots = (color: string, dx: number, dz: number, share: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const { x, z, size } of trees) {
      const r = 1.25 * size * share;
      ctx.moveTo(x + dx + r, z + dz);
      ctx.arc(x + dx, z + dz, r, 0, Math.PI * 2);
    }
    ctx.fill();
  };
  dots(chart.treeShade, 0.5, 0.5, 1.15);
  dots(chart.tree, 0, 0, 1);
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

function drawHouses(ctx: CanvasRenderingContext2D, home: HomeSim): void {
  ctx.fillStyle = palette.chart.roof;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.7;
  for (const { x, z, id } of home.pieces.list) {
    if (id !== 'floor') continue;
    ctx.fillRect(x - 1, z - 1, 2, 2);
  }
}

/** Blank paper over everything the player did not see yet, with a soft round border instead of squares. */
const FOG_DETAIL = 4;
const ease = (k: number) => k * k * (3 - 2 * k);
function drawUnseen(ctx: CanvasRenderingContext2D, seen: Uint8Array): void {
  const size = CHART_CELLS * FOG_DETAIL;
  const fog = newCanvas(size);
  const paint = fog.getContext('2d')!;
  paint.fillStyle = palette.chart.paper;
  paint.fillRect(0, 0, size, size);
  const image = paint.getImageData(0, 0, size, size);
  const cell = (i: number, j: number) =>
    i < 0 || j < 0 || i >= CHART_CELLS || j >= CHART_CELLS ? 0 : seen[j * CHART_CELLS + i]!;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [u, v] = [(x + 0.5) / FOG_DETAIL - 0.5, (y + 0.5) / FOG_DETAIL - 0.5];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const [a, b] = [ease(u - i), ease(v - j)];
      const top = cell(i, j) * (1 - a) + cell(i + 1, j) * a;
      const bottom = cell(i, j + 1) * (1 - a) + cell(i + 1, j + 1) * a;
      const clear = ease(clamp((top * (1 - b) + bottom * b - 0.45) / 0.45, 0, 1));
      image.data[(y * size + x) * 4 + 3] = 255 * (1 - clear);
    }
  paint.putImageData(image, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fog, CHART.x, CHART.z, CHART.size, CHART.size);
  // The map lies in a wider paper sea.
  ctx.fillStyle = palette.chart.paper;
  const far = 400;
  ctx.fillRect(CHART.x - far, CHART.z - far, CHART.size + 2 * far, far);
  ctx.fillRect(CHART.x - far, CHART.z + CHART.size, CHART.size + 2 * far, far);
  ctx.fillRect(CHART.x - far, CHART.z, far, CHART.size);
  ctx.fillRect(CHART.x + CHART.size, CHART.z, far, CHART.size);
}

function newCanvas(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}
