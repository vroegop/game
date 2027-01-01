/**
 * Makes the animals ready for the game: `npm run assets:animals -- <glTF folder of the pack>`. Writes one file each
 * in src/assets/animals. `animals.ts` says which, and where the pack comes from.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NodeIO, type Document, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { Euler, IcosahedronGeometry, MathUtils, Matrix4, Quaternion, Ray, Vector3 } from 'three';
import { ROOT } from '../assets/source.ts';
import { ANIMALS, REGIONS, type Animal, type Point, type Region, type Round } from './animals.ts';
import { hatch, HEN } from './hen.ts';

/** Faces that meet at a sharper angle than this keep an edge between them. The rest is smooth, as in KayKit. */
const CREASE = Math.cos(MathUtils.degToRad(52));
/** Part of the triangles that stays. */
const DETAIL = 0.62;
/** A corner is deep inside something when it is within this part of its size. */
const DEEP = 0.9;
const SIDES = ['L', 'R'];

interface Corner {
  at: Vector3;
  /** Share of every joint. */
  hangs: Map<number, number>;
}
interface Face {
  corners: [number, number, number];
  region: Region;
}
interface Shape {
  corners: Corner[];
  faces: Face[];
}

/** The model as corners that faces share, whatever material they have. */
function read(doc: Document, animal: Animal): Shape {
  const corners: Corner[] = [];
  const faces: Face[] = [];
  const known = new Map<string, number>();
  for (const prim of doc.getRoot().listMeshes()[0]!.listPrimitives()) {
    const region = animal.regions[prim.getMaterial()!.getName()];
    if (!region) throw new Error(`No region for ${prim.getMaterial()!.getName()}`);
    const [position, joints, weights] = ['POSITION', 'JOINTS_0', 'WEIGHTS_0'].map((id) =>
      prim.getAttribute(id)!,
    );
    const own = Array.from({ length: position!.getCount() }, (_, i) => {
      const at = new Vector3().fromArray(position!.getElement(i, []));
      const key = at
        .toArray()
        .map((v) => v.toFixed(3))
        .join();
      let index = known.get(key);
      if (index === undefined) {
        const share: number[] = weights!.getElement(i, []);
        const hangs = new Map<number, number>();
        joints!.getElement(i, []).forEach((joint, k) => {
          if (share[k]) hangs.set(joint, (hangs.get(joint) ?? 0) + share[k]);
        });
        index = corners.push({ at, hangs }) - 1;
        known.set(key, index);
      }
      return index;
    });
    const indices = prim.getIndices()!;
    for (let i = 0; i < indices.getCount(); i += 3) {
      const face = [0, 1, 2].map((k) => own[indices.getScalar(i + k)]!) as Face['corners'];
      if (new Set(face).size === 3) faces.push({ corners: face, region });
    }
  }
  return { corners, faces };
}

function between(a: Corner, b: Corner, k: number): Corner {
  const hangs = new Map<number, number>();
  for (const [corner, share] of [
    [a, 1 - k],
    [b, k],
  ] as const)
    for (const [joint, weight] of corner.hangs) hangs.set(joint, (hangs.get(joint) ?? 0) + weight * share);
  return { at: a.at.clone().lerp(b.at, k), hangs };
}

/** Cuts the coat along the edge of a round spot, so that the edge is clean, and colors what is inside. */
function spot(
  { corners, faces }: Shape,
  { at, reach, region = 'patch' }: NonNullable<Animal['patches']>[number],
): Face[] {
  const middle = new Vector3(...at);
  const size = new Vector3(...reach);
  const depth = corners.map((c) => {
    const d = c.at.clone().sub(middle).divide(size).length() - 1;
    // Never cuts off a sliver.
    return Math.abs(d) < 0.06 ? 0 : d;
  });
  const cuts = new Map<string, number>();
  const cut = (a: number, b: number) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    let index = cuts.get(key);
    if (index === undefined) {
      index = corners.push(between(corners[a]!, corners[b]!, depth[a]! / (depth[a]! - depth[b]!))) - 1;
      depth.push(0);
      cuts.set(key, index);
    }
    return index;
  };
  return faces.flatMap((face) => {
    if (face.region !== 'coat') return [face];
    const parts = [-1, 1].flatMap((side) => {
      const ring: number[] = [];
      face.corners.forEach((a, i) => {
        const b = face.corners[(i + 1) % 3]!;
        const [da, db] = [depth[a]! * side, depth[b]! * side];
        if (da >= 0) ring.push(a);
        if (da * db < 0) ring.push(cut(a, b));
      });
      if (ring.length < 3 || ring.every((c) => depth[c] === 0)) return [];
      return ring.slice(2).map((c, i) => ({
        corners: [ring[0]!, ring[i + 1]!, c] as Face['corners'],
        region: side < 0 ? region : ('coat' as const),
      }));
    });
    return parts.length ? parts : [face];
  });
}

