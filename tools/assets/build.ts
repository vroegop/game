/**
 * Turns the assets named in manifest.ts into small, web-ready GLB files in src/assets/models/
 * and writes src/assets/generated.ts, so that a wrong asset or clip name is a type error.
 */
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Animation, Document, Mesh, Node, Primitive, Transform } from '@gltf-transform/core';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  dedup,
  flatten,
  join,
  joinPrimitives,
  meshopt,
  mergeDocuments,
  prune,
  quantize,
  reorder,
  resample,
  simplify,
  textureCompress,
  unpartition,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { characterDetail, characters, kits, painted, rigs, simplified, wardrobes } from './manifest.ts';
import { requireSource, ROOT, SOURCE_DIR } from './source.ts';
import { wardrobe } from './wardrobe.ts';

const OUT = path.join(ROOT, 'src/assets/models');
/** KayKit atlases are flat color ramps. 512 px is indistinguishable from the 1024 px source on a phone. */
const TEXTURE_SIZE = 512;

requireSource();
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const read = (file: string) => io.read(path.join(SOURCE_DIR, file));

/** KayKit splits a body into 6 to 13 skinned meshes. Merging them saves that many draw calls, twice with shadows. */
function mergeSkinnedMeshes(): Transform {
  return (doc: Document) => {
    const nodes = doc
      .getRoot()
      .listNodes()
      .filter((n) => n.getMesh() && n.getSkin());
    const skins = new Set(nodes.map((n) => n.getSkin()));
    const first = nodes[0];
    if (!first || skins.size !== 1) throw new Error(`Expected one skin, found ${skins.size}`);

    const byMaterial = new Map<unknown, Primitive[]>();
    for (const node of nodes) {
      for (const prim of (node.getMesh() as Mesh).listPrimitives()) {
        const key = prim.getMaterial();
        byMaterial.set(key, [...(byMaterial.get(key) ?? []), prim]);
      }
    }
    const merged = doc.createMesh('body');
    for (const prims of byMaterial.values()) {
      merged.addPrimitive(prims.length > 1 ? joinPrimitives(prims) : prims[0]!.clone());
    }
    first.setMesh(merged).setName('body');
    for (const node of nodes.slice(1)) node.dispose();
  };
}

/** Disposing an animation leaves its samplers alive, and they keep all their keyframe data in the file. */
function removeAnimation(animation: Animation): void {
  for (const part of [...animation.listChannels(), ...animation.listSamplers()]) part.dispose();
  animation.dispose();
}

/** Makes the file small. */
const packed = (): Transform[] => [meshopt({ encoder: MeshoptEncoder, level: 'medium' })];
/** The same, but every corner stays exactly where it is, so that parts of different meshes still meet. */
const packedInPlace = (): Transform[] => [
  reorder({ encoder: MeshoptEncoder, target: 'size' }),
  quantize({ pattern: /^(NORMAL|COLOR_0|JOINTS_0|WEIGHTS_0)$/ }),
  (doc) => {
    doc
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  },
];

async function write(
  doc: Document,
  name: string,
  extra: Transform[] = [],
  { size = TEXTURE_SIZE, pack = packed() } = {},
): Promise<string> {
  await doc.transform(
    ...extra,
    dedup(),
    prune({ keepLeaves: true }),
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      resize: [size, size],
      quality: 92,
    }),
    ...pack,
    unpartition(),
  );
  const file = `${name}.glb`;
  const bytes = await io.writeBinary(doc);
  await writeFile(path.join(OUT, file), bytes);
  console.log(`${file.padEnd(28)} ${(bytes.byteLength / 1024).toFixed(0).padStart(5)} KB`);
  return file;
}

async function buildCharacter(name: string, src: string): Promise<string> {
  const doc = await read(src);
  doc.getRoot().listAnimations().forEach(removeAnimation);
  const special = characterDetail[name];
  // Fewer triangles than usual also need more freedom to move the ones that stay.
  const detail = { ratio: special ?? characterDetail.usual, error: special ? 0.012 : 0.004 };
  return write(doc, `character-${name}`, [
    mergeSkinnedMeshes(),
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ...detail }),
  ]);
}

