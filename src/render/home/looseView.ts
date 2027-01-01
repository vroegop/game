import type { LooseId } from '../../core/data';
import type { Loose } from '../../core/home/loose';
import { clamp, distance } from '../../core/math';
import type { Flock } from '../engine/flock';
import { ease } from '../engine/frame';
import { bake } from '../engine/geometry';
import { goods } from '../craft/goods';
import { Group } from 'three';
import type { Stage, View } from '../engine/stage';

/** Things on the ground, things that fly to the hero, and things that the hero throws somewhere. */
export class LooseView implements View {
  private readonly stage: Stage;
  private readonly shown = new Map<Loose, number>();
  private readonly flocks = new Map<LooseId, Flock>();
  private readonly gone = new Set<Loose>();

  constructor(stage: Stage) {
    this.stage = stage;
    stage.on('tossed', ({ good, from, to, height, delay }) =>
      stage.after(Math.max(delay, 0.001), () => {
        const object = new Group().add(goods(stage.models, good));
        stage.stand(object);
        stage.tween(
          0.32,
          (k) => {
            object.position.set(
              from.x + (to.x - from.x) * k,
              from.y + (to.y - from.y) * k + Math.sin(k * Math.PI) * height,
              from.z + (to.z - from.z) * k,
            );
            object.rotation.y = k * 5;
          },
          () => stage.root.remove(object),
        );
      }),
    );
  }

  update(): void {
    const { eyes, game } = this.stage;
    const hero = game.home.hero.position;
    this.gone.clear();
    for (const loose of this.shown.keys()) this.gone.add(loose);
    for (const loose of game.home.loose) {
      this.gone.delete(loose);
      const flock = this.flock(loose.what);
      let slot = this.shown.get(loose);
      if (slot === undefined) this.shown.set(loose, (slot = flock.add(0, 0, 0)));
      const appear = loose.age < 0.45 && !loose.own ? ease.back(loose.age / 0.45) : 1;
      const vanish = loose.taken === null ? 1 : Math.exp(-3 * loose.taken);
      // Right before the eyes of a hunter it goes to the bag at the hip, small and below the view.
      const near = eyes && loose.taken !== null ? eyes * clamp(2.2 - distance(loose, hero) * 0.55, 0, 1) : 0;
      const size = Math.max(0.01, appear * vanish * (1 - 0.75 * near));
      flock.set(slot, loose.x, loose.y * (1 - 0.8 * near), loose.z, loose.turn, size);
    }
    for (const loose of this.gone) {
      this.flock(loose.what).remove(this.shown.get(loose)!);
      this.shown.delete(loose);
    }
  }

  /** All goods of one kind are drawn together. */
  private flock(what: LooseId): Flock {
    let flock = this.flocks.get(what);
    if (!flock) {
      flock = this.stage.flock(bake(new Group().add(goods(this.stage.models, what))));
      this.flocks.set(what, flock);
    }
    return flock;
  }
}