function addRound(
  shape: Shape,
  { region, at, reach, turn = [0, 0, 0], taper = 0, detail }: Round,
  joint: number,
  isOpen: (at: Vector3) => boolean,
): void {
  const ball = new IcosahedronGeometry(1, detail ?? (reach[0] > 0.2 ? 2 : 1)).getAttribute('position');
  const turned = new Euler(...turn);
  const known = new Map<string, number>();
  const own = Array.from({ length: ball.count }, (_, i) => {
    const p = new Vector3().fromBufferAttribute(ball, i);
    const key = p
      .toArray()
      .map((v) => v.toFixed(3))
      .join();
    if (!known.has(key)) {
      const thin = 1 - (taper * (p.y + 1)) / 2;
      const place = p
        .multiply(new Vector3(reach[0] * thin, reach[1], reach[2] * thin))
        .applyEuler(turned)
        .add(new Vector3(...at));
      known.set(key, shape.corners.push({ at: place, hangs: new Map([[joint, 1]]) }) - 1);
    }
    return known.get(key)!;
  });
  for (let i = 0; i < own.length; i += 3) {
    const corners: Face['corners'] = [own[i]!, own[i + 1]!, own[i + 2]!];
    if (corners.some((c) => isOpen(shape.corners[c]!.at))) shape.faces.push({ corners, region });
  }
}

/** Leaves out what lies deep inside another round thing. Under wool everything stays, because wool gets thinner. */
function open(rounds: readonly Round[], own: Round): (at: Vector3) => boolean {
  const others = rounds.filter((o) => o !== own && !!o.wool === !!own.wool && !/eye|white/.test(o.region));
  const undo = others.map(({ at, turn = [0, 0, 0], reach }) => ({
    middle: new Vector3(...at),
    back: new Quaternion().setFromEuler(new Euler(...turn)).invert(),
    size: new Vector3(...reach).multiplyScalar(DEEP),
  }));
  return (at) =>
    !undo.some(
      ({ middle, back, size }) => at.clone().sub(middle).applyQuaternion(back).divide(size).length() < 1,
    );
}

/** Lays a small flat spot on the skin of each flank. Cutting it out would need a corner inside it, and those are far apart. */
function dot(shape: Shape, [y, z, size]: NonNullable<Animal['dots']>[number]): void {
  const faces = [...shape.faces];
  const hit = new Vector3();
  for (const side of [1, -1]) {
    const ray = new Ray(new Vector3(side * 9, y, z), new Vector3(-side, 0, 0));
    let best: { at: Vector3; normal: Vector3; hangs: Corner['hangs'] } | null = null;
    for (const { corners } of faces) {
      const [a, b, c] = corners.map((i) => shape.corners[i]!) as [Corner, Corner, Corner];
      if (!ray.intersectTriangle(a.at, b.at, c.at, true, hit)) continue;
      if (best && Math.abs(best.at.x) > Math.abs(hit.x)) continue;
      const near = [a, b, c].sort((p, q) => p.at.distanceTo(hit) - q.at.distanceTo(hit))[0]!;
      const normal = b.at.clone().sub(a.at).cross(c.at.clone().sub(a.at)).normalize();
      best = { at: hit.clone(), normal, hangs: near.hangs };
    }
    if (!best) throw new Error(`No skin for a dot at ${y}, ${z}`);
    const { at, normal, hangs } = best;
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal);
    const ring = Array.from({ length: 7 }, (_, i) => {
      const angle = (i / 7) * Math.PI * 2;
      const place = new Vector3(Math.cos(angle) * size, Math.sin(angle) * size, 0.012);
      return shape.corners.push({ at: place.applyQuaternion(turn).add(at), hangs }) - 1;
    });
    const middle = shape.corners.push({ at: at.clone().addScaledVector(normal, 0.05), hangs }) - 1;
    ring.forEach((corner, i) =>
      shape.faces.push({ corners: [middle, corner, ring[(i + 1) % ring.length]!], region: 'patch' }),
    );
  }
}

