import { ENTRANCE, SWING } from '../data';
import { distance } from '../math';
import { Body } from '../sim/body';
import { doorstepOf, rubbleAt, type Dungeons } from './dungeons';
import type { HomeSim } from './home';

/** Somebody further away than this does not see it work. */
const SEEN = 30;
/** Seconds between two blows. */
const PAUSE = 0.35;

/** Rattle with a pickaxe, in front of the rubble that no helper has time for. It wants company down there. */
export class Digger {
  readonly body = new Body({ x: 0, z: 0 });
  private readonly home: HomeSim;
  private readonly dungeons: Dungeons;
  private wait = 0;

  constructor(home: HomeSim, dungeons: Dungeons) {
    this.home = home;
    this.dungeons = dungeons;
    this.body.hidden = true;
  }

  step(dt: number): void {
    const { body, home, dungeons } = this;
    const id = home.crew.rattleAt;
    // It cannot be in two places that the player sees.
    const isSeen = id && !dungeons.scout.isHere && distance(rubbleAt(id), home.hero.position) < SEEN;
    if (!isSeen) {
      if (!body.hidden) body.stop();
      body.hidden = true;
      return;
    }
    const at = rubbleAt(id);
    const front = doorstepOf(id);
    // A little to the side, so the player can stand there too.
    const side = ENTRANCE.rubble * 1.3;
    const turn = ENTRANCE.turn + Math.PI / 2;
    const spot = { x: front.x + Math.sin(turn) * side, z: front.z + Math.cos(turn) * side };
    if (body.hidden || distance(body.position, spot) > 0.01) body.place(spot);
    body.hidden = false;
    body.begin();
    body.look(at);
    body.move('idle');
    this.wait -= dt;
    if (!body.busy && this.wait <= 0) {
      body.perform('mine', {
        speed: SWING.mine,
        onImpact: () => home.events.emit('rubbleBlow', { id, at }),
        onDone: () => (this.wait = PAUSE),
      });
    }
    body.step(dt);
  }
}
