import { buildSign, overlay } from '../../app/overlay';
import { isDungeon } from '../../core/data';
import { distance } from '../../core/math';
import { shortTime } from '../../ui/time';
import { SIGNS_FROM } from './overviewView';
import type { Stage, View } from '../engine/stage';

/** Paces from which the player sees how far it is. */
const SIGN_DISTANCE = 16;
/** Above the head of whoever builds there. Rubble lies in front of a crypt, which is higher. */
const HEIGHT = 3.6;
const CRYPT_HEIGHT = 4.4;

/** Signs above what helpers build, with how far it is and the time that is left. */
export class BuildsView implements View {
  private readonly stage: Stage;
  constructor(stage: Stage) {
    this.stage = stage;
  }

  update(): void {
    const { stage } = this;
    const { crew, hero } = stage.game.home;
    for (const build of crew.list) {
      const { id } = build;
      const sign = buildSign(id);
      const at = crew.edgeOf(id);
      // From high up the place itself has a sign.
      const isNear = distance(at, hero.position) < SIGN_DISTANCE && stage.overview < SIGNS_FROM;
      overlay.place(sign, isNear ? stage.toScreen(at.x, isDungeon(id) ? CRYPT_HEIGHT : HEIGHT, at.z) : null);
      const element = isNear && overlay.get(sign);
      if (!element) continue;
      element.style.setProperty('--part', crew.partOf(build).toFixed(3));
      const time = element.querySelector('b')!;
      const text = crew.isGoing(build) ? shortTime(crew.timeLeft(build)) : '';
      if (time.textContent !== text) time.textContent = text;
    }
  }
}
