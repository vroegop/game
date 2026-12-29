import { useLayoutEffect, useMemo, useRef } from 'react';
import { Euler, type InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type { Part } from './assets';

export interface Placement {
  x: number;
  y?: number;
  z: number;
  /** Turn around the vertical axis, in radians. */
  turn?: number;
  scale?: number;
}

interface Props {
  parts: Part[];
  placements: Placement[];
  castShadow?: boolean;
  receiveShadow?: boolean;
}

/** Any number of copies of one kit item, in one draw call per material. */
export function Props({ parts, placements, castShadow = true, receiveShadow = true }: Props) {
  const matrices = useMemo(
    () =>
      placements.map(({ x, y = 0, z, turn = 0, scale = 1 }) =>
        new Matrix4().compose(
          new Vector3(x, y, z),
          new Quaternion().setFromEuler(new Euler(0, turn, 0)),
          new Vector3().setScalar(scale),
        ),
      ),
    [placements],
  );
  return parts.map((part, i) => (
    <Instances
      key={i}
      part={part}
      matrices={matrices}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  ));
}

function Instances(props: { part: Part; matrices: Matrix4[]; castShadow: boolean; receiveShadow: boolean }) {
  const { part, matrices, castShadow, receiveShadow } = props;
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const matrix = new Matrix4();
    matrices.forEach((m, i) => mesh.setMatrixAt(i, matrix.multiplyMatrices(m, part.matrix)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices, part]);
  return (
    <instancedMesh
      ref={ref}
      args={[part.geometry, part.material, matrices.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    />
  );
}
