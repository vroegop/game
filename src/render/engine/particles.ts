import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
} from 'three';
import { frame, pickOne, random } from './frame';

export interface Point {
  x: number;
  /** Above the ground. */
  y: number;
  z: number;
}
/** How high the ground is at a place. */
type HeightAt = (x: number, z: number) => number;
type Colors = string | readonly string[];

interface Particle {
  x: number;
  /** Above the ground where it began. */
  y: number;
  z: number;
  ground: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  age: number;
  life: number;
  gravity: number;
  wander: number;
  phase: number;
  readonly color: Color;
}

/** Particles live in a fixed pool. The living ones are at the front, so nothing is allocated while playing. */
class Pool {
  readonly list: Particle[];
  count = 0;
  constructor(room: number) {
    this.list = Array.from({ length: room }, () => ({
      ...{ x: 0, y: 0, z: 0, ground: 0, vx: 0, vy: 0, vz: 0 },
      ...{ size: 1, age: 0, life: 1, gravity: 0, wander: 0, phase: 0 },
      color: new Color(),
    }));
  }
  /** Null when the pool is used up: then there is enough to see anyway. */
  take(color: Colors): Particle | null {
    const p = this.list[this.count];
    if (!p) return null;
    this.count += 1;
    p.age = p.wander = 0;
    p.phase = random(0, 9);
    p.color.set(typeof color === 'string' ? color : pickOne(color));
    return p;
  }
  /** Ages everything and drops what is over. */
  step(): void {
    for (let i = 0; i < this.count; i++) {
      const p = this.list[i]!;
      p.age += frame.delta;
      if (p.age < p.life) continue;
      this.count -= 1;
      this.list[i] = this.list[this.count]!;
      this.list[this.count] = p;
      i -= 1;
    }
  }
}

interface Burst {
  speed?: number;
  up?: number;
  size?: number;
  life?: number;
  gravity?: number;
  spread?: number;
}
const dummy = new Object3D();

/** Bits of wood, stone and dust. One draw call. */
export class Chips {
  readonly object: InstancedMesh;
  private readonly pool = new Pool(220);
  private readonly heightAt: HeightAt;

  constructor(heightAt: HeightAt) {
    this.heightAt = heightAt;
    const { length } = this.pool.list;
    const material = new MeshLambertMaterial({ flatShading: true });
    this.object = new InstancedMesh(new IcosahedronGeometry(1, 0), material, length);
    this.object.instanceMatrix.setUsage(DynamicDrawUsage);
    this.object.frustumCulled = false;
    this.object.setColorAt(0, new Color());
    this.object.count = 0;
  }

  burst(at: Point, colors: Colors, n: number, options: Burst = {}): void {
    const { speed = 4, up = 4, size = 0.12, life = 0.8, gravity = 14, spread = 0.3 } = options;
    const ground = this.heightAt(at.x, at.z);
    for (let i = 0; i < n; i++) {
      const p = this.pool.take(colors);
      if (!p) return;
      const angle = random(0, Math.PI * 2);
      const v = random(0.3, 1) * speed;
      p.x = at.x + random(-spread, spread);
      p.ground = ground;
      p.y = Math.max(0.05, at.y + random(-spread, spread));
      p.z = at.z + random(-spread, spread);
      p.vx = Math.cos(angle) * v;
      p.vy = random(0.3, 1) * up;
      p.vz = Math.sin(angle) * v;
      p.size = size * random(0.6, 1.4);
      p.life = life * random(0.7, 1.3);
      p.gravity = gravity;
    }
  }

