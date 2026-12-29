import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Mesh, MeshBasicMaterial } from 'three';
import type { CampSim } from '../core/camp/camp';
import { palette } from './palette';

const DURATION = 0.55;

/** A ring that spreads where the player tapped the ground. */
export function TapMarker({ sim }: { sim: CampSim }) {
  const ring = useRef<Mesh>(null);
  const age = useRef(DURATION);
  useEffect(
    () =>
      sim.events.on('walk', ({ x, z }) => {
        ring.current?.position.set(x, 0.04, z);
        age.current = 0;
      }),
    [sim],
  );
  useFrame((_, dt) => {
    const mesh = ring.current;
    if (!mesh) return;
    age.current += dt;
    const t = Math.min(age.current / DURATION, 1);
    mesh.visible = t < 1;
    mesh.scale.setScalar(0.25 + (1 - (1 - t) ** 3) * 0.55);
    (mesh.material as MeshBasicMaterial).opacity = (1 - t) * 0.9;
  });
  return (
    <mesh ref={ring} rotation-x={-Math.PI / 2} visible={false}>
      <ringGeometry args={[0.72, 1, 32]} />
      <meshBasicMaterial color={palette.spark} transparent depthWrite={false} />
    </mesh>
  );
}
