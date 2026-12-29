import { useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  type AnimationClip,
  type BufferGeometry,
  type Material,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  type MeshStandardMaterial,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  characterUrls,
  kitUrls,
  rigUrls,
  type CharacterId,
  type KitId,
  type KitItems,
  type RigClips,
  type RigId,
} from '../assets/generated';

const extend = (loader: GLTFLoader) => void loader.setMeshoptDecoder(MeshoptDecoder);
const lambert = new WeakMap<Material, Material>();

/**
 * KayKit surfaces are matte, so the cheaper Lambert model looks the same as the PBR material in the
 * file and saves a lot of shader work on phones.
 */
function toLambert(source: Material): Material {
  const known = lambert.get(source);
  if (known) return known;
  const { map, color, emissive, emissiveMap, emissiveIntensity, side, transparent, opacity, alphaTest } =
    source as MeshStandardMaterial;
  const material = new MeshLambertMaterial({
    map,
    color,
    emissive,
    emissiveMap,
    emissiveIntensity,
    side,
    transparent,
    opacity,
    alphaTest,
  });
  lambert.set(source, material);
  return material;
}

function simplifyMaterials(root: Object3D): void {
  root.traverse((node) => {
    if (node instanceof Mesh && !Array.isArray(node.material)) {
      node.material = toLambert(node.material as Material);
    }
  });
}

export function useCharacterModel(id: CharacterId): Object3D {
  const { scene } = useLoader(GLTFLoader, characterUrls[id], extend);
  return useMemo(() => {
    simplifyMaterials(scene);
    return scene;
  }, [scene]);
}

export type ClipSet<R extends RigId> = Record<RigClips[R], AnimationClip>;

export function useRigClips<R extends RigId>(rig: R): ClipSet<R> {
  const { animations } = useLoader(GLTFLoader, rigUrls[rig], extend);
  return useMemo(() => Object.fromEntries(animations.map((c) => [c.name, c])) as ClipSet<R>, [animations]);
}

export interface Part {
  geometry: BufferGeometry;
  material: Material;
  /** Compressed geometry is stored as small integers. This matrix scales it back to world size. */
  matrix: Matrix4;
}

export type Kit<K extends KitId> = Record<KitItems[K], Part[]>;

/** Static models of a kit as geometry and material, ready for meshes or instancing. */
export function useKit<K extends KitId>(id: K): Kit<K> {
  const { scene } = useLoader(GLTFLoader, kitUrls[id], extend);
  return useMemo(() => {
    simplifyMaterials(scene);
    scene.updateMatrixWorld(true);
    const items: Record<string, Part[]> = {};
    for (const item of scene.children) {
      const parts: Part[] = [];
      item.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const mesh = node as Mesh<BufferGeometry, Material>;
        const matrix = new Matrix4().copy(item.matrixWorld).invert().multiply(mesh.matrixWorld);
        parts.push({ geometry: mesh.geometry, material: mesh.material, matrix });
      });
      items[item.name] = parts;
    }
    return items as Kit<K>;
  }, [scene]);
}