  update(): void {
    const { pool, object } = this;
    const { delta } = frame;
    pool.step();
    for (let i = 0; i < pool.count; i++) {
      const p = pool.list[i]!;
      p.vy -= p.gravity * delta;
      p.x += p.vx * delta;
      p.y += p.vy * delta;
      p.z += p.vz * delta;
      if (p.y < 0.05 && p.gravity > 2) {
        p.y = 0.05;
        p.vx *= 0.4;
        p.vy *= -0.4;
        p.vz *= 0.4;
      }
      dummy.position.set(p.x, p.ground + p.y, p.z);
      dummy.scale.setScalar(p.size * (1 - (p.age / p.life) ** 2));
      dummy.rotation.set(p.age * 5, p.age * 3, 0);
      dummy.updateMatrix();
      object.setMatrixAt(i, dummy.matrix);
      object.setColorAt(i, p.color);
    }
    object.count = pool.count;
    object.visible = pool.count > 0;
    object.instanceMatrix.needsUpdate = true;
    if (object.instanceColor) object.instanceColor.needsUpdate = true;
  }
  dispose(): void {
    this.object.geometry.dispose();
    (this.object.material as MeshLambertMaterial).dispose();
    this.object.dispose();
  }
}

/** A soft light round a lamp or a fire. It costs almost nothing, so there can be many. */
export interface Halo extends Point {
  readonly color: Color;
  size: number;
  /** Also glows a little by day. */
  always: boolean;
  phase: number;
}
const MAX_HALOS = 90;
const MAX_POINT_SIZE = 400;

/** Glowing dots: sparks, embers, fireflies, and the halo round every lamp. One draw call. */
export class Sparks {
  readonly object: Points<BufferGeometry, ShaderMaterial>;
  readonly halos: Halo[] = [];
  /** Whether halos cover what is behind them. Where the camera is close to them, that would hide a fight. */
  covering = true;
  private readonly pool = new Pool(220);
  private readonly heightAt: HeightAt;

