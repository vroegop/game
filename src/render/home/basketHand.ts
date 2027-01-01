import { Group, Quaternion } from 'three';
import type { GoodId } from '../../core/data';
import { BASKET, basket } from '../craft/basket';
import type { Figure } from '../engine/figure';
import { build, type Part } from '../engine/geometry';
import type { Models } from '../engine/models';

const turn = new Quaternion();
/** Every filling is made once. */
const made = new Map<GoodId, readonly Part[]>();
function filled(models: Models, good: GoodId): readonly Part[] {
  let parts = made.get(good);
  if (!parts) made.set(good, (parts = basket(models, good)));
  return parts;
}

/** The basket of somebody who cares for animals. It hangs straight down, whatever the arm does. */
export class BasketHand {
  private readonly models: Models;
  private readonly figure: Figure;
  private holds: GoodId | null = null;
  private object: Group | null = null;

  constructor(models: Models, figure: Figure) {
    this.models = models;
    this.figure = figure;
  }
  update(good: GoodId | null): void {
    const { figure } = this;
    if (good !== this.holds) {
      this.holds = good;
      this.object = null;
      if (good) {
        const it = build(filled(this.models, good));
        it.position.y = -BASKET.hand;
        this.object = new Group().add(it);
      }
      figure.hold('left', this.object);
    }
    const { object } = this;
    if (!object?.parent || !figure.object.visible) return;
    object.parent.getWorldQuaternion(turn).invert();
    object.quaternion.copy(turn.multiply(figure.object.quaternion));
  }
}
