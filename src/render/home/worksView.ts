import { overlay } from '../../app/overlay';
import { pops } from '../../app/pops';
import { LANDMARK_SPOTS } from '../../core/home/layout';
import type { Station } from '../../core/home/works';
import type { Vec2 } from '../../core/math';
import { lanesOf, partOf } from '../../core/rules/workQueue';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** How high the sign hangs. The mill has it over its door, where the player fills it. */
const SIGN = { furnace: 3.3, mill: 3.9, loom: 2.7 } as const;

/** What furnaces, looms and the mill tell: a sign with the queue, how far things are, and what is done. */
export class WorksView implements View {
  private readonly stage: Stage;
  constructor(stage: Stage) {
    this.stage = stage;
    stage.on('jobsDone', ({ station }) => {
      const { x, z } = this.doorOf(station);
      if (station.id === 'furnace')
        stage.sparks.burst({ x, y: 1.2, z }, palette.furnaceSparks, 14, { speed: 3, up: 5 });
      else this.dust({ x, z });
    });
    stage.on('jobAdded', ({ station }) => {
      if (station.id === 'mill') stage.after(0.4, () => this.dust(this.doorOf(station)));
    });
    stage.on('jobStored', ({ station, good }) => {
      const { x, z } = this.doorOf(station);
      const at = stage.toScreen(x, 1.4, z);
      if (at) pops.emit('fly', { ...at, picture: good });
    });
    stage.on('barMore', ({ station }) => {
      const { x, z } = this.doorOf(station);
      stage.sparks.burst({ x, y: 1.3, z }, [palette.gold, palette.goldLight], 18, { speed: 4, up: 5 });
    });
    stage.on('stationGrown', ({ station }) => {
      const { x, z } = this.doorOf(station);
      stage.sparks.burst({ x, y: 1.6, z }, [palette.gold, palette.goldLight], 26, { speed: 4, up: 5 });
      stage.dust({ x, y: 0.2, z }, 10, 0.22);
    });
  }

  update(): void {
    const { works } = this.stage.game.home;
    const { open } = works;
    for (const station of works.list) {
      const { id, key, work } = station;
      const { x, z } = this.signOf(station);
      const sign = `works-${key}`;
      overlay.place(sign, this.stage.toScreen(x, SIGN[id], z));
      if (!work.queue.length) continue;
      overlay.get(sign)?.style.setProperty('--part', partOf(work, 0).toFixed(3));
      if (open?.work !== work) continue;
      for (let lane = 0; lane < lanesOf(work); lane++)
        overlay.get(`working-${lane}`)?.style.setProperty('--part', partOf(work, lane).toFixed(3));
    }
  }

  /** The sign of the mill hangs on the side of its fire, and does not follow the hero around. */
  private signOf({ id, x, z }: Station): Vec2 {
    const { fire } = LANDMARK_SPOTS.mill;
    return id === 'mill' ? this.stage.game.home.repairs.edgeOf('mill', fire) : { x, z };
  }
  /** Where the hero uses it. A furnace is small enough to be its own door. */
  private doorOf({ id, x, z }: Station): Vec2 {
    return id === 'mill' ? this.stage.game.home.repairs.edgeOf('mill') : { x, z };
  }
  private dust({ x, z }: Vec2): void {
    this.stage.chips.burst({ x, y: 1.2, z }, [palette.flour.sack, palette.white], 8, {
      speed: 1.4,
      up: 1.6,
      size: 0.16,
      gravity: 1,
    });
  }
}
