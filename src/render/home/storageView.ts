import type { Group } from 'three';
import { entries } from '../../core/data';
import { stockpile } from '../craft/stockpile';
import { build } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { FLOOR_THICKNESS } from './piecesView';

/** The storage corner: goods heap up round the chest as the player makes more room for them. */
export class StorageView implements View {
  private readonly stage: Stage;
  private pile: Group | null = null;
  private shown = '';

  constructor(stage: Stage) {
    this.stage = stage;
    stage.on('storageGrown', () => {
      this.update();
      if (this.pile) stage.pop(this.pile);
    });
  }
  update(): void {
    const { game, models } = this.stage;
    const { upgrades } = game.player.stock;
    const key = JSON.stringify(entries(upgrades));
    if (key !== this.shown) {
      this.shown = key;
      this.clear();
      this.pile = build(stockpile(models, upgrades));
      this.stage.stand(this.pile);
    }
    if (!this.pile) return;
    const { pieces, builder } = game.home;
    const chest = pieces.nearest('chest', game.home.hero.position);
    this.pile.visible = !!chest && chest !== builder.moving;
    if (!chest) return;
    this.pile.position.set(chest.x, pieces.at(`f${chest.x},${chest.z}`) ? FLOOR_THICKNESS : 0, chest.z);
    this.pile.rotation.y = (chest.turn * Math.PI) / 2;
  }
  dispose(): void {
    this.clear();
  }
  private clear(): void {
    if (!this.pile) return;
    this.stage.root.remove(this.pile);
    // The geometry is baked for this pile alone.
    this.pile.traverse((node) => 'geometry' in node && (node.geometry as { dispose(): void }).dispose());
    this.pile = null;
  }
}
