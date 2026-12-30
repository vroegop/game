import type { CharacterId } from '../../assets/generated';
import type { DutyId } from '../../core/data';
import type { Helper } from '../../core/home/helpers';
import type { PersonId } from '../../core/home/strangers';
import { listOf } from '../../app/feedback';
import { overlay } from '../../app/overlay';
import { pops } from '../../app/pops';
import { inHand } from '../craft/goods';
import { distance } from '../../core/math';
import { SIGNS_FROM } from './overviewView';
import { snore } from './snore';
import { Figure } from '../engine/figure';
import type { Stage, View } from '../engine/stage';

/** Paces between the hero and a helper with a sign. */
const SIGN_DISTANCE = 11;
export const LOOKS_OF: Record<PersonId, CharacterId> = {
  fern: 'farmerA',
  bram: 'farmerB',
  poppy: 'witch',
  torben: 'engineer',
  wren: 'druid',
};

export class HelpersView implements View {
  private readonly stage: Stage;
  private readonly figures = new Map<Helper, { figure: Figure; carrying: DutyId | null }>();

  constructor(stage: Stage) {
    this.stage = stage;
    stage.on('helperBrought', ({ helper, goods }) => {
      const { x, z } = helper.body.position;
      const at = stage.toScreen(x, 2.7, z);
      if (at) pops.emit('float', { ...at, text: `+${listOf(goods)}`, tone: 'plain' });
    });
    stage.on('helperFreed', ({ from, to }) => {
      for (const { x, z } of [from, to]) stage.dust({ x, y: 0.3, z }, 10, 0.4);
    });
  }
  update(): void {
    const { models, root, game } = this.stage;
    game.home.helpers.forEach((helper) => {
      let shown = this.figures.get(helper);
      if (!shown) {
        shown = { figure: new Figure(models, helper.body, LOOKS_OF[helper.id]), carrying: null };
        this.figures.set(helper, shown);
        root.add(shown.figure.object);
      }
      if (helper.carrying !== shown.carrying) {
        shown.carrying = helper.carrying;
        shown.figure.hold('right', helper.carrying && inHand(models, helper.carrying));
      }
      if (helper.asleep) snore(this.stage, helper.body);
      shown.figure.update();
      this.placeSign(helper);
    });
  }
  /** What they do hangs above their head, for a player who is close enough to wonder. */
  private placeSign(helper: Helper): void {
    const { stage } = this;
    const { hero } = stage.game.home;
    const { x, z } = helper.body.position;
    const sign = `helper-${helper.owner}`;
    const isNear =
      stage.overview > SIGNS_FROM || distance(helper.body.position, hero.position) < SIGN_DISTANCE;
    overlay.place(sign, isNear ? stage.toScreen(x, 2.75, z) : null);
    if (!isNear) return;
    const { activity } = helper;
    const part =
      activity.what === 'gather' ? helper.ready[activity.duty] % 1 : activity.what === 'bring' ? 1 : 0;
    overlay.get(sign)?.style.setProperty('--part', part.toFixed(3));
  }
}
