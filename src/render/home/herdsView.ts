import type { Group } from 'three';
import { COW } from '../../core/data';
import type { Cow, Herd } from '../../core/home/herds';
import { angleDelta, damp, distance, lerp } from '../../core/math';
import { dial } from '../craft/marks';
import { HerdMesh } from '../engine/animals';
import { frame } from '../engine/frame';
import { isHidden } from '../engine/sight';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** Paces between the hero and a herd that is drawn, from close by and from high above. */
const DRAWN = 48;
const DRAWN_ABOVE = 90;
/** From here on shadows are too small to see. */
const NO_SHADOWS = 0.5;
/** How large the bucket is, and how far from the hero. */
const BUCKET = 0.8;
const BUCKET_FROM = 0.62;
/** Paces a second at which the feet of the clips stay in their place. */
const STRIDE = { walk: 1.08, run: 4.6 };

interface Drawn {
  readonly herd: Herd;
  readonly shape: HerdMesh;
  readonly blows: number[];
  readonly gone: boolean[];
}

/** Every herd is one mesh. It is made when the hero first comes near. */
export class HerdsView implements View {
  private readonly stage: Stage;
  private readonly drawn = new Map<Herd, Drawn>();
  private readonly ring = dial();
  private readonly bucket: Group;
  private part = 1;

  constructor(stage: Stage) {
    this.stage = stage;
    this.bucket = stage.models.make('bucket', BUCKET);
    this.bucket.visible = this.ring.visible = false;
    stage.stand(this.bucket);
    stage.lay(this.ring);
  }

  private make(herd: Herd, number: number): Drawn {
    const { cows: coats } = palette;
    // Most cows of a herd look alike.
    const shape = new HerdMesh(
      this.stage.models.cow,
      herd.cows.map((_, i) => coats[(number + (i % 3 === 2 ? 1 : 0)) % coats.length]!),
    );
    herd.cows.forEach((cow, i) => {
      const root = shape.root(i);
      // Not all are as large.
      root.scale.setScalar(0.94 + ((cow.number * 7) % 5) * 0.03);
      root.visible = false;
      this.stage.stand(root);
    });
    this.stage.root.add(shape.mesh);
    return { herd, shape, blows: herd.cows.map((cow) => cow.blows), gone: herd.cows.map((cow) => cow.gone) };
  }

  update(): void {
    const { stage } = this;
    const { herds, hero } = stage.game.home;
    const far = stage.overview ? DRAWN_ABOVE : DRAWN;
    herds.list.forEach((herd, number) => {
      const near = distance(herd.at, hero.position) < far;
      let drawn = this.drawn.get(herd);
      if (!near && !drawn) return;
      if (!drawn) this.drawn.set(herd, (drawn = this.make(herd, number)));
      this.draw(drawn, near);
    });
    this.drawRing(herds.hunted);
    this.drawBucket(herds.milking);
  }
  private draw({ herd, shape, blows, gone }: Drawn, near: boolean): void {
    const { stage } = this;
    const { mesh } = shape;
    const sphere = mesh.boundingSphere!;
    // Around all that are there.
    let [x, z, n] = [0, 0, 0];
    for (const cow of herd.cows) {
      if (cow.gone) continue;
      x += cow.body.position.x;
      z += cow.body.position.z;
      n += 1;
    }
    let reach = 0;
    if (n) {
      [x, z] = [x / n, z / n];
      for (const cow of herd.cows)
        if (!cow.gone) reach = Math.max(reach, distance(cow.body.position, { x, z }));
    }
    sphere.center.set(x, stage.heightAt(x, z) + 1, z);
    sphere.radius = reach + 3;
    mesh.visible = near && n > 0 && stage.sees({ x, y: 1, z }, reach + 5);
    mesh.castShadow = stage.overview < NO_SHADOWS;
    herd.cows.forEach((cow, i) => {
      const root = shape.root(i);
      if (cow.gone !== gone[i]) {
        gone[i] = cow.gone;
        const { x: ax, z: az } = cow.body.position;
        if (cow.gone && mesh.visible) {
          stage.dust({ x: ax, y: 0.5, z: az }, 20, 0.3);
        }
      }
      const { position, previous, yaw } = cow.body;
      root.position.x = lerp(previous.x, position.x, frame.alpha);
      root.position.z = lerp(previous.z, position.z, frame.alpha);
      root.rotation.y = previous.yaw + angleDelta(previous.yaw, yaw) * frame.alpha;
      // Bones without any size leave nothing to draw.
      root.visible = !cow.gone && !isHidden(position);
      root.children[0]!.scale.setScalar(root.visible ? 1 : 0);
      this.pose(cow, i, shape, blows);
    });
    if (mesh.visible) shape.update(frame.delta);
  }
  private pose(cow: Cow, i: number, shape: HerdMesh, blows: number[]): void {
    if (cow.gone) return;
    if (cow.fallen !== null) {
      if (!shape.isPlaying(i, 'fall') && blows[i] !== -1)
        shape.play(i, 'fall', { once: true, fade: 0.1, speed: 1.25 });
      blows[i] = -1;
      return;
    }
    if (blows[i] === -1) blows[i] = cow.blows;
    if (blows[i] !== cow.blows) {
      blows[i] = cow.blows;
      const { x, z } = cow.body.position;
      this.stage.dust({ x, y: 1.1, z }, 5, 0.22);
      return shape.play(i, 'hurt', { once: true, fade: 0.06, speed: 1.3 });
    }
    if (shape.isPlaying(i, 'hurt')) return;
    const { pose } = cow;
    const speed = pose === 'walk' ? COW.walk / STRIDE.walk : pose === 'run' ? COW.run / STRIDE.run : 1;
    // Cows that graze together do not chew together.
    shape.play(i, pose, { speed, fade: 0.35, from: (cow.number * 0.37) % 1 });
  }

  /** Under the cow that is attacked, with what is left of its health. */
  private drawRing(cow: Cow | null): void {
    const { ring } = this;
    const { show, part } = ring.material.uniforms;
    if (cow) {
      const { x, z } = cow.body.position;
      if (!ring.visible) this.part = cow.health / COW.health;
      ring.position.set(x, 0.06, z);
      ring.scale.setScalar(1.75);
      this.part = damp(this.part, cow.health / COW.health, 14, frame.delta);
      part!.value = this.part;
    }
    show!.value = damp(show!.value as number, cow ? 1 : 0, 12, frame.delta);
    ring.visible = show!.value > 0.01;
  }
  /** Between the hero and the cow, a little towards its udder. */
  private drawBucket(cow: Cow | null): void {
    const { bucket, stage } = this;
    if (cow && !bucket.visible) {
      const { position: from, yaw } = cow.body;
      const { position: hero } = stage.game.home.hero;
      const away = distance(from, hero) || 1;
      const near = BUCKET_FROM / away;
      bucket.position.x = lerp(hero.x, from.x, near) - Math.sin(yaw) * 0.28;
      bucket.position.z = lerp(hero.z, from.z, near) - Math.cos(yaw) * 0.28;
      stage.pop(bucket, BUCKET);
    }
    bucket.visible = !!cow;
  }
  dispose(): void {
    for (const { shape } of this.drawn.values()) shape.dispose();
  }
}
