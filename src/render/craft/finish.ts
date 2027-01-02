import {
  Color,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  type MeshLambertMaterial,
  Raycaster,
  TorusGeometry,
  Vector3,
} from 'three';
import { itemInfo, type FinishId, type ItemId, type WoodId } from '../../core/data';
import { bake, build, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';
import { clamp, lerp } from '../../core/math';
import { palette } from '../palette';
import { block, shapes, type Triple } from './block';
import { itemModel } from './gear';

/** What an order is made of, for who looks at it. */
export interface OrderLook {
  wood: WoodId;
  finish: FinishId;
}
/** What part of a tool is its handle, from below. The smith puts that on at the end. */
export const HANDLE: Partial<Record<string, number>> = { sword: 0.2, axe: 0.55, pick: 0.62, hoe: 0.66 };

const ring = new TorusGeometry(1, 0.34, 6, 14);
const ray = new Raycaster();
const from = new Vector3();
const TO = { front: new Vector3(0, 0, -1), back: new Vector3(0, 0, 1) };
const both = new MeshBasicMaterial({ side: DoubleSide });

/** A place on the metal, seen from the flat side: its middle, how wide it is there, and the face in front and behind. */
interface Place {
  x: number;
  y: number;
  wide: number;
  front: number;
  back: number;
}

/** A tool with a handle of the chosen wood and the last touch of the smith. It is made like the tool itself. */
export function orderModel(models: Models, id: ItemId, { wood, finish }: OrderLook): Group {
  const { slot } = itemInfo(id);
  const parts = bake(itemModel(models, id));
  const g = new Group();
  const extent = measure(parts);
  const cut = extent.low + (extent.high - extent.low) * HANDLE[slot]!;
  // Wood runs on into the head of everything but a sword. The metal of a hoe has the colors of its own paint.
  const stick =
    slot === 'sword' ? cut : slot === 'hoe' ? lerp(extent.low, extent.high, 0.87) : extent.high + 1;
  const probe = parts.map(([shape]) => new Mesh(shape, both));
  const at = (x: number, y: number, way: keyof typeof TO) => {
    from.set(x, y, way === 'front' ? 9 : -9);
    ray.set(from, TO[way]);
    return ray.intersectObjects(probe, false)[0]?.point.z;
  };
  /** The middle of the metal on a line across it, or along it for a head that lies across its handle. */
  const find = (k: number): Place | null => {
    const isBlade = slot === 'sword';
    const [a, b] = isBlade ? [extent.left, extent.right] : [cut, extent.high];
    const fixed = isBlade ? cut + (extent.high - cut) * k : extent.left + (extent.right - extent.left) * k;
    const hits: number[] = [];
    for (let i = 0; i <= 40; i++) {
      const along = a + ((b - a) * i) / 40;
      if (at(isBlade ? along : fixed, isBlade ? fixed : along, 'front') !== undefined) hits.push(along);
    }
    if (!hits.length) return null;
    const [first, last] = [hits[0]!, hits.at(-1)!];
    const middle = (first + last) / 2;
    const [x, y] = isBlade ? [middle, fixed] : [fixed, middle];
    const [front, back] = [at(x, y, 'front'), at(x, y, 'back')];
    return front === undefined || back === undefined ? null : { x, y, wide: last - first, front, back };
  };
  /** The same thing on both sides, flat on the metal. */
  const onBoth = (
    place: Place | null,
    color: string,
    size: Triple,
    more: { turn?: number; ball?: true } = {},
  ) => {
    if (!place) return;
    for (const z of [place.front, place.back])
      block(g, more.ball ? shapes.ball : shapes.box, {
        color,
        at: [place.x, place.y, z],
        size,
        turn: [0, 0, more.turn ?? 0],
        fade: 0,
      });
  };
  const { orders } = palette;
  const isBlade = slot === 'sword';
  // Ice covers the upper half of this one.
  const along = id === 'sword6' ? [0.12, 0.22, 0.32] : isBlade ? [0.34, 0.5, 0.66] : ALONG[slot]!;
  const flat = (long: number, wide: number): Triple => (isBlade ? [wide, long, 0.02] : [long, wide, 0.02]);
  switch (finish) {
    case 'grip': {
      const [low, high] = isBlade ? [0.42, 0.86] : [0.22, 0.56];
      for (let i = 0; i < 5; i++) {
        const y = extent.low + (cut - extent.low) * (low + ((high - low) * i) / 4);
        const wide = Math.max(0.05, width(parts, y));
        block(g, ring, {
          color: orders.grip[i % 2]!,
          at: [0, y, 0],
          size: [wide * 1.05, wide * 1.05, 0.11],
          turn: [Math.PI / 2 - 0.16, 0, 0],
        });
      }
      break;
    }
    case 'rivets':
      for (const k of along) onBoth(find(k), orders.rivet, [0.05, 0.05, 0.03], { ball: true });
      break;
    case 'hollow':
      for (const k of along) {
        const place = find(k);
        if (place)
          onBoth(
            place,
            id === 'sword7' ? orders.ember : orders.hollow,
            flat(isBlade ? 0.17 : 0.09, place.wide * 0.3),
          );
      }
      break;
    case 'inlay':
      for (const k of along) {
        const place = find(k);
        const size = Math.min(0.11, (place?.wide ?? 0) * 0.42);
        onBoth(place, orders.gold, [size, size, 0.03], { turn: Math.PI / 4 });
      }
      for (const k of along.slice(1).map((k, i) => (k + along[i]!) / 2))
        onBoth(find(k), orders.gold, flat(isBlade ? 0.14 : 0.07, 0.03));
      break;
    case 'runes':
      for (const [i, k] of along.entries()) {
        const place = find(k);
        if (!place) continue;
        const size = clamp(place.wide * 0.6, 0.085, 0.13);
        onBoth(place, orders.rune, [0.028, size, 0.025]);
        onBoth({ ...place, y: place.y + size * 0.2 }, orders.rune, [0.028, size * 0.62, 0.025], {
          turn: i % 2 ? 0.9 : -0.9,
        });
      }
      break;
    default:
  }
  const made = parts.map(
    ([shape, material]) => [shape, ordered(material, wood, finish, cut, stick, slot === 'hoe')] as const,
  );
  return build([...made, ...bake(g)]);
}
/** Where the head of a tool has something on it, from its left to its right. */
const ALONG: Partial<Record<string, readonly number[]>> = {
  axe: [0.45, 0.62, 0.8],
  pick: [0.25, 0.5, 0.75],
  hoe: [0.3, 0.5, 0.7],
};

function measure(parts: readonly Part[]) {
  const extent = { low: Infinity, high: -Infinity, left: Infinity, right: -Infinity };
  for (const [shape] of parts) {
    shape.computeBoundingBox();
    const { min, max } = shape.boundingBox!;
    extent.low = Math.min(extent.low, min.y);
    extent.high = Math.max(extent.high, max.y);
    extent.left = Math.min(extent.left, min.x);
    extent.right = Math.max(extent.right, max.x);
  }
  return extent;
}
/** How thick the handle is at some height, from the shape that is there. */
function width(parts: readonly Part[], y: number): number {
  const probe = parts.map(([shape]) => new Mesh(shape, both));
  ray.set(from.set(0, y, 9), TO.front);
  return Math.abs(ray.intersectObjects(probe, false)[0]?.point.z ?? 0.05) + 0.012;
}
const madeOf = new Map<string, MeshLambertMaterial>();
/** The same material with a handle of another wood below some height, and lighter metal above it when it was polished. */
function ordered(
  source: Material,
  wood: WoodId,
  finish: FinishId,
  cut: number,
  stick: number,
  isHoe: boolean,
): MeshLambertMaterial {
  const key = [source.uuid, wood, finish === 'polish', cut.toFixed(2), stick.toFixed(2), isHoe].join();
  const known = madeOf.get(key);
  if (known) return known;
  const material = (source as MeshLambertMaterial).clone();
  const uniforms = {
    cut: { value: cut },
    stick: { value: stick },
    thick: { value: isHoe ? 0.13 : 9 },
    wood: { value: new Color(palette.orders.woods[wood]) },
    polish: { value: finish === 'polish' ? 0.38 : 0 },
  };
  material.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    // What a tint left alone was never metal (`tintGrey` in models.ts).
    const isTinted = shader.fragmentShader.includes('float is =');
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 place;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nplace = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 place;\nuniform float cut;\nuniform float stick;\nuniform float thick;\nuniform float polish;\nuniform vec3 wood;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 own = diffuseColor.rgb;
        bool isWood = place.y < stick && length(place.xz) < thick && own.r > own.b * 1.7 && own.r > own.g * 1.25${isTinted ? ' && is < 0.5' : ''};
        if (isWood) diffuseColor.rgb = wood * clamp(0.55 + 2.2 * own.g, 0.6, 1.1);
        else if (place.y > cut) diffuseColor.rgb = mix(own, vec3(1.0), polish);`,
      );
  };
  material.customProgramCacheKey = () => `${source.customProgramCacheKey()}order`;
  madeOf.set(key, material);
  return material;
}