/** Adds a part that is no skin of its own. Its corners go out a little, because thin things look poor from high up. */
function hang(
  shape: Shape,
  doc: Document,
  { mesh, region, thick }: NonNullable<Animal['hung']>,
  joint: number,
  toBody: Matrix4,
): void {
  const node = doc
    .getRoot()
    .listNodes()
    .find((one) => one.getName() === mesh)!;
  const place = new Matrix4()
    .compose(
      new Vector3(...node.getTranslation()),
      new Quaternion(...node.getRotation()),
      new Vector3(...node.getScale()),
    )
    .premultiply(toBody);
  const first = shape.corners.length;
  const own: Shape = { corners: shape.corners, faces: [] };
  const known = new Map<string, number>();
  for (const prim of node.getMesh()!.listPrimitives()) {
    const position = prim.getAttribute('POSITION')!;
    const index = Array.from({ length: position.getCount() }, (_, i) => {
      const at = new Vector3().fromArray(position.getElement(i, [])).applyMatrix4(place);
      const key = at
        .toArray()
        .map((v) => v.toFixed(3))
        .join();
      if (!known.has(key)) known.set(key, own.corners.push({ at, hangs: new Map([[joint, 1]]) }) - 1);
      return known.get(key)!;
    });
    const indices = prim.getIndices()!;
    for (let i = 0; i < indices.getCount(); i += 3) {
      const corners = [0, 1, 2].map((k) => index[indices.getScalar(i + k)]!) as Face['corners'];
      if (new Set(corners).size === 3) own.faces.push({ corners, region });
    }
  }
  const out = new Map<number, Vector3>();
  for (const { corners } of own.faces) {
    const [p, q, r] = corners.map((c) => own.corners[c]!.at) as [Vector3, Vector3, Vector3];
    const normal = q.clone().sub(p).cross(r.clone().sub(p));
    for (const c of corners) out.set(c, (out.get(c) ?? new Vector3()).add(normal));
  }
  for (let c = first; c < own.corners.length; c++)
    own.corners[c]!.at.addScaledVector(out.get(c)?.normalize() ?? new Vector3(), thick);
  shape.faces.push(...own.faces);
  node.dispose();
}

/** Smooth normals with edges where faces meet at a sharp angle, and a lighter top as KayKit has. */
function finish({ corners, faces }: Shape) {
  const normals = faces.map(({ corners: [a, b, c] }) => {
    const [p, q, r] = [corners[a]!.at, corners[b]!.at, corners[c]!.at];
    return q.clone().sub(p).cross(r.clone().sub(p));
  });
  const units = normals.map((n) => n.clone().normalize());
  const around = new Map<number, number[]>();
  faces.forEach(({ corners: own }, f) => own.forEach((c) => around.set(c, [...(around.get(c) ?? []), f])));
  const top = Math.max(...corners.map(({ at }) => at.y));
  const out = { position: [], normal: [], color: [], joints: [], weights: [], indices: [] } as Record<
    string,
    number[]
  >;
  const known = new Map<string, number>();
  faces.forEach(({ corners: own, region }, f) => {
    for (const c of own) {
      const normal = new Vector3();
      for (const other of around.get(c)!)
        if (units[other]!.dot(units[f]!) > CREASE) normal.add(normals[other]!);
      normal.normalize();
      const key = [c, region, ...normal.toArray().map((v) => v.toFixed(2))].join();
      let index = known.get(key);
      if (index === undefined) {
        const { at, hangs } = corners[c]!;
        index = out.position!.push(...at) / 3 - 1;
        out.normal!.push(...normal);
        const light = MathUtils.clamp(0.84 + 0.1 * normal.y + 0.12 * (at.y / top), 0, 1);
        out.color!.push(light * 255, REGIONS.indexOf(region) * 16, 0, 255);
        const four = [...hangs].sort((a, b) => b[1] - a[1]).slice(0, 4);
        const whole = four.reduce((sum, [, w]) => sum + w, 0);
        for (let i = 0; i < 4; i++) {
          out.joints!.push(four[i]?.[0] ?? 0);
          out.weights!.push((four[i]?.[1] ?? 0) / whole);
        }
        known.set(key, index);
      }
      out.indices!.push(index);
    }
  });
  return out;
}