async function buildWardrobe(
  name: string,
  looks: Record<string, { file: string; parts: readonly string[] }>,
): Promise<string> {
  const open = async ({ file, parts }: { file: string; parts: readonly string[] }) => {
    const doc = await read(file);
    doc.getRoot().listAnimations().forEach(removeAnimation);
    return { doc, parts };
  };
  const all = await Promise.all(
    Object.entries(looks).map(async ([look, from]) => [look, await open(from)] as const),
  );
  const doc = await wardrobe(Object.fromEntries(all), {
    simplifier: MeshoptSimplifier,
    ratio: characterDetail.usual,
    error: 0.004,
  });
  // With their colors in the corners all looks share one material, and every part can be dyed by itself.
  await paint(doc);
  return write(doc, `wardrobe-${name}`, [weld()], { pack: packedInPlace() });
}

/** Collects clips from several files onto one mesh-less skeleton. */
async function buildRig(
  name: string,
  rig: { dir: string; clips: Record<string, string[]> },
): Promise<string> {
  const files = [...new Set(Object.values(rig.clips).map(([file]) => file!))];
  const base = await read(`${rig.dir}/${files[0]!}`);
  const bones = new Map<string, Node>();
  for (const node of base.getRoot().listNodes()) if (!node.getMesh()) bones.set(node.getName(), node);

  const wanted = new Map(Object.entries(rig.clips).map(([name, [file, clip]]) => [`${file}/${clip}`, name]));
  const tag = (doc: Document, file: string) => {
    for (const a of doc.getRoot().listAnimations()) {
      const name = wanted.get(`${file}/${a.getName()}`);
      wanted.delete(`${file}/${a.getName()}`);
      if (name) a.setName(name);
      else removeAnimation(a);
    }
  };
  tag(base, files[0]!);
  for (const file of files.slice(1)) {
    const doc = await read(`${rig.dir}/${file}`);
    tag(doc, file);
    mergeDocuments(base, doc);
  }
  if (wanted.size) throw new Error(`Clips not found in rig ${name}: ${[...wanted.keys()].join(', ')}`);

  const root = base.getRoot();
  for (const animation of root.listAnimations()) {
    for (const channel of animation.listChannels()) {
      const target = channel.getTargetNode()?.getName() ?? '';
      const bone = bones.get(target);
      if (bone) channel.setTargetNode(bone);
      else {
        channel.getSampler()?.dispose();
        channel.dispose();
      }
    }
  }
  const [scene, ...otherScenes] = root.listScenes();
  for (const other of otherScenes) other.dispose();
  root.setDefaultScene(scene!);
  for (const node of root.listNodes())
    if (node.getMesh() || ![...bones.values()].includes(node)) node.dispose();
  for (const item of [...root.listMeshes(), ...root.listSkins(), ...root.listMaterials()]) item.dispose();
  return write(base, `rig-${name}`, [resample()]);
}

/** Keeps one named part of a file, moved to the middle. */
function takePart(doc: Document, name: string): void {
  const nodes = doc.getRoot().listNodes();
  const part = nodes.find((n) => n.getName() === name);
  if (!part) throw new Error(`No part ${name}`);
  for (const node of nodes) if (node !== part) node.setMesh(null);
  part.setTranslation([0, 0, 0]);
}

/** Reads the color of every corner from the picture on the model, and leaves the picture out. */
async function paint(doc: Document): Promise<void> {
  const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const material = doc.createMaterial('paint');
  for (const prim of doc
    .getRoot()
    .listMeshes()
    .flatMap((mesh) => mesh.listPrimitives())) {
    const image = prim.getMaterial()?.getBaseColorTexture()?.getImage();
    const uv = prim.getAttribute('TEXCOORD_0');
    if (!image || !uv) throw new Error('Only a model with a picture can be painted');
    const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const at = (v: number, size: number) => Math.min(size - 1, Math.floor((v - Math.floor(v)) * size));
    const colors = new Float32Array(uv.getCount() * 3);
    for (let i = 0; i < uv.getCount(); i++) {
      const [u, v] = uv.getElement<[number, number]>(i, [0, 0]);
      const pixel = (at(v, info.height) * info.width + at(u, info.width)) * info.channels;
      for (let k = 0; k < 3; k++) colors[i * 3 + k] = linear(data[pixel + k]! / 255);
    }
    prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(colors));
    prim.setAttribute('TEXCOORD_0', null).setMaterial(material);
  }
}

