import {
  AnimationMixer,
  AnimationUtils,
  type AnimationClip,
  BufferAttribute,
  type BufferGeometry,
  Color,
  MathUtils,
  type Group,
  type Material,
  MeshLambertMaterial,
  type MeshStandardMaterial,
  type Object3D,
  SkinnedMesh,
  Sphere,
  Vector3,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  characterUrls,
  wardrobeUrls,
  kitUrls,
  rigUrls,
  type CharacterId,
  type KitItems,
  type RigClips,
  type WardrobePart,
} from '../../assets/generated';
import { MOVES, type MoveId } from '../../core/sim/body';
import cowUrl from '../../assets/animals/cow.glb?url';
import deerUrl from '../../assets/animals/deer.glb?url';
import henUrl from '../../assets/animals/hen.glb?url';
import sheepUrl from '../../assets/animals/sheep.glb?url';
import stagUrl from '../../assets/animals/stag.glb?url';
import { Animal } from './animals';
import { bake, build, isSolidMesh, plain, type Part } from './geometry';
import { detailed } from './detail';
import { paint } from './paint';
import { shaded, unshaded } from './shade';
import { calm, shaderStorm, shaderTime } from './frame';

export type ModelId = KitItems['world'];
export type ClipId = RigClips['medium'] | RigClips['large'];

const lamberts = new Map<Material, MeshLambertMaterial>();
/**
 * KayKit surfaces are matte, so the cheaper Lambert model looks the same as the PBR material in the
 * file and saves a lot of shader work on phones.
 */
function toLambert(source: Material): MeshLambertMaterial {
  if (source.name === paint.name) return paint;
  let material = lamberts.get(source);
  if (material) return material;
  const { map, color, emissive, emissiveMap, emissiveIntensity, transparent, opacity } =
    source as MeshStandardMaterial;
  if (map) map.anisotropy = 4;
  material = new MeshLambertMaterial({
    map,
    color,
    emissive,
    emissiveMap,
    emissiveIntensity,
    transparent,
    opacity,
    name: source.name,
  });
  detailed(material);
  lamberts.set(source, material);
  return material;
}

/** Copies a material with its shader changes, which three.js leaves out. */
export function copyMaterial<M extends Material>(source: M): M {
  const copy = source.clone();
  copy.onBeforeCompile = (...args) => source.onBeforeCompile(...args);
  copy.customProgramCacheKey = () => source.customProgramCacheKey();
  return copy;
}

