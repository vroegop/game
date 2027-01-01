import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  type Material,
  DoubleSide,
  type MeshLambertMaterial,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng } from '../../core/rng';
import { finer } from '../engine/finer';
import { fineReach } from '../engine/flock';
import { loosePieces, type Part } from '../engine/geometry';
import { copyMaterial } from '../engine/models';
import { shadeAlone } from '../engine/shade';

/** Most leaves begin to draw back at this part of the way to where only the ones are left that stay. */
const FULL = 0.57;
/** One in so many leaves stays however far away, and grows by this part to make up for the others. */
const STAYS = { one: 8, grows: 0.45 };

export interface Leafing {
  /** Leaves in a square of one by one pace. */
  many: number;
  /** How long and how wide (half, next to its length) a leaf is. */
  long: readonly [least: number, most: number];
  half: number;
  /** How much they hang down instead of standing out. */
  hangs: number;
}

/** What color a model has somewhere on it, for models with a picture too. */
function colorsOf(geometry: BufferGeometry, material: Material): (corner: number) => Color {
  const own = geometry.getAttribute('color');
  const color = new Color();
  const { map } = material as MeshLambertMaterial;
  if (own && !map) return (i) => color.fromBufferAttribute(own, i);
  if (!map) return () => color;
  let pixels = pictures.get(map.uuid);
  if (!pixels) {
    const image = map.image as HTMLImageElement;
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.width, image.height];
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(image, 0, 0);
    pixels = context.getImageData(0, 0, image.width, image.height);
    pictures.set(map.uuid, pixels);
  }
  const { data, width, height } = pixels;
  const uv = geometry.getAttribute('uv');
  const wrap = (v: number, size: number) => Math.min(size - 1, Math.floor((v - Math.floor(v)) * size));
  const spot = new Vector2();
  map.updateMatrix();
  return (i) => {
    map.transformUv(spot.fromBufferAttribute(uv as BufferAttribute, i));
    const at = (wrap(spot.y, height) * width + wrap(spot.x, width)) * 4;
    return color.setRGB(data[at]! / 255, data[at + 1]! / 255, data[at + 2]! / 255, 'srgb');
  };
}
const pictures = new Map<string, ImageData>();

/** Wood and stone, told apart as `engine/detail.ts` does. Everything else on a plant is leaves, in whatever color. */
function isBare({ r, g, b }: Color): boolean {
  if (g - Math.max(r, b) > 0.015) return false;
  // Berries.
  if (r > g * 3.3) return true;
  const isGolden = (g > r * 0.34 && b < r * 0.15) || b < r * 0.035;
  return r - b > 0.03 ? g >= b && !isGolden : g < 0.5;
}

/**
 * A plant as somebody sees it who stands next to it: rounder, with leaves that stand out from it, so that its edge
 * is not a line. `parts` is how it looks from above. The leaves grow out as the eyes come closer.
 */
function leafy(parts: readonly Part[], leafing: Leafing): Part[] {
  return parts.map(([source, material]) => [grown(source, material, leafing), growing(material)]);
}
/** The same plant from further on: as it is from above, with the leaves that stay, so that nothing jumps in between. */
function leafyFar(parts: readonly Part[], leafing: Leafing): Part[] {
  return parts.map(([source, material]) => [grown(source, material, leafing, true), growing(material)]);
}
/** Both, as options for a flock. */
export const withLeaves = (parts: readonly Part[], leafing: Leafing) => ({
  fine: () => leafy(parts, leafing),
  beyond: () => leafyFar(parts, leafing),
});
/** Which corners belong to leaves. What hangs together is all leaves or all wood, whatever the shade makes of it. */
function pieces(source: BufferGeometry, material: Material) {
  const all = loosePieces([[source, material]]).map(({ part: [geometry] }) => {
    const read = colorsOf(geometry, material);
    const { count } = geometry.getAttribute('position');
    let bare = 0;
    for (let i = 0; i < count; i++) if (isBare(read(i))) bare++;
    return { geometry, isLeaf: bare * 2 < count };
  });
  return all;
}

