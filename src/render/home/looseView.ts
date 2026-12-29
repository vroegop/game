import type { Object3D } from 'three';
import type { Loose } from '../../core/home/loose';
import { ease } from '../engine/frame';
import { goods } from '../craft/goods';
import { Group } from 'three';
import type { Stage, View } from '../engine/stage';

/** Things on the ground, things that fly to the hero, and things that the hero throws somewhere. */
export class LooseView implements View {
  private readonly stage: Stage;
  private readonly shown = new Map<Loose, Object3D>();
  private readonly gone = new Set<Loose>();

  constructor(stage: Stage) {
    this.stage = stage;
    stage.on('tossed', ({ good, from, to, height, delay }) =>
      stage.after(Math.max(delay, 0.001), () => {
        const object = new Group().add(goods(stage.models, good));
        stage.root.add(object);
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
    const { root, models, game } = this.stage;
    this.gone.clear();
    for (const loose of this.shown.keys()) this.gone.add(loose);
    for (const loose of game.home.loose) {
      this.gone.delete(loose);
      let object = this.shown.get(loose);
      if (!object) {
        object = new Group().add(goods(models, loose.what));
        object.rotation.y = loose.turn;
        this.shown.set(loose, object);
        root.add(object);
      }
      object.position.set(loose.x, loose.y, loose.z);
      const appear = loose.age < 0.45 && !loose.own ? ease.back(loose.age / 0.45) : 1;
      const vanish = loose.taken === null ? 1 : Math.exp(-3 * loose.taken);
      object.scale.setScalar(Math.max(0.01, appear * vanish));
    }
    for (const loose of this.gone) {
      root.remove(this.shown.get(loose)!);
      this.shown.delete(loose);
    }
  }
}
