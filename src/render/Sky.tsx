import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  type Points,
  type PointsMaterial,
  type Texture,
} from 'three';
import { Rng } from '../core/rng';
import { skyTexture } from './textures';

/** Dusk gradient with stars. The stars sit on a dome that fades out above the horizon. */
export function Sky({ star }: { star: Texture }) {
  const scene = useThree((s) => s.scene);
  const dome = useRef<Points>(null);

  useEffect(() => {
    const texture = skyTexture();
    scene.background = texture;
    return () => {
      scene.background = null;
      texture.dispose();
    };
  }, [scene]);

  const geometry = useMemo(() => {
    const rng = new Rng(3);
    const points = new Float32Array(
      Array.from({ length: 150 }).flatMap(() => {
        const angle = rng.range(Math.PI * 0.9, Math.PI * 2.1);
        const height = rng.range(0.12, 0.75);
        return [Math.cos(angle) * 70, height * 70 - 8, Math.sin(angle) * 70 * Math.sqrt(1 - height * height)];
      }),
    );
    return new BufferGeometry().setAttribute('position', new BufferAttribute(points, 3));
  }, []);

  useFrame(({ clock }) => {
    const material = dome.current?.material as PointsMaterial | undefined;
    if (material) material.opacity = 0.75 + Math.sin(clock.elapsedTime * 1.3) * 0.15;
  });

  return (
    <points ref={dome} geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        map={star}
        size={0.9}
        color="#dcd4ff"
        transparent
        depthWrite={false}
        fog={false}
        blending={AdditiveBlending}
      />
    </points>
  );
}