function grown(
  source: BufferGeometry,
  material: Material,
  { many, long, half, hangs }: Leafing,
  isFar = false,
): BufferGeometry {
  // Leaves hide the corners of what they grow on. Wood shows them.
  const shape = mergeGeometries(
    pieces(source, material).map(({ geometry, isLeaf }) => {
      const piece = isLeaf || isFar ? geometry : finer(geometry);
      const { count } = piece.getAttribute('position');
      return piece.setAttribute(
        'leafy',
        new BufferAttribute(new Float32Array(count).fill(isLeaf ? 1 : 0), 1),
      );
    }),
  );
  const isLeafy = shape.getAttribute('leafy');
  const isLeaf = (corner: number) => isLeafy.getX(corner) > 0;
  const names = Object.keys(shape.attributes);
  const sizes = names.map((name) => shape.getAttribute(name).itemSize);
  const added: number[][] = names.map(() => []);
  const outs: number[] = [];
  const index: number[] = [];
  const rng = new Rng(9);
  const position = shape.getAttribute('position');
  const normal = shape.getAttribute('normal');
  const { array } = shape.index!;
  const at = [new Vector3(), new Vector3(), new Vector3()] as const;
  const [foot, out, way, aside, face, sum] = Array.from({ length: 6 }, () => new Vector3()) as [
    Vector3,
    Vector3,
    Vector3,
    Vector3,
    Vector3,
    Vector3,
  ];
  // Every leaf takes the color of some other place on the plant, so they differ as much as the plant does.
  const green: number[] = [];
  for (let i = 0; i < position.count; i++) if (isLeaf(i)) green.push(i);
  let count = position.count;
  let due = rng.next();
  let grew = 0;
  let stays = false;
  const corner = (spot: Vector3, looks: Vector3, like: number, tone: number) => {
    names.forEach((name, n) => {
      const values = added[n]!;
      if (name === 'position') values.push(spot.x, spot.y, spot.z);
      else if (name === 'normal') values.push(looks.x, looks.y, looks.z);
      else if (name === 'leafy') values.push(stays ? 2 : 1);
      else {
        const from = shape.getAttribute(name);
        for (let k = 0; k < sizes[n]!; k++)
          values.push(from.getComponent(like, k) * (name === 'color' ? tone : 1));
      }
    });
    outs.push(spot.x - foot.x, spot.y - foot.y, spot.z - foot.z);
    return count++;
  };
  for (let i = 0; green.length && i < array.length; i += 3) {
    const corners = [array[i]!, array[i + 1]!, array[i + 2]!] as const;
    if (!isLeaf(corners[0])) continue;
    corners.forEach((c, k) => at[k]!.fromBufferAttribute(position, c));
    const area = way.copy(at[1]).sub(at[0]).cross(aside.copy(at[2]).sub(at[0])).length() / 2;
    for (due += area * many; due >= 1; due--) {
      let [u, v] = [rng.next(), rng.next()];
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const w = 1 - u - v;
      foot.set(0, 0, 0);
      out.set(0, 0, 0);
      corners.forEach((c, k) => {
        const share = [w, u, v][k]!;
        foot.addScaledVector(at[k]!, share);
        out.addScaledVector(sum.fromBufferAttribute(normal, c), share);
      });
      out.normalize();
      const size = rng.range(...long);
      // Away from the plant, a little to any side, and down.
      way.set(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1));
      way.addScaledVector(out, -way.dot(out)).multiplyScalar(0.75);
      way.addScaledVector(out, 0.62);
      way.y -= hangs;
      way.normalize();
      aside.crossVectors(way, out).normalize();
      face.crossVectors(aside, way).normalize();
      if (face.dot(out) < 0) face.negate();
      // It starts inside, so that no foot shows.
      foot.addScaledVector(out, -0.03);
      // The light of the plant, with some of its own.
      const looks = out.clone().multiplyScalar(0.72).addScaledVector(face, 0.5).normalize();
      const like = rng.pick(green);
      const tone = rng.range(0.9, 1.18);
      const point = (along: number, to: number, drop: number) =>
        foot
          .clone()
          .addScaledVector(way, along * size)
          .addScaledVector(aside, to * half * size)
          .addScaledVector(face, -drop * size);
      const tilted = (to: number) =>
        looks
          .clone()
          .addScaledVector(aside, to * 0.5)
          .normalize();
      // Both shapes throw the same dice, so they have the same leaves at the same places.
      stays = grew++ % STAYS.one === 0;
      if (isFar && !stays) continue;
      const a = corner(point(0, 0, 0), looks, like, tone * 0.8);
      const b = corner(point(0.48, -1, 0.02), tilted(-1), like, tone);
      const c = corner(point(0.48, 1, 0.02), tilted(1), like, tone);
      const d = corner(point(1, 0, 0.14), looks, like, tone * 1.12);
      index.push(a, b, d, a, d, c);
    }
  }
  const before = position.count;
  names.forEach((name, n) => {
    const from = shape.getAttribute(name).array;
    const values = new Float32Array(from.length + added[n]!.length);
    values.set(from);
    values.set(added[n]!, from.length);
    shape.setAttribute(name, new BufferAttribute(values, sizes[n]!));
  });
  const grows = new Float32Array(count * 3);
  grows.set(outs, before * 3);
  shape.setAttribute('sprout', new BufferAttribute(grows, 3));
  shape.setIndex([...Array.from(array), ...index]);
  // From there on nothing throws a shadow.
  return isFar ? shape : withShade(shape, source);
}
const INSIDE = 0.05;
/** Nobody sees leaves in a shadow, so the plain shape throws it. */
function withShade(shape: BufferGeometry, source: BufferGeometry): BufferGeometry {
  const shade = plainOf(shadeAlone(source) ?? source.clone());
  const { count } = shade.getAttribute('position');
  // A little inside, or the rounder shape would be half in the shadow of its own edges.
  const [position, normal] = [shade.getAttribute('position'), shade.getAttribute('normal')];
  const [at, out] = [new Vector3(), new Vector3()];
  for (let i = 0; i < count; i++) {
    at.fromBufferAttribute(position, i).addScaledVector(out.fromBufferAttribute(normal, i), -INSIDE);
    position.setXYZ(i, at.x, at.y, at.z);
  }
  shade.setAttribute('leafy', new BufferAttribute(new Float32Array(count), 1));
  shade.setAttribute('sprout', new BufferAttribute(new Float32Array(count * 3), 3));
  const both = mergeGeometries([shape, shade]);
  const from = shape.index!.count;
  both.userData.shade = { from, count: shade.index!.count };
  both.setDrawRange(0, from);
  shape.computeBoundingSphere();
  both.boundingSphere = shape.boundingSphere;
  return both;
}
/** Merging takes numbers of one kind only. */
function plainOf(geometry: BufferGeometry): BufferGeometry {
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const { itemSize, count } = attribute;
    const values = new Float32Array(count * itemSize);
    for (let i = 0; i < count; i++)
      for (let k = 0; k < itemSize; k++) values[i * itemSize + k] = attribute.getComponent(i, k);
    geometry.setAttribute(name, new BufferAttribute(values, itemSize));
  }
  return geometry;
}

