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
import { palette } from '../palette';
import { Figure } from '../engine/figure';
import { BasketHand } from './basketHand';
import type { Stage, View } from '../engine/stage';

/** Paces between the hero and a helper with a sign. */
const SIGN_DISTANCE = 11;
export const LOOKS_OF: Record<PersonId, CharacterId> = {
  fern: 'farmerA',
  bram: 'farmerB',
  poppy: 'witch',
  torben: 'engineer',
  wren: 'druid',
  kiri: 'shipwright',
  idris: 'goldsmith',
  hana: 'weaver',
  moss: 'gardener',
  nils: 'iceFisher',
  runa: 'runecarver',
};

export class HelpersView implements View {
  private readonly stage: Stage;
  private readonly figures = new Map<
    Helper,
    { figure: Figure; holding: DutyId | 'hammer' | null; basket: BasketHand }
  >();

  constructor(stage: Stage) {
    this.stage = stage;
    stage.on('helperBrought', ({ helper, goods }) => {
      const { x, z } = helper.body.position;
      const at = stage.toScreen(x, 2.7, z);
      if (at) pops.emit('float', { ...at, text: `+${listOf(goods)}`, tone: 'plain' });
    });
    stage.on('helperBlow', ({ at, site, helper }) => {
      const { x, z } = helper.body.position;
      // On the side of the helper, where the hammer lands.
      const d = distance(at, helper.body.position) || 1;
      const k = 0.7 / d;
      const chip = { x: x + (at.x - x) * k, y: 0.9, z: z + (at.z - z) * k };
      if (stage.sees(chip, 2))
        stage.chips.burst(chip, site === 'gate' || site === 'mine' ? palette.stone : palette.wood, 5, {
          speed: 2.6,
          up: 2.6,
          size: 0.13,
        });
    });
    stage.on('helperFreed', ({ from, to }) => {
      for (const { x, z } of [from, to]) stage.dust({ x, y: 0.3, z }, 10, 0.4);
    });
  }
  update(): void {
    const { models, game } = this.stage;
    game.home.helpers.forEach((helper) => {
      let shown = this.figures.get(helper);
      if (!shown) {
        const figure = new Figure(models, helper.body, LOOKS_OF[helper.id]);
        shown = { figure, holding: null, basket: new BasketHand(models, figure) };
        this.figures.set(helper, shown);
        this.stage.stand(shown.figure.object);
      }
      const holding = helper.hasHammer ? 'hammer' : helper.carrying;
      if (holding !== shown.holding) {
        shown.holding = holding;
        const thing = holding === 'hammer' ? models.make('hammer') : holding && inHand(models, holding);
        shown.figure.hold('right', thing);
      }
      if (helper.asleep) snore(this.stage, helper.body);
      shown.figure.update();
      shown.basket.update(helper.basket);
      this.placeSign(helper);
    });
  }
  /** What they do hangs above their head, for a player who is close enough to wonder. */
  private placeSign(helper: Helper): void {
    const { stage } = this;
    const { hero } = stage.game.home;
    const { x, z } = helper.body.position;
    const sign = `helper-${helper.owner}`;
    // What they build has a sign of its own.
    const isNear =
      !helper.isBuilding &&
      !helper.body.hidden &&
      (stage.overview > SIGNS_FROM || distance(helper.body.position, hero.position) < SIGN_DISTANCE);
    overlay.place(sign, isNear ? stage.toScreen(x, 2.75, z) : null);
    if (!isNear) return;
    const { activity } = helper;
    const part =
      activity.what === 'gather' ? helper.ready[activity.duty] % 1 : activity.what === 'bring' ? 1 : 0;
    overlay.get(sign)?.style.setProperty('--part', part.toFixed(3));
  }
}