  constructor(heightAt: HeightAt) {
    this.heightAt = heightAt;
    const room = this.pool.list.length + MAX_HALOS;
    const geometry = new BufferGeometry();
    for (const [name, size] of [
      ['position', 3],
      ['tint', 3],
      ['size', 1],
      ['cover', 1],
    ] as const)
      geometry.setAttribute(
        name,
        new BufferAttribute(new Float32Array(room * size), size).setUsage(DynamicDrawUsage),
      );
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      // Light is added. A halo also takes the place of what is behind it, or orange on grass turns green.
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      uniforms: { pixels: { value: 1 } },
      vertexShader: `
        attribute vec3 tint;
        attribute float size, cover;
        uniform float pixels;
        varying vec3 vColor;
        varying float vCover;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * view;
          // A halo reaches in front of the lamp it belongs to.
          // The lower the camera, the further, or the ground would cut off its bottom.
          float steep = clamp(viewMatrix[1][2], .25, .95);
          float reach = max(.55, .5 * sqrt(1. - steep * steep) / steep);
          vec4 near = projectionMatrix * (view + vec4(0., 0., size * reach, 0.));
          gl_Position.z = near.z / near.w * gl_Position.w;
          float close = smoothstep(2.5, 8., gl_Position.w);
          vColor = tint * close;
          // Seen from the side it would hide what stands behind it, so there it only adds light.
          vCover = cover * close * smoothstep(.45, .7, viewMatrix[1][2]);
          gl_PointSize = min(${MAX_POINT_SIZE}., size * pixels * projectionMatrix[1][1] / gl_Position.w);
        }`,
      fragmentShader: `
        varying vec3 vColor;
        varying float vCover;
        void main() {
          float k = max(0., 1. - length(gl_PointCoord - .5) * 2.);
          float soft = k * k * (3. - 2. * k);
          float light = mix(k * k + smoothstep(.75, 1., k) * .9, soft, smoothstep(0., .1, vCover));
          gl_FragColor = vec4(vColor * light, 1.);
          #include <colorspace_fragment>
          gl_FragColor.a = min(1., vCover * soft);
        }`,
    });
    this.object = new Points(geometry, material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 5;
  }

  add(
    at: Point,
    color: Colors,
    options: {
      velocity?: readonly [number, number, number];
      size?: number;
      life?: number;
      wander?: number;
    } = {},
  ): void {
    const p = this.pool.take(color);
    if (!p) return;
    const { velocity = [0, 0, 0], size = 0.3, life = 1, wander = 0 } = options;
    p.x = at.x;
    p.y = at.y;
    p.ground = this.heightAt(at.x, at.z);
    p.z = at.z;
    [p.vx, p.vy, p.vz] = velocity;
    p.size = size;
    p.life = life;
    p.gravity = 0;
    p.wander = wander;
  }
  burst(at: Point, colors: Colors, n: number, options: Omit<Burst, 'spread'> = {}): void {
    const { speed = 4, up = 3, size = 0.35, life = 0.7, gravity = 6 } = options;
    const ground = this.heightAt(at.x, at.z);
    for (let i = 0; i < n; i++) {
      const p = this.pool.take(colors);
      if (!p) return;
      const angle = random(0, Math.PI * 2);
      const v = random(0.3, 1) * speed;
      p.x = at.x;
      p.y = at.y;
      p.ground = ground;
      p.z = at.z;
      p.vx = Math.cos(angle) * v;
      p.vy = random(-0.2, 1) * up;
      p.vz = Math.sin(angle) * v;
      p.size = size * random(0.6, 1.3);
      p.life = life * random(0.6, 1.2);
      p.gravity = gravity;
    }
  }

  /** `glow` is how dark it is, 0 to 1. `pixels` is the height of the picture. */
  update(glow: number, pixels: number): void {
    const { pool, halos, object } = this;
    const { time, delta } = frame;
    const positions = object.geometry.getAttribute('position') as BufferAttribute;
    const tints = object.geometry.getAttribute('tint') as BufferAttribute;
    const sizes = object.geometry.getAttribute('size') as BufferAttribute;
    const covers = object.geometry.getAttribute('cover') as BufferAttribute;
    const dark = Math.max(0, (glow - 0.3) / 0.7);
    object.material.uniforms.pixels!.value = pixels * 0.5;
    let n = 0;
    for (const h of halos) {
      if (n >= MAX_HALOS) break;
      const flicker = 0.86 + 0.14 * Math.sin(time * 9 + h.phase) * Math.sin(time * 5.3 + h.phase * 2);
      const k = (h.always ? 0.35 + 0.65 * dark : dark) * flicker * 0.5;
      positions.setXYZ(n, h.x, this.heightAt(h.x, h.z) + h.y, h.z);
      tints.setXYZ(n, h.color.r * k, h.color.g * k, h.color.b * k);
      covers.setX(n, this.covering ? k * 0.65 : 0);
      sizes.setX(n++, h.size);
    }
    pool.step();
    for (let i = 0; i < pool.count; i++) {
      const p = pool.list[i]!;
      p.vy -= p.gravity * delta;
      p.x += p.vx * delta;
      p.y += p.vy * delta;
      p.z += p.vz * delta;
      const part = p.age / p.life;
      let k = 1 - part ** 2;
      if (p.wander) {
        p.x += Math.sin(p.age * 1.3 + p.phase) * p.wander * delta;
        p.y += Math.sin(p.age * 1.7 + p.phase) * p.wander * 0.5 * delta;
        p.z += Math.cos(p.age * 1.1 + p.phase * 2) * p.wander * delta;
        k = Math.sin(Math.PI * part) * (0.6 + 0.4 * Math.sin(p.age * 6 + p.phase));
      }
      positions.setXYZ(n, p.x, p.ground + p.y, p.z);
      tints.setXYZ(n, p.color.r * k, p.color.g * k, p.color.b * k);
      covers.setX(n, 0);
      sizes.setX(n++, p.size);
    }
    object.geometry.setDrawRange(0, n);
    positions.needsUpdate = tints.needsUpdate = sizes.needsUpdate = covers.needsUpdate = true;
  }
  dispose(): void {
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