const materials = new WeakMap<Material, Material>();
/** The same material, whose leaves draw back into the plant further away. */
function growing(source: Material): Material {
  const known = materials.get(source);
  if (known) return known;
  const material = copyMaterial(source);
  // A leaf has two sides, and both are as bright as the plant there.
  material.side = DoubleSide;
  material.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile(shader, renderer);
    shader.uniforms.uLeafy = fineReach;
    shader.vertexShader = `uniform float uLeafy;\nattribute vec3 sprout;\nattribute float leafy;\n${shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      // Right before the eyes a leaf would hide half of the world.
      float beside = distance((modelMatrix * instanceMatrix * vec4(position, 1.)).xyz, cameraPosition);
      transformed -= sprout * (1. - smoothstep(.5, 2.2, beside));
      float draws = step(2.2, beside) * smoothstep(uLeafy * ${FULL}, uLeafy, distance((modelMatrix * instanceMatrix[3]).xz, cameraPosition.xz));
      transformed += sprout * draws * (leafy > 1.5 ? ${STAYS.grows} : -1.);`,
    )}`;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n vGrain = 1. + min(leafy, 1.);',
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal = normalize(vNormal);',
    );
  };
  material.customProgramCacheKey = () => `leafy${source.customProgramCacheKey()}`;
  materials.set(source, material);
  return material;
}
