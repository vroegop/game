import { useFrame } from '@react-three/fiber';
import { useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  type ColorRepresentation,
  DynamicDrawUsage,
  type Points,
  ShaderMaterial,
  type Texture,
} from 'three';

export interface BurstOptions {
  x: number;
  y: number;
  z: number;
  count: number;
  color: ColorRepresentation;
  speed?: number;
  /** Extra upward speed. */
  lift?: number;
  /** World units. */
  size?: number;
  life?: number;
  gravity?: number;
}

export interface ParticlesHandle {
  burst: (options: BurstOptions) => void;
}

interface Particle {
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  size: number;
}

const vertex = /* glsl */ `
  attribute vec3 tint;
  attribute float size;
  attribute float fade;
  uniform float pixels;
  varying vec3 vTint;
  varying float vFade;
  void main() {
    vTint = tint;
    vFade = fade;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = size * pixels * projectionMatrix[1][1] / gl_Position.w;
  }
`;
const fragment = /* glsl */ `
  uniform sampler2D map;
  varying vec3 vTint;
  varying float vFade;
  void main() {
    gl_FragColor = vec4(vTint, texture2D(map, gl_PointCoord).a * vFade);
    #include <colorspace_fragment>
  }
`;

/** A fixed pool of additive sprites in one draw call. Bursts reuse the oldest, so nothing is allocated. */
export function Particles({
  ref,
  map,
  max = 160,
}: {
  ref: Ref<ParticlesHandle>;
  map: Texture;
  max?: number;
}) {
  const points = useRef<Points>(null);
  const cursor = useRef(0);
  const { geometry, material, pool } = useMemo(() => {
    const geometry = new BufferGeometry();
    const add = (name: string, items: number) => {
      const attribute = new BufferAttribute(new Float32Array(max * items), items);
      attribute.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, attribute);
    };
    add('position', 3);
    add('tint', 3);
    add('size', 1);
    add('fade', 1);
    const material = new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { map: { value: map }, pixels: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    const pool = Array.from({ length: max }, (): Particle => ({
      life: 0,
      maxLife: 1,
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 0,
      size: 0,
    }));
    return { geometry, material, pool };
  }, [map, max]);

  useImperativeHandle(ref, () => {
    const color = new Color();
    return {
      burst({ x, y, z, count, color: tint, speed = 2, lift = 1, size = 0.3, life = 0.8, gravity = 4 }) {
        color.set(tint);
        for (let n = 0; n < count; n++) {
          const i = cursor.current;
          cursor.current = (i + 1) % max;
          const p = pool[i]!;
          const angle = Math.random() * Math.PI * 2;
          const s = speed * (0.4 + Math.random() * 0.6);
          p.maxLife = p.life = life * (0.6 + Math.random() * 0.4);
          p.vx = Math.cos(angle) * s;
          p.vz = Math.sin(angle) * s;
          p.vy = lift * (0.5 + Math.random());
          p.gravity = gravity;
          p.size = size * (0.6 + Math.random() * 0.8);
          geometry.attributes.position!.setXYZ(i, x + p.vx * 0.04, y, z + p.vz * 0.04);
          geometry.attributes.tint!.setXYZ(i, color.r, color.g, color.b);
        }
        geometry.attributes.tint!.needsUpdate = true;
      },
    };
  }, [geometry, max, pool]);

  useFrame(({ gl }, delta) => {
    const dt = Math.min(delta, 0.05);
    const { position, size, fade } = geometry.attributes;
    let alive = false;
    pool.forEach((p, i) => {
      if (p.life <= 0) return;
      alive = true;
      p.life -= dt;
      p.vy -= p.gravity * dt;
      const t = Math.max(p.life / p.maxLife, 0);
      position!.setXYZ(
        i,
        position!.getX(i) + p.vx * dt,
        position!.getY(i) + p.vy * dt,
        position!.getZ(i) + p.vz * dt,
      );
      size!.setX(i, p.size * Math.sqrt(t));
      fade!.setX(i, Math.min(1, t * 2));
    });
    if (points.current) points.current.visible = alive;
    if (!alive) return;
    material.uniforms.pixels!.value = gl.domElement.height / 2;
    position!.needsUpdate = size!.needsUpdate = fade!.needsUpdate = true;
  });

  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} />;
}
