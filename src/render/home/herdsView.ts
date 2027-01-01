import type { Group } from 'three';
import { COW } from '../../core/data';
import type { Cow, Herd } from '../../core/home/herds';
import { distance, lerp } from '../../core/math';
import { HerdMesh } from '../engine/animals';
import { frame } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { drawnFrom, enclose, follow } from './herdShape';

/** How large the bucket is, and how far from the hero. */
const BUCKET = 0.8;
const BUCKET_FROM = 0.62;
/** Paces a second at which the feet of the clips stay in their place. */
const STRIDE = { walk: 1.08, run: 4.6 };

interface Drawn {
  readonly herd: Herd;
  readonly shape: HerdMesh;
  readonly gone: boolean[];
}

/** Every herd is one mesh. It is made when the hero first comes near. */
export class HerdsView implements View {
  private readonly stage: Stage;
  private readonly drawn = new Map<Herd, Drawn>();
  private readonly bucket: Group;

  constructor(stage: Stage) {
    this.stage = stage;
    this.bucket = stage.models.make('bucket', BUCKET);
    this.bucket.visible = false;
    stage.stand(this.bucket);
  }

  private make(herd: Herd): Drawn {
    const shape = new HerdMesh(
      this.stage.models.animals.cow,
      herd.cows.map(({ coat }) => palette.coats.cow[coat]!),
    );
    herd.cows.forEach((cow, i) => {
      const root = shape.root(i);
      // Not all are as large.
      root.scale.setScalar(0.94 + ((cow.number * 7) % 5) * 0.03);
      root.visible = false;
      this.stage.stand(root);
    });
    this.stage.root.add(shape.mesh);
    return { herd, shape, gone: herd.cows.map((cow) => cow.gone) };
  }

  update(): void {
    const { stage } = this;
    const { herds, hero } = stage.game.home;
    const far = drawnFrom(stage);
    herds.list.forEach((herd) => {
      const near = distance(herd.at, hero.position) < far;
      let drawn = this.drawn.get(herd);
      if (!near && !drawn) return;
      if (!drawn) this.drawn.set(herd, (drawn = this.make(herd)));
      this.draw(drawn, near);
    });
    this.drawBucket(herds.milking);
  }
  private draw({ herd, shape, gone }: Drawn, near: boolean): void {
    const { stage } = this;
    const { mesh } = shape;
    enclose(
      stage,
      shape,
      herd.cows.filter((cow) => !cow.gone).map(({ body }) => body),
      near,
    );
    herd.cows.forEach((cow, i) => {
      if (cow.gone !== gone[i]) {
        gone[i] = cow.gone;
        const { x: ax, z: az } = cow.body.position;
        if (cow.gone && mesh.visible) {
          stage.dust({ x: ax, y: 0.5, z: az }, 20, 0.3);
        }
      }
      follow(shape, i, cow.body, !cow.gone);
      this.pose(cow, i, shape);
    });
    if (mesh.visible) shape.update(frame.delta);
  }
  private pose(cow: Cow, i: number, shape: HerdMesh): void {
    if (cow.gone) return;
    if (cow.fallen !== null) {
      if (!shape.isPlaying(i, 'fall')) shape.play(i, 'fall', { once: true, fade: 0.1, speed: 1.25 });
      return;
    }
    const { pose } = cow;
    const speed = pose === 'walk' ? COW.walk / STRIDE.walk : pose === 'run' ? COW.run / STRIDE.run : 1;
    // Cows that graze together do not chew together.
    shape.play(i, pose, { speed, fade: 0.35, from: (cow.number * 0.37) % 1 });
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