/** Leaves out triangles that nobody misses, but never around the eyes or in small spots. */
function lighter(
  shape: Record<string, number[]>,
  detail = DETAIL,
  error = 0.01,
  keeps: readonly Region[] = [],
): Record<string, number[]> {
  const { position, normal, color, indices } = shape as Record<
    'position' | 'normal' | 'color' | 'indices',
    number[]
  >;
  const places = Array.from({ length: position.length / 3 }, (_, i) =>
    new Vector3().fromArray(position, i * 3),
  );
  /** This close to an eye everything stays. */
  const near = Math.max(...places.map(({ y }) => y)) * 0.06;
  const eyes = places.filter((_, i) => color[i * 4 + 1] === REGIONS.indexOf('eye') * 16);
  const [kept] = MeshoptSimplifier.simplifyWithAttributes(
    new Uint32Array(indices),
    new Float32Array(position),
    3,
    new Float32Array(normal),
    3,
    [0.3, 0.3, 0.3],
    new Uint8Array(
      places.map((p, i) => {
        const isKept = keeps.some((region) => color[i * 4 + 1] === REGIONS.indexOf(region) * 16);
        return isKept || eyes.some((eye) => eye.distanceTo(p) < near) ? 1 : 0;
      }),
    ),
    Math.floor((indices.length / 3) * detail) * 3,
    error,
  );
  const [remap, count] = MeshoptSimplifier.compactMesh(kept);
  const pick = (id: string, size: number) => {
    const out = new Array<number>(count * size);
    remap.forEach((to, from) => {
      if (to < count) for (let k = 0; k < size; k++) out[to * size + k] = shape[id]![from * size + k]!;
    });
    return out;
  };
  return {
    position: pick('position', 3),
    normal: pick('normal', 3),
    color: pick('color', 4),
    joints: pick('joints', 4),
    weights: pick('weights', 4),
    // Compacting already changed these.
    indices: [...kept],
  };
}

