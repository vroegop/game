import { overlay } from '../../app/overlay';
import { pictureUrl } from '../../assets/pictures';
import { Figure } from '../engine/figure';
import { now, random } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { DUNGEONS } from '../../core/data';
import { atEdge, giveWay, offScreen, placeOfSign, pointFromEdge, showOnSign } from './edgeSign';

/** It is a child next to those below. */
const SIZE = 0.66;

/** The little skeleton that shows the way to a dungeon, with a trail of light in the colors of its halls. */
export class ScoutView implements View {
  private readonly stage: Stage;
  private figure: Figure | null = null;
  /** The same one, with a pickaxe. */
  private digger: Figure | null = null;

  constructor(stage: Stage) {
    this.stage = stage;
    const { scout } = stage.game.home.dungeons;
    const earth = ({ at }: { at: { x: number; z: number } }) => {
      stage.dust({ ...at, y: 0.15 }, 14, 0.35);
      stage.chips.burst({ ...at, y: 0.2 }, palette.hole, 12, { speed: 2.6, up: 4, size: 0.13 });
      if (!scout.target) return;
      const { flame } = palette.halls[DUNGEONS[scout.target].hall];
      stage.sparks.burst({ ...at, y: 0.6 }, flame, 16, { speed: 2, up: 3.5, life: 1 });
    };
    stage.on('scoutCame', earth);
    stage.on('scoutSinks', earth);
  }

  /** At the rubble that no helper has time for. */
  private dig(): void {
    const { stage } = this;
    const { digger } = stage.game.home.dungeons;
    if (this.digger) this.digger.object.visible = !digger.body.hidden;
    if (digger.body.hidden) return;
    if (!this.digger) {
      this.digger = new Figure(stage.models, digger.body, 'skeletonMinion');
      this.digger.object.scale.setScalar(SIZE);
      this.digger.hold('right', stage.models.make('pickaxe'));
      stage.stand(this.digger.object);
    }
    this.digger.update();
  }

  update(): void {
    this.dig();
    const { stage } = this;
    const { scout } = stage.game.home.dungeons;
    if (!scout.isHere) {
      if (this.figure?.object.visible) this.sign(false);
      if (this.figure) this.figure.object.visible = false;
      return;
    }
    if (!this.figure) {
      this.figure = new Figure(stage.models, scout.body, 'skeletonMinion');
      this.figure.object.scale.setScalar(SIZE);
      stage.stand(this.figure.object);
    }
    this.figure.object.visible = true;
    this.figure.update();
    const { target, doing, body } = scout;
    this.sign(doing !== 'rises' && doing !== 'sinks');
    if (!target || doing !== 'runs' || !now(16)) return;
    // Who falls behind can still see where it went.
    const { x, z } = body.position;
    const at = { x: x + random(-0.2, 0.2), y: random(0.2, 0.9), z: z + random(-0.2, 0.2) };
    stage.sparks.add(at, palette.halls[DUNGEONS[target].hall].flame, {
      ...{ velocity: [0, random(0.1, 0.4), 0], size: 0.16, life: 2.6, wander: 0.2 },
    });
  }

  /** Above its head while it calls, and on the edge of the page when it is out of the picture. */
  private sign(shown: boolean): void {
    const { stage } = this;
    const { body, doing } = stage.game.home.dungeons.scout;
    const { x, z } = body.position;
    const at = shown ? stage.toScreen(x, 1.9, z) : null;
    const isOut = at !== null && offScreen(at);
    overlay.place('scout', at && !isOut && doing !== 'runs' ? at : null);
    if (!isOut) return overlay.place('scout-edge', null);
    const sign = atEdge(at);
    // Both others matter more, and the sign of the news already gave way to the one of the quest.
    for (const name of ['edge', 'news-edge']) giveWay(sign, placeOfSign(name));
    pointFromEdge('scout-edge', at, sign);
    showOnSign('scout-edge', pictureUrl('rattle'));
  }
}