async function buildKit(name: string, items: Record<string, string>): Promise<string> {
  let kit: Document | undefined;
  for (const [item, src] of Object.entries(items)) {
    const [file, part] = src.split('#') as [string, string?];
    const doc = await read(file);
    if (part) takePart(doc, part);
    await doc.transform(flatten(), join({ keepNamed: false }), weld());
    const ratio = simplified[item];
    // Painted models are the smallest, so they may lose more of their shape.
    const error = painted.has(item) ? 0.05 : 0.02;
    if (ratio) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error }));
    if (painted.has(item)) await paint(doc);
    const scene = doc.getRoot().listScenes()[0]!;
    const wrapper = doc.createNode(item);
    for (const child of scene.listChildren()) wrapper.addChild(child);
    scene.addChild(wrapper);
    if (kit) mergeDocuments(kit, doc);
    else kit = doc;
  }
  if (!kit) throw new Error(`Kit ${name} is empty`);
  const [main, ...rest] = kit.getRoot().listScenes();
  for (const scene of rest) {
    for (const child of scene.listChildren()) main!.addChild(child);
    scene.dispose();
  }
  kit.getRoot().setDefaultScene(main!);
  return write(kit, `kit-${name}`);
}

await mkdir(OUT, { recursive: true });
for (const file of await readdir(OUT)) if (file.endsWith('.glb')) await rm(path.join(OUT, file));

const files = {
  wardrobes: {} as Record<string, string>,
  characters: {} as Record<string, string>,
  rigs: {} as Record<string, string>,
  kits: {} as Record<string, string>,
};
for (const [name, src] of Object.entries(characters))
  files.characters[name] = await buildCharacter(name, src);
for (const [name, looks] of Object.entries(wardrobes))
  files.wardrobes[name] = await buildWardrobe(name, looks);
for (const [name, rig] of Object.entries(rigs)) files.rigs[name] = await buildRig(name, rig);
for (const [name, items] of Object.entries(kits)) files.kits[name] = await buildKit(name, items);

const imports: string[] = [];
const section = (group: Record<string, string>) =>
  Object.entries(group)
    .map(([name, file]) => {
      const id = file.replace('.glb', '').replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
      imports.push(`import ${id} from './models/${file}?url';`);
      return `  ${name}: ${id},`;
    })
    .join('\n');
const names = (group: Record<string, object>) =>
  Object.entries(group)
    .map(
      ([name, items]) =>
        `  ${name}: ${Object.keys(items)
          .map((k) => `'${k}'`)
          .join(' | ')};`,
    )
    .join('\n');

const wardrobeParts = Object.values(wardrobes)
  .flatMap((looks) =>
    Object.entries(looks).flatMap(([look, { parts }]) => parts.map((part) => `'${look}_${part}'`)),
  )
  .join(' | ');

const body = `export const characterUrls = {\n${section(files.characters)}\n} as const;

/** The parts of characters that the hero can wear, in any mix. */
export const wardrobeUrls = {\n${section(files.wardrobes)}\n} as const;

export const rigUrls = {\n${section(files.rigs)}\n} as const;

export const kitUrls = {\n${section(files.kits)}\n} as const;

export type CharacterId = keyof typeof characterUrls;
export type WardrobeId = keyof typeof wardrobeUrls;
/** A part of somebody in the wardrobe. */
export type WardrobePart = ${wardrobeParts};
export type RigId = keyof typeof rigUrls;
export type KitId = keyof typeof kitUrls;

export interface RigClips {\n${names(Object.fromEntries(Object.entries(rigs).map(([k, r]) => [k, r.clips])))}\n}

export interface KitItems {\n${names(kits)}\n}
`;
await writeFile(
  path.join(ROOT, 'src/assets/generated.ts'),
  `// Generated by tools/assets/build.ts. Do not edit: change tools/assets/manifest.ts instead.\n${imports.join('\n')}\n\n${body}`,
);
console.log('Wrote src/assets/generated.ts');
