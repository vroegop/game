/**
 * Cuts characters into the parts that the hero can wear, so every part can come from another one. All cuts are
 * where a limb is a plain tube of the same width on every character, so any two parts meet without a gap.
 */
import type { Document, Node, Primitive, Skin } from '@gltf-transform/core';
import { joinPrimitives, simplify, weld, weldPrimitive } from '@gltf-transform/functions';
import type { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

/** What each part is made of: meshes by the end of their name, and which side of a cut they are on. */
const PARTS = {
  face: [{ of: /_Head$/ }],
  helmet: [{ of: /_(BearHat|Helmet|HelmetVisor)$/ }],
  chest: [
    { of: /_Body$/, cut: 'waist', side: 1 },
    { of: /_Arm(Left|Right)$/, cut: 'elbow', side: -1, closed: true },
    { of: /_Cape$/ },
  ],
  gloves: [{ of: /_Arm(Left|Right)$/, cut: 'elbow', side: 1, closed: true }],
  legs: [
    { of: /_Body$/, cut: 'waist', side: -1, closed: true },
    { of: /_Leg(Left|Right)$/, cut: 'knee', side: 1 },
  ],
  boots: [{ of: /_Leg(Left|Right)$/, cut: 'knee', side: -1, closed: true }],
} satisfies Record<string, Piece[]>;
interface Piece {
  of: RegExp;
  cut?: keyof typeof CUTS;
  /** 1 keeps what is further from the middle of the body, or higher. */
  side?: 1 | -1;
  /** A lid on the cut, where somebody could look into the part. */
  closed?: boolean;
}
/** Where the cuts are, in paces, on a character with its arms wide. */
const CUTS = {
  waist: { far: ([, y]: Point) => y - 0.505 },
  elbow: { far: ([x]: Point) => Math.abs(x) - 0.5 },
  knee: { far: ([, y]: Point) => y - 0.3 },
} as const;

type Point = [number, number, number];
interface Corner {
  at: Point;
  normal: Point;
  uv: [number, number];
  /** How much each bone moves it. */
  bones: Map<string, number>;
}
type Triangle = [Corner, Corner, Corner];

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
function between(a: Corner, b: Corner, k: number): Corner {
  const bones = new Map<string, number>();
  for (const [bone, w] of a.bones) bones.set(bone, w * (1 - k));
  for (const [bone, w] of b.bones) bones.set(bone, (bones.get(bone) ?? 0) + w * k);
  const point = (p: Point, q: Point) => p.map((v, i) => mix(v, q[i]!, k)) as Point;
  return {
    at: point(a.at, b.at),
    normal: unit(point(a.normal, b.normal)),
    uv: [mix(a.uv[0], b.uv[0], k), mix(a.uv[1], b.uv[1], k)],
    bones,
  };
}
const unit = (p: Point): Point => {
  const length = Math.hypot(...p) || 1;
  return p.map((v) => v / length) as Point;
};
const moved = (m: readonly number[], [x, y, z]: Point, w: 0 | 1): Point =>
  [0, 1, 2].map((i) => m[i]! * x + m[4 + i]! * y + m[8 + i]! * z + m[12 + i]! * w) as Point;

/** The triangles of a mesh. One that hangs on a bone moves with that bone only, as the cape of the paladin does. */
function trianglesOf(node: Node): Triangle[] {
  const joints = node.getSkin()?.listJoints();
  const world = node.getWorldMatrix();
  const hangsOn = node.getParentNode()?.getName() ?? '';
  return node
    .getMesh()!
    .listPrimitives()
    .flatMap((prim) => {
      const read = (name: string, i: number) => prim.getAttribute(name)!.getElement(i, [] as number[]);
      const corner = (i: number): Corner => {
        const at = read('POSITION', i) as Point;
        const normal = read('NORMAL', i) as Point;
        const uv = read('TEXCOORD_0', i) as [number, number];
        if (!joints)
          return {
            at: moved(world, at, 1),
            normal: moved(world, normal, 0),
            uv,
            bones: new Map([[hangsOn, 1]]),
          };
        const weights = read('WEIGHTS_0', i);
        const bones = new Map<string, number>();
        read('JOINTS_0', i).forEach((joint, k) => {
          const name = joints[joint]!.getName();
          if (weights[k]) bones.set(name, (bones.get(name) ?? 0) + weights[k]);
        });
        return { at, normal, uv, bones };
      };
      const indices = prim.getIndices()!;
      const index = Array.from({ length: indices.getCount() }, (_, i) => indices.getScalar(i));
      const corners = Array.from({ length: prim.getAttribute('POSITION')!.getCount() }, (_, i) => corner(i));
      return Array.from(
        { length: index.length / 3 },
        (_, i) => [0, 1, 2].map((k) => corners[index[i * 3 + k]!]!) as Triangle,
      );
    });
}

/** Keeps one side of a cut. The new edge comes back too, for the lid. */
function cutOff(triangles: Triangle[], far: (p: Point) => number, side: 1 | -1) {
  const kept: Triangle[] = [];
  const edge: [Corner, Corner][] = [];
  for (const triangle of triangles) {
    const d = triangle.map(({ at }) => far(at) * side);
    const ring: Corner[] = [];
    const crossing: Corner[] = [];
    triangle.forEach((a, i) => {
      const j = (i + 1) % 3;
      const [b, from, to] = [triangle[j]!, d[i]!, d[j]!];
      if (from >= 0) ring.push(a);
      if (from >= 0 === to >= 0) return;
      // Always from the same end, so both parts get exactly the same corner.
      const flip = side < 0 === from >= 0;
      const on = flip ? between(b, a, to / (to - from)) : between(a, b, from / (from - to));
      ring.push(on);
      crossing.push(on);
    });
    for (let i = 2; i < ring.length; i++) kept.push([ring[0]!, ring[i - 1]!, ring[i]!]);
    if (crossing.length === 2) edge.push([crossing[0]!, crossing[1]!]);
  }
  return { kept, edge };
}

/** Closes a cut with a fan of triangles that look out of the part. */
function lid(edge: [Corner, Corner][], outward: Point): Triangle[] {
  const [first] = edge;
  if (!first) return [];
  const flat = ({ at, bones }: Corner): Corner => ({ at, bones, normal: outward, uv: first[0].uv });
  const corners = edge.flat();
  const middle = flat(first[0]);
  middle.at = [0, 1, 2].map((k) => corners.reduce((sum, c) => sum + c.at[k]!, 0) / corners.length) as Point;
  return edge.map(([a, b]) => {
    const [p, q] = [a, b].map(({ at }) => at.map((v, k) => v - middle.at[k]!) as Point) as [Point, Point];
    const looks =
      (p[1] * q[2] - p[2] * q[1]) * outward[0] +
      (p[2] * q[0] - p[0] * q[2]) * outward[1] +
      (p[0] * q[1] - p[1] * q[0]) * outward[2];
    return looks > 0 ? [middle, flat(a), flat(b)] : [middle, flat(b), flat(a)];
  });
}
function outOf(cut: keyof typeof CUTS, side: 1 | -1, edge: [Corner, Corner][]): Point {
  if (cut !== 'elbow') return [0, -side, 0];
  return [-side * Math.sign(edge[0]?.[0].at[0] ?? 1), 0, 0];
}

function primitiveOf(doc: Document, triangles: Triangle[], bones: string[]): Primitive {
  const corners = triangles.flat();
  const buffer = doc.getRoot().listBuffers()[0]!;
  const accessor = (
    type: 'VEC2' | 'VEC3' | 'VEC4',
    array: Float32Array<ArrayBuffer> | Uint8Array<ArrayBuffer>,
  ) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const floats = (pick: (c: Corner) => number[]) => new Float32Array(corners.flatMap(pick));
  // Four bones at most move a corner.
  const strongest = corners.map((c) => {
    const four = [...c.bones].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = four.reduce((n, [, w]) => n + w, 0);
    return Array.from({ length: 4 }, (_, i) => {
      const [bone, w] = four[i] ?? [bones[0]!, 0];
      return [bones.indexOf(bone), w / sum] as const;
    });
  });
  return doc
    .createPrimitive()
    .setAttribute(
      'POSITION',
      accessor(
        'VEC3',
        floats((c) => c.at),
      ),
    )
    .setAttribute(
      'NORMAL',
      accessor(
        'VEC3',
        floats((c) => c.normal),
      ),
    )
    .setAttribute(
      'TEXCOORD_0',
      accessor(
        'VEC2',
        floats((c) => c.uv),
      ),
    )
    .setAttribute('JOINTS_0', accessor('VEC4', new Uint8Array(strongest.flatMap((s) => s.map(([b]) => b)))))
    .setAttribute(
      'WEIGHTS_0',
      accessor('VEC4', new Float32Array(strongest.flatMap((s) => s.map(([, w]) => w)))),
    );
}

/** The skeleton, as numbers: characters may only share parts when these are the same. */
const restOf = (skin: Skin) => {
  const inverse = skin.getInverseBindMatrices()!;
  return new Map(
    skin.listJoints().map((joint, i) => [joint.getName(), inverse.getElement(i, [] as number[])]),
  );
};

export interface Look {
  doc: Document;
  /** Only the hero has a face. */
  parts: readonly string[];
}
/**
 * One file with a mesh for every part of every look, such as `knight_boots`, on the skeleton of the first. The
 * pictures of all looks lie side by side in one, and the last quarter is white for what is made in code.
 */
export async function wardrobe(
  looks: Record<string, Look>,
  { simplifier, ratio, error }: { simplifier: typeof MeshoptSimplifier; ratio: number; error: number },
): Promise<Document> {
  const names = Object.keys(looks);
  if (names.length > 3) throw new Error('There is room for three looks in the picture');
  const doc = looks[names[0]!]!.doc;
  const root = doc.getRoot();
  const skin = root.listSkins()[0]!;
  const bones = skin.listJoints().map((joint) => joint.getName());
  const rest = restOf(skin);

  const made: { name: string; triangles: Triangle[]; lids: Triangle[] }[] = [];
  for (const [i, look] of names.entries()) {
    const { doc: source, parts } = looks[look]!;
    for (const [bone, matrix] of restOf(source.getRoot().listSkins()[0]!))
      if (rest.get(bone)?.some((v, k) => Math.abs(v - matrix[k]!) > 1e-3) ?? true)
        throw new Error(`${look} has another skeleton: ${bone}`);
    const nodes = source
      .getRoot()
      .listNodes()
      .filter((node) => node.getMesh());
    for (const part of parts as (keyof typeof PARTS)[]) {
      const triangles: Triangle[] = [];
      const lids: Triangle[] = [];
      for (const { of, cut, side = 1, closed } of PARTS[part] as Piece[])
        for (const node of nodes.filter((n) => of.test(n.getName()))) {
          const all = trianglesOf(node);
          if (!cut) {
            triangles.push(...all);
            continue;
          }
          const { kept, edge } = cutOff(all, CUTS[cut].far, side);
          triangles.push(...kept);
          if (closed) lids.push(...lid(edge, outOf(cut, side, edge)));
        }
      if (!triangles.length) throw new Error(`${look} has no ${part}`);
      const quarter = ({ uv: [u, v], ...corner }: Corner): Corner => ({
        ...corner,
        uv: [(u + (i % 2)) / 2, (v + (i >> 1)) / 2],
      });
      const placed = (list: Triangle[]) => list.map((t) => t.map(quarter) as Triangle);
      made.push({ name: `${look}_${part}`, triangles: placed(triangles), lids: placed(lids) });
    }
  }

  const QUARTER = 512;
  const pictures = await Promise.all(
    names.map(async (look, i) => ({
      input: await sharp(looks[look]!.doc.getRoot().listMaterials()[0]!.getBaseColorTexture()!.getImage()!)
        .resize(QUARTER, QUARTER)
        .removeAlpha()
        .png()
        .toBuffer(),
      left: (i % 2) * QUARTER,
      top: (i >> 1) * QUARTER,
    })),
  );
  const picture = await sharp({
    create: { width: 2 * QUARTER, height: 2 * QUARTER, channels: 3, background: '#ffffff' },
  })
    .composite(pictures)
    .png()
    .toBuffer();

  // The body it came with makes room for the parts.
  const parent = root
    .listNodes()
    .find((node) => node.getMesh())!
    .getParentNode();
  for (const node of root.listNodes()) if (node.getMesh()) node.dispose();
  for (const old of [...root.listMeshes(), ...root.listMaterials(), ...root.listTextures()]) old.dispose();
  const texture = doc.createTexture('wardrobe').setImage(new Uint8Array(picture)).setMimeType('image/png');
  const material = doc.createMaterial('wardrobe').setBaseColorTexture(texture).setMetallicFactor(0);
  const meshes = made.map(({ name, triangles }) => {
    const mesh = doc.createMesh(name).addPrimitive(primitiveOf(doc, triangles, bones).setMaterial(material));
    const node = doc.createNode(name).setMesh(mesh).setSkin(skin);
    if (parent) parent.addChild(node);
    else root.listScenes()[0]!.addChild(node);
    return mesh;
  });
  // The edges of a cut stay as they are, so that the parts of different looks still meet.
  await doc.transform(weld(), simplify({ simplifier, ratio, error, lockBorder: true }));
  for (const [i, { lids }] of made.entries()) {
    if (!lids.length) continue;
    const [prim] = meshes[i]!.listPrimitives();
    const top = primitiveOf(doc, lids, bones).setMaterial(material);
    weldPrimitive(top);
    const joined = joinPrimitives([prim!, top]);
    meshes[i]!.removePrimitive(prim!).addPrimitive(joined);
  }
  await doc.transform(weld());
  return doc;
}
