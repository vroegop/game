import type { Object3D } from 'three';
import { overlay } from '../../app/overlay';
import type { Stranger } from '../../core/home/strangers';
import { distance } from '../../core/math';
import { Flame, hearth, Smoke } from '../craft/nature';
import { Figure } from '../engine/figure';
import { build } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { LOOKS_OF } from './helpersView';
import { SIGNS_FROM } from './overviewView';

/** Paces between the hero and a camp that is drawn. The smoke reaches the screen first. */
const DRAWN = 45;
/** From high up more of the land is in the picture. */
const DRAWN_ABOVE = 90;
const SIGN_DISTANCE = 14;

interface Camp {
  figure: Figure;
  flame: Flame;
  smoke: Smoke;
  things: Object3D[];
  darken: () => void;
}

/** People who camp in the world: a fire with a tall column of smoke, and someone beside it. */
export class StrangersView implements View {
  private readonly stage: Stage;
  private version = 0;
  private readonly camps = new Map<Stranger, Camp>();

  constructor(stage: Stage) {
    this.stage = stage;
    this.findNew();
  }

  /** Helpers to meet, and neighbours who came back to the isle. */
  private get campers(): readonly Stranger[] {
    const { strangers, folk } = this.stage.game.home;
    return [...strangers.list, ...folk.campers];
  }
  private findNew(): void {
    for (const stranger of this.campers)
      if (!this.camps.has(stranger)) this.camps.set(stranger, this.pitch(stranger));
  }

  private pitch({ id, body, fire, log }: Stranger): Camp {
    const { stage } = this;
    const figure = new Figure(stage.models, body, LOOKS_OF[id]);
    const stones = build(hearth(stage.models));
    stones.position.set(fire.x, 0, fire.z);
    const flame = new Flame();
    flame.object.position.set(fire.x, 0.25, fire.z);
    const seat = stage.models.make('woodLog', 1.05);
    seat.position.set(log.x, 0, log.z);
    seat.rotation.y = Math.atan2(log.x - fire.x, log.z - fire.z);
    const smoke = new Smoke();
    smoke.object.position.set(fire.x, 1.5, fire.z);
    const things = [figure.object, stones, flame.object, seat, smoke.object];
    stage.root.add(...things);
    const darken = stage.halo({ x: fire.x, y: 0.8, z: fire.z }, palette.fire, 5.5, true);
    return { figure, flame, smoke, things, darken };
  }

  update(): void {
    const { stage } = this;
    const { strangers, folk, hero, explorer, guide } = stage.game.home;
    if (folk.version !== this.version) {
      this.version = folk.version;
      this.findNew();
    }
    const above = stage.overview > SIGNS_FROM;
    // The quest has a sign of its own above whoever it leads to.
    const goal = above ? guide.landmark() : null;
    for (const [stranger, camp] of this.camps) {
      const { fire, body, id } = stranger;
      if (!strangers.list.some((s) => s === stranger) && !folk.campers.some((s) => s === stranger)) {
        // The fire goes out behind them.
        stage.root.remove(...camp.things);
        camp.darken();
        camp.smoke.dispose();
        stage.dust({ x: fire.x, y: 0.4, z: fire.z }, 12, 0.4);
        this.camps.delete(stranger);
        continue;
      }
      const away = distance(fire, hero.position);
      const drawn = away < (stage.overview ? DRAWN_ABOVE : DRAWN);
      for (const thing of camp.things) thing.visible = drawn;
      const { x, z } = body.position;
      const isNear = above ? explorer.knows(fire) : away < SIGN_DISTANCE;
      const calls = !stranger.promised && isNear && !(goal?.type === 'person' && goal.id === id);
      overlay.place(`stranger-${id}`, calls ? stage.toScreen(x, 2.75, z) : null);
      if (!drawn) continue;
      camp.figure.update();
      camp.flame.update();
      camp.smoke.update();
    }
  }
}
