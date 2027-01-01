import type { CharacterId } from '../../assets/generated';
import { isDungeon } from '../../core/data';
import type { Helper } from '../../core/home/helpers';
import type { PersonId } from '../../core/home/strangers';
import { listOf } from '../../app/feedback';
import { overlay } from '../../app/overlay';
import { pops } from '../../app/pops';
import { distance } from '../../core/math';
import { SIGNS_FROM } from './overviewView';
import { snore } from './snore';
import { palette } from '../palette';
import { Figure } from '../engine/figure';
import { BasketHand } from './basketHand';
import type { Stage, View } from '../engine/stage';

/** Paces between the hero and a helper with a sign, and from where a full basket calls. */
const SIGN_DISTANCE = 13;
const CALLS_DISTANCE = 26;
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
  private readonly figures = new Map<Helper, { figure: Figure; hasHammer: boolean; basket: BasketHand }>();

  constructor(stage: Stage) {
    this.stage = stage;
    stage.on('helperGave', ({ helper, goods }) => {
      const { x, z } = helper.body.position;
      const at = stage.toScreen(x, 2.7, z);
      if (at) pops.emit('float', { ...at, text: `+${listOf(goods)}`, tone: 'plain' });
      stage.sparks.burst({ x, y: 1.2, z }, palette.hearts, 14, { speed: 2.4, up: 3.2 });
    });
    stage.on('helperBlow', ({ at, site, helper }) => {
      const { x, z } = helper.body.position;
      // On the side of the helper, where the hammer lands.
      const d = distance(at, helper.body.position) || 1;
      const k = 0.7 / d;
      const chip = { x: x + (at.x - x) * k, y: 0.9, z: z + (at.z - z) * k };
      if (stage.sees(chip, 2))
        stage.chips.burst(chip, isDungeon(site) || site === 'mine' ? palette.stone : palette.wood, 5, {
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
        shown = { figure, hasHammer: false, basket: new BasketHand(models, figure) };
        this.figures.set(helper, shown);
        this.stage.stand(shown.figure.object);
      }
      const { hasHammer } = helper;
      if (hasHammer !== shown.hasHammer) {
        shown.hasHammer = hasHammer;
        shown.figure.hold('right', hasHammer ? models.make('hammer') : null);
      }
      if (helper.asleep) snore(this.stage, helper.body);
      shown.figure.update();
      shown.basket.update(helper.basket);
      this.placeSign(helper);
    });
  }
  /** Above their head hangs what they do, and a full basket calls from further away. */
  private placeSign(helper: Helper): void {
    const { stage } = this;
    const { hero } = stage.game.home;
    const { x, z } = helper.body.position;
    const sign = `helper-${helper.owner}`;
    const reach = helper.haul ? CALLS_DISTANCE : SIGN_DISTANCE;
    // What they build has a sign of its own, and so does their menu.
    const isNear =
      (!helper.isBuilding || !!helper.haul) &&
      !helper.body.hidden &&
      stage.game.home.menu?.helper !== helper &&
      (stage.overview > SIGNS_FROM || distance(helper.body.position, hero.position) < reach);
    overlay.place(sign, isNear ? stage.toScreen(x, 2.75, z) : null);
  }
}
