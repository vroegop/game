import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  type Group,
  IcosahedronGeometry,
  type PointLight,
  type Sprite,
  type Texture,
} from 'three';
import type { Kit } from './assets';
import { Particles, type ParticlesHandle } from './Particles';
import { palette } from './palette';
import { Props } from './Props';

const FLAMES = [
  { x: 0, z: -0.12, size: 0.36, tall: 2, color: palette.flameOuter, phase: 0 },
  { x: 0.26, z: 0, size: 0.22, tall: 1.7, color: palette.flameOuter, phase: 2 },
  { x: -0.25, z: 0.02, size: 0.23, tall: 1.9, color: palette.flameOuter, phase: 4 },
  { x: 0.02, z: 0.16, size: 0.27, tall: 1.75, color: palette.flameMiddle, phase: 3 },
  { x: -0.02, z: 0.32, size: 0.17, tall: 1.6, color: palette.flameInner, phase: 1 },
];

/** Pulls the upper half of a ball into a point. Flat shading then matches the low-poly KayKit style. */
function flameGeometry(): IcosahedronGeometry {
  const geometry = new IcosahedronGeometry(1, 1);
  const position = geometry.attributes.position!;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const pinch = y > 0 ? 1 - y * 0.75 : 1;
    position.setXYZ(i, position.getX(i) * pinch, y > 0 ? y * 1.3 : y * 0.7, position.getZ(i) * pinch);
  }
  geometry.translate(0, 0.6, 0);
  return geometry;
}

export function Campfire({ kit, glow, x, z }: { kit: Kit<'camp'>; glow: Texture; x: number; z: number }) {
  const flames = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  const halo = useRef<Sprite>(null);
  const embers = useRef<ParticlesHandle>(null);
  const nextEmber = useRef(0);
  const geometry = useMemo(() => flameGeometry(), []);
  const origin = useMemo(() => [{ x: 0, z: 0 }], []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    flames.current?.children.forEach((flame, i) => {
      const f = FLAMES[i]!;
      const flicker = 1 + Math.sin(t * 9 + f.phase) * 0.12 + Math.sin(t * 17 + f.phase * 3) * 0.07;
      flame.scale.set(f.size * (2 - flicker), f.size * f.tall * flicker, f.size * (2 - flicker));
      flame.rotation.set(
        Math.sin(t * 5 + f.phase) * 0.12,
        t * 0.8 + f.phase,
        Math.cos(t * 4 + f.phase) * 0.12,
      );
    });
    const pulse = 1 + Math.sin(t * 11) * 0.06 + Math.sin(t * 23) * 0.04;
    if (light.current) light.current.intensity = 34 * pulse;
    halo.current?.scale.setScalar(4.6 * pulse);
    if (t > nextEmber.current) {
      nextEmber.current = t + 0.12 + Math.random() * 0.2;
      embers.current?.burst({
        x: (Math.random() - 0.5) * 0.4,
        y: 0.7,
        z: (Math.random() - 0.5) * 0.4,
        count: 1,
        color: palette.fire,
        speed: 0.35,
        lift: 1.3,
        gravity: -0.4,
        size: 0.13,
        life: 2.2,
      });
    }
  });

  return (
    <group position={[x, 0, z]}>
      <Props parts={kit.campfireBase} placements={origin} />
      <Props parts={kit.campfireLogs} placements={origin} />
      <group ref={flames} position-y={0.3}>
        {FLAMES.map((f) => (
          <mesh key={f.phase} geometry={geometry} position={[f.x, 0, f.z]}>
            <meshBasicMaterial color={f.color} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <sprite ref={halo} position-y={0.8}>
        <spriteMaterial
          map={glow}
          color={palette.fire}
          transparent
          opacity={0.3}
          depthWrite={false}
          depthTest={false}
          blending={AdditiveBlending}
        />
      </sprite>
      <pointLight ref={light} position-y={1.5} color={palette.fire} distance={12} decay={1.6} />
      <Particles ref={embers} map={glow} max={24} />
    </group>
  );
}
