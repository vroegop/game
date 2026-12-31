import {
  AnimationUtils,
  type AnimationClip,
  Color,
  type Group,
  type Material,
  MeshLambertMaterial,
  type MeshStandardMaterial,
  type Object3D,
  SkinnedMesh,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  characterUrls,
  kitUrls,
  rigUrls,
  type CharacterId,
  type KitItems,
  type RigClips,
} from '../../assets/generated';
import { MOVES, type MoveId } from '../../core/sim/body';
import { bake, build, isSolidMesh, type Part } from './geometry';
import { paint } from './paint';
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
  });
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
  material.onBeforeCompile = (shader) => {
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
  return id.startsWith('grass') || id === 'bush' ? 0.09 : 0;
}

/** Corners. */
const SMALL_PART = 900;

/** A KayKit character is 6 to 13 skinned parts on one skeleton. Merged, it takes one draw call. */
function mergeCharacter(scene: Group): Group {
  const byMaterial = new Map<Material, SkinnedMesh[]>();
  scene.traverse((node) => {
    if (!isSolidMesh(node)) return;
    const material = toLambert(node.material);
    node.material = material;
    node.castShadow = true;
    node.frustumCulled = false;
    if (node instanceof SkinnedMesh)
      byMaterial.set(material, [...(byMaterial.get(material) ?? []), node as SkinnedMesh]);
  });
  for (const [material, parts] of byMaterial) {
    // Glowing eyes and other small parts: their shadow falls inside the one of the body.
    const small = parts.reduce((n, p) => n + (p.geometry.index?.count ?? 0), 0) < SMALL_PART;
    if (small) for (const part of parts) part.castShadow = false;
    const [first] = parts;
    if (!first || parts.length < 2) continue;
    const bones = (m: SkinnedMesh) => m.skeleton.bones.map((b) => b.name).join();
    if (parts.some((p) => bones(p) !== bones(first))) continue;
    const merged = new SkinnedMesh(mergeGeometries(parts.map((p) => p.geometry)), material);
    merged.castShadow = !small;
    merged.frustumCulled = false;
    first.parent!.add(merged);
    merged.bind(first.skeleton, first.bindMatrix);
    for (const part of parts) part.removeFromParent();
  }
  return scene;
}

/** All models and animations, ready to use. */
export class Models {
  private readonly kit: Record<string, Part[]> = {};
  private readonly characters: Record<CharacterId, Group>;
  private readonly clips: Record<string, AnimationClip> = {};
  private readonly moves = new Map<MoveId, AnimationClip>();

  constructor(kit: GLTF, rigs: readonly GLTF[], characters: Record<CharacterId, Group>) {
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
    const [kit, medium, large, ...people] = await Promise.all(
      [kitUrls.world, rigUrls.medium, rigUrls.large, ...ids.map((id) => characterUrls[id])].map((url) =>
        loader.loadAsync(url),
      ),
    );
    const characters = Object.fromEntries(ids.map((id, i) => [id, mergeCharacter(people[i]!.scene)]));
    return new Models(kit!, [medium!, large!], characters as Record<CharacterId, Group>);
  })();
  return loading;
}

const tinted = new Map<string, MeshLambertMaterial>();
export type Tint = string | readonly [number, number, number];
/**
 * Multiplies the colors of a model. `solid` drops the texture, so the model gets exactly this color.
 * `metal` leaves everything with a color of its own as it is, such as a face, a handle or a ribbon.
 * `plate` is for armour that is brown in the model: the brown turns grey first, and gold trim stays.
 */
export function tint<T extends Object3D>(object: T, color: Tint, how?: 'solid' | 'metal' | 'plate'): T {
  object.traverse((node) => {
    if (!isSolidMesh(node)) return;
    const key = `${node.material.uuid}${String(color)}${how}`;
    let material = tinted.get(key);
    if (!material) {
      material = (node.material as MeshLambertMaterial).clone();
      if (how === 'solid') material.map = null;
      if (how === 'metal') material.onBeforeCompile = tintWhere(GREY);
      if (how === 'plate') material.onBeforeCompile = tintWhere(BROWN);
      // The function is the same for both, so its text tells three.js nothing.
      if (how) material.customProgramCacheKey = () => how;
      material.color = typeof color === 'string' ? new Color(color) : new Color(...color);
      tinted.set(key, material);
    }
    node.material = material;
  });
  return object;
}
const GREY = 'is = 1.0 - smoothstep(0.45, 0.62, strength);';
const BROWN = `is = 1.0 - smoothstep(0.76, 0.86, strength);
    is *= step(least, diffuseColor.b) * step(diffuseColor.b, diffuseColor.g + 0.01);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(diffuseColor.g), is);`;
/** Gives the color only to one part of the picture on a model. */
const tintWhere =
  (part: string): MeshLambertMaterial['onBeforeCompile'] =>
  (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `vec3 metal = diffuseColor.rgb;
    diffuseColor.rgb = vec3(1.0);
    #include <map_fragment>
    float most = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
    float least = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
    float strength = 1.0 - least / max(most, 0.001);
    float is;
    ${part}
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
