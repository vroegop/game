/** Prints a Markdown inventory of the extracted source. Used to write docs/ASSETS.md. */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { requireSource, SOURCE_DIR } from './source.ts';

interface Gltf {
  nodes?: { name?: string; translation?: number[] }[];
  meshes?: { primitives: { indices?: number; attributes: Record<string, number> }[] }[];
  accessors?: { count: number }[];
  skins?: unknown[];
  animations?: { name: string }[];
}

requireSource();
function parse(file: string): Gltf {
  const bytes = readFileSync(path.join(SOURCE_DIR, file));
  const json = file.endsWith('.glb') ? bytes.subarray(20, 20 + bytes.readUInt32LE(12)) : bytes;
  return JSON.parse(json.toString('utf8')) as Gltf;
}
const triangles = (g: Gltf) =>
  (g.meshes ?? [])
    .flatMap((m) => m.primitives)
    .reduce((n, p) => n + (g.accessors?.[p.indices ?? p.attributes.POSITION!]?.count ?? 0) / 3, 0);
const hipHeight = (g: Gltf) => g.nodes?.find((n) => n.name === 'hips')?.translation?.[1] ?? 0;
const median = (v: number[]) => Math.round(v.sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0);

const files = readdirSync(SOURCE_DIR + path.sep, { recursive: true, encoding: 'utf8' })
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /\.(glb|gltf)$/.test(f))
  .sort();

const packs = new Map<string, number[]>();
const characters: string[] = [];
const clips = new Map<string, string[]>();
for (const file of files) {
  const g = parse(file);
  const pack = file.split('/')[0]!;
  const name = path.basename(file).replace(/(\.gltf)?\.(glb|gltf)$/, '');
  const statics = packs.get(pack) ?? [];
  packs.set(pack, statics);
  if (g.animations?.length) {
    // Several packs repeat the basic clips. The animation pack has all of them.
    if (pack.includes('Animations')) {
      clips.set(
        name,
        g.animations.map((a) => a.name).filter((n) => n !== 'T-Pose'),
      );
    }
  } else if (g.skins?.length) {
    const rig = hipHeight(g) > 0.6 ? 'large' : 'medium';
    characters.push(`| ${name} | ${pack.replace('KayKit ', '')} | ${rig} | ${Math.round(triangles(g))} |`);
  } else {
    statics.push(triangles(g));
  }
}

console.log('| Pack | Static models | Median triangles |\n| --- | ---: | ---: |');
for (const [pack, tris] of packs) console.log(`| ${pack} | ${tris.length} | ${median(tris) || ''} |`);
console.log(`\n${characters.length} skinned characters\n`);
console.log(`| Character | Pack | Rig | Triangles |\n| --- | --- | --- | ---: |\n${characters.join('\n')}\n`);
for (const [file, names] of clips) console.log(`- **${file}** (${names.length}): ${names.join(', ')}`);
