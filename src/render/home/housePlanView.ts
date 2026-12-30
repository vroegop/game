import { Group } from 'three';
import { planned } from '../craft/pieces';
import { smooth } from '../engine/frame';
import { build } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { ghostly } from './ghostView';

/** The parts of a planned house that are not built yet, as a see-through sketch. */
export class HousePlanView implements View {
  private readonly stage: Stage;
  private readonly object = new Group();
  private shown = '';
  private pop = 1;

  constructor(stage: Stage) {
    this.stage = stage;
    stage.root.add(this.object);
    stage.on('housePlanned', ({ at: { x, z } }) => {
      this.pop = 0.85;
      stage.dust({ x, y: 0.2, z }, 12, 0.22);
    });
  }

  update(): void {
    const { plan, pieces, builder } = this.stage.game.home;
    const { at, left } = plan;
    // In build mode the ghost takes its place.
    this.object.visible = !!at && !(builder.active && builder.id === 'house');
    if (!at) return;
    this.pop += (1 - this.pop) * smooth(9);
    this.object.scale.setScalar(this.pop);
    const key = `${at.key},${at.turn},${pieces.version}`;
    if (key === this.shown) return;
    this.shown = key;
    this.clear();
    this.object.position.set(at.x, 0, at.z);
    if (!left.length) return;
    this.object.add(
      build(planned(left, at).map(([geometry, material]) => [geometry, ghostly(material, 'planned')])),
    );
  }
  dispose(): void {
    this.clear();
  }
  private clear(): void {
    this.object.traverse((node) => {
      if ('geometry' in node) (node.geometry as { dispose(): void }).dispose();
    });
    this.object.clear();
  }
}