async function make(id: string, animal: Animal, folder: string): Promise<void> {
  const doc = animal === HEN ? hatch() : await new NodeIO().read(path.join(folder, animal.file));
  const root = doc.getRoot();
  const skin = root.listSkins()[0]!;
  const joints = skin.listJoints();
  const jointOf = (bone: string) => {
    const joint = joints.findIndex((node) => node.getName() === bone);
    if (joint < 0) throw new Error(`No bone ${bone} in ${animal.file}`);
    return joint;
  };
  /** A bone on top of another one, for the wool. */
  const woolOn = (bone: string, at: Point) => {
    const parent = joints[jointOf(bone)]!;
    const name = `Wool${bone}`;
    const known = joints.findIndex((node) => node.getName() === name);
    if (known >= 0) return known;
    const undo = new Matrix4().fromArray(inverses, jointOf(bone) * 16);
    const middle = new Vector3(...at).applyMatrix4(undo);
    const node = doc.createNode(name).setTranslation(middle.toArray());
    parent.addChild(node);
    skin.addJoint(node);
    inverses.push(...undo.premultiply(new Matrix4().makeTranslation(middle.negate())).elements);
    return joints.push(node) - 1;
  };
  const inverses = Array.from(skin.getInverseBindMatrices()!.getArray() as ArrayLike<number>);
  const shape = animal.bare ? { corners: [], faces: [] } : read(doc, animal);
  if (animal.hung) {
    const bone = jointOf(animal.hung.bone);
    hang(shape, doc, animal.hung, bone, new Matrix4().fromArray(inverses, bone * 16).invert());
  }
  for (const patch of animal.patches ?? []) shape.faces = spot(shape, patch);
  for (const one of animal.dots ?? []) dot(shape, one);
  if (animal.head) {
    const { bone, by } = animal.head;
    const head = jointOf(bone);
    const undo = new Matrix4().fromArray(skin.getInverseBindMatrices()!.getElement(head, []));
    const neck = new Vector3().setFromMatrixPosition(undo.invert());
    for (const { at, hangs } of shape.corners)
      at.sub(neck)
        .multiplyScalar(1 + (by - 1) * (hangs.get(head) ?? 0))
        .add(neck);
  }
  for (const extra of animal.extra ?? [])
    addRound(
      shape,
      extra,
      extra.wool ? woolOn(extra.bone, extra.wool) : jointOf(extra.bone),
      open(animal.bare ? animal.extra! : [], extra),
    );
  skin.getInverseBindMatrices()!.setArray(new Float32Array(inverses));

  // One mesh with one material, so one draw call.
  const done = lighter(finish(shape), animal.detail, animal.bare && 0.03, animal.dots && ['patch']);
  const buffer = root.listBuffers()[0]!;
  const add = (type: 'SCALAR' | 'VEC3' | 'VEC4', array: Float32Array | Uint16Array | Uint8Array) =>
    doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const mesh = root.listMeshes()[0]!.setName(id);
  for (const prim of mesh.listPrimitives()) prim.dispose();
  mesh.addPrimitive(
    doc
      .createPrimitive()
      .setMaterial(doc.createMaterial('paint'))
      .setAttribute('POSITION', add('VEC3', new Float32Array(done.position!)))
      .setAttribute('NORMAL', add('VEC3', new Float32Array(done.normal!)))
      // Red is how light a corner is, and green which region it belongs to. The game makes colors of it.
      .setAttribute('COLOR_0', add('VEC4', new Uint8Array(done.color!)).setNormalized(true))
      .setAttribute('JOINTS_0', add('VEC4', new Uint8Array(done.joints!)))
      .setAttribute('WEIGHTS_0', add('VEC4', new Float32Array(done.weights!)))
      .setIndices(add('SCALAR', new Uint16Array(done.indices!))),
  );

  // Bones that nothing hangs on only helped the animator.
  const used = new Set<Node>();
  done.joints!.forEach((joint, i) => {
    if (done.weights![i]) for (let n: Node | null = joints[joint]!; n; n = n.getParentNode()) used.add(n);
  });
  const names = new Map(Object.entries(animal.clips).map(([name, clip]) => [clip, name]));
  for (const clip of root.listAnimations()) {
    const name = names.get(clip.getName());
    names.delete(clip.getName());
    for (const channel of clip.listChannels()) {
      const node = channel.getTargetNode()!;
      const path = channel.getTargetPath();
      // Bones keep their length. Only what stands by itself moves.
      const isFree = node.getName() === 'Body' || /^(Back$|IK)/.test(node.getName());
      const moves = used.has(node) && (path === 'rotation' || (path === 'translation' && isFree));
      if (name && moves) continue;
      channel.getSampler()?.dispose();
      channel.dispose();
    }
    if (name) clip.setName(name);
    else clip.dispose();
  }
  if (names.size) throw new Error(`No clip ${[...names.keys()].join(', ')} in ${animal.file}`);

  // The game finds bones by name, and dots mean something else to Three.js.
  for (const node of root.listNodes())
    for (const side of SIDES) node.setName(node.getName().replace(`.${side}`, side));
  const stage = root.getDefaultScene() ?? root.listScenes()[0]!;
  const top = doc.createNode(id).setScale([animal.size, animal.size, animal.size]);
  for (const child of stage.listChildren()) top.addChild(child);
  stage.addChild(top);

  await doc.transform(
    resample({ tolerance: 0.002 }),
    dedup(),
    prune({ keepLeaves: true }),
    meshopt({ encoder: MeshoptEncoder, level: 'high' }),
    unpartition(),
  );
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const bytes = await io.writeBinary(doc);
  const out = path.join(ROOT, 'src/assets/animals');
  await mkdir(out, { recursive: true });
  await writeFile(path.join(out, `${id}.glb`), bytes);
  const [prim] = mesh.listPrimitives();
  const [corners, triangles] = [
    prim!.getAttribute('POSITION')!.getCount(),
    prim!.getIndices()!.getCount() / 3,
  ];
  console.log(
    `${id}.glb ${(bytes.byteLength / 1024).toFixed(0)} KB, ${triangles} triangles, ${corners} corners`,
  );
}

const [folder] = process.argv.slice(2);
if (!folder) throw new Error('Give the glTF folder of the pack. animals.ts says where it comes from');
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
for (const [id, animal] of Object.entries({ ...ANIMALS, hen: HEN })) await make(id, animal, folder);
