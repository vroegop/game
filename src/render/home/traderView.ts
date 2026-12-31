import { Group } from 'three';
import { overlay } from '../../app/overlay';
import { STALL } from '../../core/home/trader';
import { JUNO_BERTH } from '../../core/home/villageLayout';
import { angleDelta, distance } from '../../core/math';
import { SAILBOAT_DECK, sailboat } from '../craft/sailboat';
import { Rig } from '../craft/sails';
import { STALL_LAMP } from '../craft/stall';
import { Figure } from '../engine/figure';
import { frame, shaderStorm } from '../engine/frame';
import { bake, build } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { SIGNS_FROM } from './overviewView';

const DRAWN = 60;
const DRAWN_ABOVE = 110;
const SIGN_DISTANCE = 16;
/** Room for them and their shadow at the edge of the page. */
const PERSON = 3.2;
/** Height of its deck above the ground. */
const DECK = 0.52;

/** The trader behind their stall in the village, and the boat that brings their goods. */
export class TraderView implements View {
  private readonly stage: Stage;
  private readonly boat: Group;
  private readonly rig: Rig;
  private readonly figure: Figure;

  constructor(stage: Stage) {
    this.stage = stage;
    const { trader } = stage.game.home.surprises;
    const { hull, sails } = sailboat(palette.trader.sails, palette.trader.hull);
    this.rig = new Rig(sails);
    this.boat = new Group().add(build(bake(hull)), this.rig.object);
    this.figure = new Figure(stage.models, trader.body, 'hoarder');
    stage.root.add(this.boat, this.figure.object);
    const [side, y, out] = STALL_LAMP;
    const [sin, cos] = [Math.sin(STALL.turn), Math.cos(STALL.turn)];
    stage.halo(
      { x: STALL.x + cos * side + sin * out, y, z: STALL.z - sin * side + cos * out },
      palette.lamp,
      4,
    );
    stage.on('traded', () => {
      const { x, z } = trader.body.position;
      stage.sparks.burst({ x, y: 1.8, z }, [palette.gold, palette.goldLight], 20, { up: 5 });
    });
  }

  update(): void {
    const { stage, boat, figure } = this;
    const { surprises, hero, wind, night } = stage.game.home;
    const { trader } = surprises;
    const away = distance(STALL, hero.position);
    const drawn = away < (stage.overview ? DRAWN_ABOVE : DRAWN);
    boat.visible = drawn;
    figure.object.visible = drawn && stage.sees({ ...trader.body.position, y: 1 }, PERSON);
    if (!drawn) return void overlay.place('trader', null);
    if (figure.object.visible) figure.update();
    const { time } = frame;
    const rough = 1 + shaderStorm.value * 3;
    const { x: bx, z: bz, heading } = JUNO_BERTH;
    boat.position.set(bx, DECK - SAILBOAT_DECK + Math.sin(time * 1.5 + 2) * 0.04 * rough, bz);
    boat.rotation.set(
      Math.sin(time * 1.2) * 0.016 * rough,
      heading,
      Math.sin(time * 1.05 + 2) * 0.024 * rough,
      'YXZ',
    );
    this.rig.update(angleDelta(heading, wind.heading), 0);
    const above = stage.overview > SIGNS_FROM;
    const { x, z } = trader.body.position;
    const news = !!trader.today && (trader.today.gift !== null || !trader.met);
    const calls = !above && news && away < SIGN_DISTANCE && !night.now;
    overlay.place('trader', calls ? stage.toScreen(x, 3.3, z) : null);
  }
}