/** The same material, but it moves in the wind: more at the top than at the foot. */
function inWind(source: MeshLambertMaterial, amount: number): MeshLambertMaterial {
  const material = source.clone();
  material.onBeforeCompile = (shader, renderer) => {
    // A blade of grass is too thin to show a grain.
    if (amount < GRASS) source.onBeforeCompile(shader, renderer);
    shader.uniforms.uTime = shaderTime;
    shader.uniforms.uStorm = shaderStorm;
    shader.vertexShader =
      'uniform float uTime, uStorm;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #if defined(USE_INSTANCING)
          vec3 root = instanceMatrix[3].xyz;
        #elif defined(USE_BATCHING)
          vec3 root = batchingMatrix[3].xyz;
        #else
          vec3 root = modelMatrix[3].xyz;
        #endif
        float bend = max(0., position.y) * ${amount.toFixed(3)};
        float gust = .65 + .35 * sin(uTime * .35 + root.x * .06);
        // A storm bends everything to one side and shakes it.
        float storm = uStorm * (1.3 + .5 * sin(uTime * 1.9 + root.z * .13) + .25 * sin(uTime * 7. + root.x));
        transformed.x += (sin(uTime * 1.7 + root.x * .35 + root.z * .2) * gust + storm) * bend;
        transformed.z += cos(uTime * 1.3 + root.z * .4) * bend * .6 * gust;`,
      );
  };
  material.customProgramCacheKey = () => `wind${amount}`;
  return material;
}
function windOn(id: string): number {
  if (id.startsWith('tree')) return 0.012;
  if (id === 'bush') return 0.08;
  return id.startsWith('grass') ? GRASS : 0;
}
const GRASS = 0.09;

/** Everything that a body reaches in any move, so that nobody is drawn who is out of the picture. */
const AROUND_BODY = new Sphere(new Vector3(0, 1.2, 0), 3);
/** Corners. */
const SMALL_PART = 900;

const glowing = new Map<Material, MeshLambertMaterial>();
/** The same material, but corners with a `glow` have that color and shine by themselves. */
function withGlow(source: MeshLambertMaterial): MeshLambertMaterial {
  let material = glowing.get(source);
  if (material) return material;
  material = source.clone();
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec3 glow;\nvarying vec3 vGlow;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    shader.fragmentShader =
      'varying vec3 vGlow;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;',
      );
  };
  material.customProgramCacheKey = () => 'glow';
  glowing.set(source, material);
  return material;
}
function noPicture(count: number, { array, normalized }: BufferAttribute): BufferAttribute {
  const Kind = array.constructor as Float32ArrayConstructor;
  return new BufferAttribute(new Kind(count * 2), 2, normalized);
}
/** Eyes have a material of their own, which is a draw call for every skeleton. This moves them into the body. */
function shareGlow(byMaterial: Map<Material, SkinnedMesh[]>): void {
  const eyes = [...byMaterial.keys()].find((m) => m.name === 'Glow') as MeshLambertMaterial | undefined;
  const skin = [...byMaterial.keys()].find((m) => m !== eyes) as MeshLambertMaterial | undefined;
  if (!eyes || !skin || byMaterial.size !== 2) return;
  const parts = [...byMaterial.get(skin)!, ...byMaterial.get(eyes)!];
  const material = withGlow(skin);
  const like = byMaterial.get(skin)![0]!.geometry.getAttribute('uv') as BufferAttribute;
  for (const part of parts) {
    const { r, g, b } = part.material === eyes ? eyes.emissive : new Color(0);
    const { count } = part.geometry.getAttribute('position');
    const glow = new Float32Array(count * 3).map((_, i) => [r, g, b][i % 3]!);
    // Eyes have no picture, and shapes can only be merged when each of them has the same things.
    if (!part.geometry.hasAttribute('uv')) part.geometry.setAttribute('uv', noPicture(count, like));
    part.geometry.setAttribute('glow', new BufferAttribute(glow, 3));
    part.material = material;
  }
  byMaterial.clear();
  byMaterial.set(material, parts);
}

/** A KayKit character is 6 to 13 skinned parts on one skeleton. Merged, it takes one draw call. */
function mergeCharacter(scene: Group): Group {
  const byMaterial = new Map<Material, SkinnedMesh[]>();
  scene.traverse((node) => {
    if (!isSolidMesh(node)) return;
    const material = toLambert(node.material);
    node.material = material;
    node.castShadow = true;
    if (node instanceof SkinnedMesh) {
      node.boundingSphere = AROUND_BODY.clone();
      byMaterial.set(material, [...(byMaterial.get(material) ?? []), node as SkinnedMesh]);
    }
  });
  shareGlow(byMaterial);
  for (const [material, parts] of byMaterial) {
    // Glowing eyes and other small parts: their shadow falls inside the one of the body.
    const small = parts.reduce((n, p) => n + (p.geometry.index?.count ?? 0), 0) < SMALL_PART;
    if (small) for (const part of parts) part.castShadow = false;
    const [first] = parts;
    if (!first) continue;
    if (parts.length < 2) {
      if (!small) shaded(first.geometry);
      continue;
    }
    const bones = (m: SkinnedMesh) => m.skeleton.bones.map((b) => b.name).join();
    if (parts.some((p) => bones(p) !== bones(first))) continue;
    const merged = new SkinnedMesh(shaded(mergeGeometries(parts.map((p) => p.geometry))), material);
    merged.castShadow = !small;
    merged.boundingSphere = AROUND_BODY.clone();
    first.parent!.add(merged);
    merged.bind(first.skeleton, first.bindMatrix);
    for (const part of parts) part.removeFromParent();
  }
  return scene;
}

/** A part of a body, such as the boots of the knight. */
export interface Garment {
  id: WardrobePart;
  /** Metal gets this color. `plate` is for the paladin, whose metal is brown. */
  tint?: Tint;
  /** `metal` colors what is grey, and `plate` also what is brown. Gold trim, belts and ribbons stay as they are. */
  how?: 'metal' | 'plate';
  /** Leather instead: this replaces the green cloth of the rogue, and `tint` is for the buckles. */
  hide?: string;
  /** Cloth instead: this replaces the blue of the mage. */
  cloth?: string;
  /** The cape and ribbons of armour get this color: what is red on the knight, and blue on the paladin. */
  sash?: string;
  /** All of it is leather or cloth, and not only what is green or blue. */
  whole?: boolean;
  /** A wide hat gets smaller outside this distance from the middle, or it hides the hero from above. */
  brim?: number;
}
/** Something made in code that moves along with one bone. It stands where it is on a body with its arms wide. */
export interface Trinket {
  bone: string;
  parts: readonly Part[];
}

/** Cut up characters, and one body without anything on it. */
class Wardrobe {
  private readonly parts = new Map<string, BufferGeometry>();
  private readonly body: Group;

  constructor(scene: Group) {
    this.body = scene;
    const meshes: SkinnedMesh[] = [];
    scene.traverse((node) => {
      if (node instanceof SkinnedMesh) meshes.push(node as SkinnedMesh);
    });
    const [first, ...others] = meshes;
    for (const { name, geometry } of meshes) {
      const { index, attributes: from } = geometry;
      const part = geometry.clone();
      for (const attribute of Object.keys(from)) part.deleteAttribute(attribute);
      part.setAttribute('position', plain(from.position!, 3));
      part.setAttribute('normal', plain(from.normal!, 3));
      part.setAttribute('color', plain(from.color!, 3));
      part.setAttribute('skinIndex', plain(from.skinIndex!, 4));
      part.setAttribute('skinWeight', plain(from.skinWeight!, 4));
      part.setIndex(Array.from(index!.array));
      this.parts.set(name, part);
    }
    for (const mesh of others) mesh.removeFromParent();
    first!.material = paint;
    first!.castShadow = true;
    first!.boundingSphere = AROUND_BODY.clone();
  }

  /** One mesh of everything that is worn, so a whole outfit is one draw call. */
  dress(garments: readonly Garment[], trinkets: readonly Trinket[] = []): Group {
    const group = cloneSkinned(this.body) as Group;
    let mesh: SkinnedMesh | undefined;
    group.traverse((node) => {
      if (node instanceof SkinnedMesh) mesh = node as SkinnedMesh;
    });
    const bones = mesh!.skeleton.bones.map(({ name }) => name);
    mesh!.geometry = shaded(
      mergeGeometries([
        ...garments.map(({ id, tint: color, how = 'metal', hide, cloth, sash, whole, brim }) => {
          const own = this.parts.get(id)!;
          const part = hide ? inLeather(own, hide, whole) : cloth ? inCloth(own, cloth, whole, brim) : own;
          const metal = color ? inMetal(part, color, how) : part;
          return sash ? inSash(metal, own, sash) : metal;
        }),
        ...trinkets.flatMap(({ bone, parts }) => parts.map(([part]) => onBone(part, bones.indexOf(bone)))),
      ]),
    );
    return group;
  }
}
/** The same metals that `tint` gives to a model with a picture, for one with its colors in its corners. */
function inMetal(source: BufferGeometry, color: Tint, how: 'metal' | 'plate'): BufferGeometry {
  const metal = typeof color === 'string' ? new Color(color).toArray() : color;
  const colors = source.getAttribute('color').clone();
  for (let i = 0; i < colors.count; i++) {
    const rgb = [colors.getX(i), colors.getY(i), colors.getZ(i)] as const;
    const least = Math.min(...rgb);
    const strength = 1 - least / Math.max(...rgb, 0.001);
    const [, g, b] = rgb;
    let is = 1 - MathUtils.smoothstep(strength, 0.45, 0.62);
    if (how === 'plate')
      is = least <= b && b <= g + 0.01 ? 1 - MathUtils.smoothstep(strength, 0.76, 0.86) : 0;
    const out = rgb.map((v, k) => (how === 'plate' ? v + (g - v) * is : v) * (1 + (metal[k]! - 1) * is));
    colors.setXYZ(i, out[0]!, out[1]!, out[2]!);
  }
  const copy = source.clone();
  copy.setAttribute('color', colors);
  return copy;
}
/** What was red or blue in `own` becomes the same shade of another color. Gold, leather and metal stay. */
function inSash(source: BufferGeometry, own: BufferGeometry, sash: string): BufferGeometry {
  const wanted = new Color(sash);
  const from = own.getAttribute('color');
  const colors = source.getAttribute('color').clone();
  for (let i = 0; i < colors.count; i++) {
    const [r, g, b] = [from.getX(i), from.getY(i), from.getZ(i)];
    const isRed = r > g * 4 && r > b * 3;
    const isBlue = b > r * 2.5 && b > g * 1.2;
    if (!isRed && !isBlue) continue;
    const shade = Math.max(r, b) * 1.9;
    colors.setXYZ(i, wanted.r * shade, wanted.g * shade, wanted.b * shade);
  }
  const copy = source.clone();
  copy.setAttribute('color', colors);
  return copy;
}
/** Every shade of green becomes the same shade of leather, or every color of what is `whole`. */
function inLeather(source: BufferGeometry, hide: string, whole = false): BufferGeometry {
  const leather = new Color(hide);
  const colors = source.getAttribute('color').clone();
  for (let i = 0; i < colors.count; i++) {
    const [r, g, b] = [colors.getX(i), colors.getY(i), colors.getZ(i)];
    if (!whole && (g <= r * 1.15 || g < b)) continue;
    const shade = Math.min(1.5, whole ? Math.max(r, g, b) / BROWN : g / GREEN);
    colors.setXYZ(i, leather.r * shade, leather.g * shade, leather.b * shade);
  }
  const copy = source.clone();
  copy.setAttribute('color', colors);
  return copy;
}
/** Every shade of blue and purple becomes the same shade of this cloth. Belts and silver stay as they are. */
function inCloth(source: BufferGeometry, cloth: string, whole = false, brim = Infinity): BufferGeometry {
  const color = new Color(cloth);
  const colors = source.getAttribute('color').clone();
  for (let i = 0; i < colors.count; i++) {
    const [r, g, b] = [colors.getX(i), colors.getY(i), colors.getZ(i)];
    // The mage has bare hands, and mittens are closed.
    const isSkin = r > 0.6 && g > 0.3 && b < g;
    if (!whole && !isSkin && (b < g * 1.35 || b < r)) continue;
    const shade = MathUtils.clamp(
      isSkin ? 0.85 : whole ? Math.max(r, g, b) / BROWN : 0.55 + (b / BLUE) * 0.45,
      0.6,
      1.3,
    );
    colors.setXYZ(i, color.r * shade, color.g * shade, color.b * shade);
  }
  const copy = source.clone();
  copy.setAttribute('color', colors);
  const at = copy.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, z] = [at.getX(i), at.getZ(i)];
    const far = Math.hypot(x, z);
    if (far <= brim) continue;
    const by = (brim + (far - brim) * 0.4) / far;
    at.setXYZ(i, x * by, at.getY(i), z * by);
  }
  return copy;
}
/** How bright the blue is on most of the mage. */
const BLUE = 0.2;
/** How bright the green is on most of the rogue. */
const GREEN = 0.25;
/** And the brown on its boots. */
const BROWN = 0.45;
/** The shape of a body in the pose that it has now. */
function frozen(mesh: SkinnedMesh): BufferGeometry {
  const shape = unshaded(mesh.geometry);
  const [position, normal] = [shape.getAttribute('position'), shape.getAttribute('normal')];
  const [from, to] = [new Vector3(), new Vector3()];
  for (let i = 0; i < position.count; i++) {
    from.fromBufferAttribute(position, i);
    to.fromBufferAttribute(normal, i).add(from);
    mesh.applyBoneTransform(i, from);
    mesh.applyBoneTransform(i, to);
    to.sub(from).normalize();
    position.setXYZ(i, from.x, from.y, from.z);
    normal.setXYZ(i, to.x, to.y, to.z);
  }
  shape.deleteAttribute('skinIndex');
  shape.deleteAttribute('skinWeight');
  shape.setAttribute('uv', new BufferAttribute(new Float32Array(position.count * 2), 2));
  return shape;
}
function onBone(source: BufferGeometry, bone: number): BufferGeometry {
  const { count } = source.getAttribute('position');
  const part = source.clone();
  part.deleteAttribute('uv');
  const four = (first: number) =>
    new BufferAttribute(
      new Float32Array(count * 4).map((_, i) => (i % 4 ? 0 : first)),
      4,
    );
  part.setAttribute('skinIndex', four(bone));
  part.setAttribute('skinWeight', four(1));
  return part;
}

/** All models and animations, ready to use. */
export type AnimalId = 'cow' | 'sheep' | 'hen' | 'deer' | 'stag';

export class Models {
  private readonly kit: Record<string, Part[]> = {};
  private readonly characters: Record<CharacterId, Group>;
  private readonly clips: Record<string, AnimationClip> = {};
  private readonly moves = new Map<MoveId, AnimationClip>();
  private readonly wardrobe: Wardrobe;

  /** With their own bones and clips. */
  readonly animals: Record<AnimalId, Animal>;

  constructor(
    kit: GLTF,
    rigs: readonly GLTF[],
    characters: Record<CharacterId, Group>,
    wardrobe: Group,
    animals: Record<AnimalId, GLTF>,
  ) {
    this.animals = {
      cow: new Animal(animals.cow),
      sheep: new Animal(animals.sheep),
      hen: new Animal(animals.hen),
      deer: new Animal(animals.deer),
      stag: new Animal(animals.stag),
    };
    this.wardrobe = new Wardrobe(wardrobe);
    const windy = new Map<string, MeshLambertMaterial>();
    for (const item of [...kit.scene.children]) {
      const wind = calm ? 0 : windOn(item.name);
      this.kit[item.name] = bake(item, (source) => {
        const material = toLambert(source);
        if (!wind) return material;
        const key = `${material.uuid}${wind}`;
        const known = windy.get(key) ?? inWind(material, wind);
        windy.set(key, known);
        return known;
      });
    }
    // Clips of the large rig have names of their own, and only fit the character that is made for it.
    for (const { animations } of rigs) for (const clip of animations) this.clips[clip.name] = clip;
    this.characters = characters;
  }

  parts(id: ModelId): readonly Part[] {
    return this.kit[id]!;
  }
  make(id: ModelId, scale = 1, shadow = true): Group {
    const group = build(this.parts(id), shadow);
    group.scale.setScalar(scale);
    return group;
  }
  character(id: CharacterId): Object3D {
    return cloneSkinned(this.characters[id]);
  }
  /** A body in any mix of clothes and armour. The mesh is its own, so throw it away after use. */
  dressed(garments: readonly Garment[], trinkets?: readonly Trinket[]): Group {
    return this.wardrobe.dress(garments, trinkets);
  }
  /** Clothes and armour as somebody stands still in them, as one shape that does not move. */
  standing(
    garments: readonly Garment[],
    trinkets?: readonly Trinket[],
    { clip, at }: { clip: ClipId; at: number } = { clip: 'idle', at: 0 },
  ): Part {
    const body = this.dressed(garments, trinkets);
    const mixer = new AnimationMixer(body);
    mixer.clipAction(this.clip(clip)).play();
    mixer.setTime(at);
    body.updateMatrixWorld(true);
    let shape: BufferGeometry | undefined;
    body.traverse((node) => {
      if (node instanceof SkinnedMesh) shape = frozen(node as SkinnedMesh);
    });
    return [shape!, paint];
  }
  clip(id: ClipId): AnimationClip {
    return this.clips[id]!;
  }
  /** The part of a clip that a move uses. */
  move(id: MoveId): AnimationClip {
    let cut = this.moves.get(id);
    if (!cut) {
      const { clip, from, to } = MOVES[id];
      const source = this.clip(clip);
      const last = Math.round(Math.min(to, source.duration) * 30) + 1;
      cut = AnimationUtils.subclip(source, id, Math.round(from * 30), last, 30);
      this.moves.set(id, cut);
    }
    return cut;
  }
}

let loading: Promise<Models> | undefined;
/** Loads everything once. The whole game is under 2 MB, so there is nothing to gain from loading per world. */
export function loadModels(): Promise<Models> {
  loading ??= (async () => {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const ids = Object.keys(characterUrls) as CharacterId[];
    const [kit, medium, large, clothes, cow, sheep, hen, deer, stag, ...people] = await Promise.all(
      [
        kitUrls.world,
        rigUrls.medium,
        rigUrls.large,
        wardrobeUrls.hero,
        cowUrl,
        sheepUrl,
        henUrl,
        deerUrl,
        stagUrl,
        ...ids.map((id) => characterUrls[id]),
      ].map((url) => loader.loadAsync(url)),
    );
    const characters = Object.fromEntries(ids.map((id, i) => [id, mergeCharacter(people[i]!.scene)]));
    return new Models(kit!, [medium!, large!], characters as Record<CharacterId, Group>, clothes!.scene, {
      cow: cow!,
      sheep: sheep!,
      hen: hen!,
      deer: deer!,
      stag: stag!,
    });
  })();
  return loading;
}

const tinted = new Map<string, MeshLambertMaterial>();
export type Tint = string | readonly [number, number, number];
/**
 * Multiplies the colors of a model. `solid` drops the texture, so the model gets exactly this color.
 * `metal` leaves everything with a color of its own as it is, such as a face, a handle or a ribbon.
 */
export function tint<T extends Object3D>(object: T, color: Tint, how?: 'solid' | 'metal'): T {
  object.traverse((node) => {
    if (!isSolidMesh(node)) return;
    const key = `${node.material.uuid}${String(color)}${how}`;
    let material = tinted.get(key);
    if (!material) {
      material = (node.material as MeshLambertMaterial).clone();
      if (how === 'solid') material.map = null;
      if (how === 'metal') material.onBeforeCompile = tintGrey;
      // The function is the same for both, so its text tells three.js nothing.
      if (how) material.customProgramCacheKey = () => how;
      material.color = typeof color === 'string' ? new Color(color) : new Color(...color);
      tinted.set(key, material);
    }
    node.material = material;
  });
  return object;
}
/** Gives the color only to what is grey in the picture on a model. */
const tintGrey: MeshLambertMaterial['onBeforeCompile'] = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <map_fragment>',
    `vec3 metal = diffuseColor.rgb;
    diffuseColor.rgb = vec3(1.0);
    #include <map_fragment>
    float most = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
    float least = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
    float strength = 1.0 - least / max(most, 0.001);
    float is = 1.0 - smoothstep(0.45, 0.62, strength);
    diffuseColor.rgb *= mix(vec3(1.0), metal, is);`,
  );
};

/** The same model, but the hero behind it can be seen. */
export const seeThrough = (parts: readonly Part[]): Part[] =>
  parts.map(([geometry, source]) => {
    const material = copyMaterial(source);
    material.transparent = true;
    material.opacity = 0.32;
    material.depthWrite = false;
    return [geometry, material] as const;
  });

/**
 * The same model with other grass: everything green takes this color, and keeps its light and dark.
 * `light` is how bright the darkest green gets.
 */
export const regrass = (parts: readonly Part[], grass: string, light = 0.62): Part[] =>
  parts.map(([geometry, source]) => {
    const material = copyMaterial(source);
    const color = new Color(grass);
    material.onBeforeCompile = (shader, renderer) => {
      source.onBeforeCompile(shader, renderer);
      shader.uniforms.uGrass = { value: color };
      shader.fragmentShader =
        'uniform vec3 uGrass;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float green = smoothstep(.04, .14, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
          diffuseColor.rgb = mix(diffuseColor.rgb, uGrass * (${light.toFixed(2)} + diffuseColor.g * .8), green);`,
        );
    };
    material.customProgramCacheKey = () => `regrass${light}${source.customProgramCacheKey()}`;
    return [geometry, material] as const;
  });
