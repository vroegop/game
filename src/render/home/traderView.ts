import { Group } from 'three';
import { overlay } from '../../app/overlay';
import { DOCK } from '../../core/home/sea';
import { STALL, TRADER_BERTH } from '../../core/home/trader';
import { angleDelta, distance } from '../../core/math';
import { SAILBOAT_DECK, sailboat } from '../craft/sailboat';
import { Rig } from '../craft/sails';
import { stall, STALL_LAMP } from '../craft/stall';
import { Figure } from '../engine/figure';
import { ease, frame, now, random, shaderStorm } from '../engine/frame';
import { bake, build } from '../engine/geometry';
import type { Stage, Tween, View } from '../engine/stage';
import { palette } from '../palette';
import { SIGNS_FROM } from './overviewView';

const DRAWN = 60;
const DRAWN_ABOVE = 110;
const SIGN_DISTANCE = 16;
/** Height of its deck above the ground. */
const DECK = 0.52;
const SAILS_OFF = { seconds: 11, paces: 62 };

/** The trader with their stall beside the dock, and the boat they came in. */
export class TraderView implements View {
  private readonly stage: Stage;
  private readonly boat: Group;
  private readonly rig: Rig;
  private readonly stand: Group;
  private readonly figure: Figure;
  private isHere = false;
  private darken: (() => void) | null = null;
  private leaving: Tween | null = null;
  /** How far the boat is on its way out, 0 to 1. */
  private gone = 0;

  constructor(stage: Stage) {
    this.stage = stage;
    const { trader } = stage.game.home.surprises;
    const { hull, sails } = sailboat(palette.trader.sails, palette.trader.hull);
    this.rig = new Rig(sails);
    this.boat = new Group().add(build(bake(hull)), this.rig.object);
    this.stand = build(stall(stage.models));
    // The shadow of the awning covers those of what lies under it.
    this.stand.children.slice(2).forEach((part) => (part.castShadow = false));
    this.stand.position.set(STALL.x, 0, STALL.z);
    this.stand.rotation.y = STALL.turn;
    this.figure = new Figure(stage.models, trader.body, 'hoarder');
    stage.root.add(this.boat, this.stand, this.figure.object);
    this.show(false);
    this.boat.visible = false;
    stage.on('traderLeft', () => this.leave());
    stage.on('traded', () => {
      const { x, z } = trader.body.position;
      stage.sparks.burst({ x, y: 1.8, z }, [palette.gold, palette.goldLight], 20, { up: 5 });
    });
  }

  update(): void {
    const { stage, boat, figure, stand } = this;
    const { surprises, hero } = stage.game.home;
    const { trader } = surprises;
    if (!!trader.today !== this.isHere) this.show(!!trader.today);
    if (!this.isHere && !this.leaving) return void overlay.place('trader', null);
    const { time } = frame;
    const rough = 1 + shaderStorm.value * 3;
    const out = this.gone * SAILS_OFF.paces;
    const heading = DOCK.heading + 0.12;
    boat.position.set(
      TRADER_BERTH.x + Math.sin(heading) * out,
      DECK - SAILBOAT_DECK + Math.sin(time * 1.5 + 2) * 0.04 * rough,
      TRADER_BERTH.z + Math.cos(heading) * out,
    );
    boat.rotation.set(
      Math.sin(time * 1.2) * 0.016 * rough,
      heading,
      Math.sin(time * 1.05 + 2) * 0.024 * rough + Math.sin(this.gone * Math.PI) * 0.09,
      'YXZ',
    );
    this.rig.update(angleDelta(heading, stage.game.home.wind.heading), this.leaving ? 1 : 0);
    if (this.leaving && this.gone > 0.02 && now(9)) this.foam(heading);
    if (!this.isHere) return void overlay.place('trader', null);
    const away = distance(STALL, hero.position);
    const drawn = away < (stage.overview ? DRAWN_ABOVE : DRAWN);
    figure.object.visible = stand.visible = drawn;
    if (drawn) figure.update();
    const above = stage.overview > SIGNS_FROM;
    const { x, z } = trader.body.position;
    const news = trader.today!.gift !== null || !trader.met;
    const calls = !above && news && away < SIGN_DISTANCE && !stage.game.home.night.now;
    overlay.place('trader', calls ? stage.toScreen(x, 3.3, z) : null);
  }

  private show(here: boolean): void {
    const { stage } = this;
    this.isHere = here;
    this.figure.object.visible = this.stand.visible = here;
    this.darken?.();
    this.darken = null;
    if (!here) return;
    stage.stop(this.leaving);
    this.leaving = null;
    this.gone = 0;
    this.boat.visible = true;
    const [side, y, out] = STALL_LAMP;
    const [sin, cos] = [Math.sin(STALL.turn), Math.cos(STALL.turn)];
    this.darken = stage.halo(
      { x: STALL.x + cos * side + sin * out, y, z: STALL.z - sin * side + cos * out },
      palette.lamp,
      4,
    );
  }
  /** The stall goes on board, and the boat sails off into the evening. */
  private leave(): void {
    const { stage } = this;
    stage.dust({ x: STALL.x, y: 0.6, z: STALL.z }, 16, 0.42);
    this.leaving = stage.tween(
      SAILS_OFF.seconds,
      (k) => (this.gone = ease.inOut(k)),
      () => {
        this.leaving = null;
        this.boat.visible = false;
      },
    );
  }
  private foam(heading: number): void {
    const { x, z } = this.boat.position;
    for (const side of [-1, 1])
      this.stage.chips.burst(
        {
          x: x + Math.cos(heading) * side * 1.3 + Math.sin(heading) * random(-2, 3),
          y: -0.45,
          z: z - Math.sin(heading) * side * 1.3 + Math.cos(heading) * random(-2, 3),
        },
        palette.homeSea.foam,
        1,
        { speed: 0.7, up: 1.1, size: 0.15, life: 0.6, gravity: 5 },
      );
  }
}
