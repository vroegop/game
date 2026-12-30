import type { Helper } from '../../core/home/helpers';
import { pops } from '../../app/pops';
import { fallenBranch } from '../craft/goods';
import { snore } from './snore';
import { Figure } from '../engine/figure';
import type { Stage, View } from '../engine/stage';

export class HelpersView implements View {
  private readonly stage: Stage;
  private readonly figures = new Map<Helper, { figure: Figure; carrying: boolean }>();

  constructor(stage: Stage) {
    this.stage = stage;
    stage.on('helperBrought', ({ helper, logs }) => {
      const { x, z } = helper.body.position;
      const at = stage.toScreen(x, 2.7, z);
      if (at) pops.emit('float', { ...at, text: `+${logs} wood`, tone: 'plain' });
    });
    stage.on('helperFreed', ({ from, to }) => {
      for (const { x, z } of [from, to]) stage.dust({ x, y: 0.3, z }, 10, 0.4);
    });
  }
  update(): void {
    const { models, root, game } = this.stage;
    game.home.helpers.forEach((helper, i) => {
      let shown = this.figures.get(helper);
      if (!shown) {
        shown = { figure: new Figure(models, helper.body, i ? 'farmerB' : 'farmerA'), carrying: false };
        this.figures.set(helper, shown);
        root.add(shown.figure.object);
      }
      if (helper.carrying !== shown.carrying) {
        shown.carrying = helper.carrying;
        shown.figure.hold('right', helper.carrying ? fallenBranch(models) : null);
      }
      if (helper.asleep) snore(this.stage, helper.body);
      shown.figure.update();
    });
  }
}
