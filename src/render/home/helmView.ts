import { BoxGeometry, MeshBasicMaterial } from 'three';
import { overlay } from '../../app/overlay';
import type { Flock } from '../engine/flock';
import { smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** Marks on the water, from the bow on, and the paces between them. */
const MARKS = 9;
const APART = 1.05;
/** Just above the sea. */
const LEVEL = -0.47;
/** The wheel turns this far, in radians, and the mark on its rim this far. */
const WHEEL = 2.6;
const RIM = 1.15;

/** Where the boat goes with the rudder as it is: marks on the water ahead, and the wheel on the screen. */
export class HelmView implements View {
  private readonly stage: Stage;
  private readonly marks: Flock;
  private readonly material = new MeshBasicMaterial({
    color: palette.homeSea.foam,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  private shown = 0;

  constructor(stage: Stage) {
    this.stage = stage;
    const mark = new BoxGeometry(0.17, 0.02, 0.6);
    this.marks = stage.flock([[mark, this.material]], { room: MARKS, cast: false, receive: false });
    for (let i = 0; i < MARKS; i++) this.marks.add(0, -9, 0, 0, 0.01);
  }

  update(): void {
    const { boat, input } = this.stage.game.home;
    const { aboard, rudder, sail, body, turning, speed } = boat;
    const wanted = aboard && sail && (input.amount || Math.abs(rudder) > 0.05) ? 1 : 0;
    this.shown += (wanted - this.shown) * smooth(6);
    if (this.shown > 0.02 || wanted) this.lay(body.position, body.heading, turning / Math.max(1.2, speed));
    else if (this.shown) {
      this.shown = 0;
      for (let i = 0; i < MARKS; i++) this.marks.hide(i);
    }
    const wheel = overlay.get('helm-wheel');
    if (!wheel) return;
    wheel.style.rotate = `${(rudder * WHEEL).toFixed(3)}rad`;
    const mark = overlay.get('helm-mark');
    if (mark) mark.style.rotate = `${(rudder * RIM).toFixed(3)}rad`;
  }

  /** `bend` is how far the course turns with every pace. */
  private lay(from: { x: number; z: number }, heading: number, bend: number): void {
    const { info, id } = this.stage.game.home.boat;
    const bow = id === 'raft' ? 2.6 : info.berth + 1.3;
    let x = from.x + Math.sin(heading) * bow;
    let z = from.z + Math.cos(heading) * bow;
    let course = heading;
    for (let i = 0; i < MARKS; i++) {
      course += bend * APART;
      x += Math.sin(course) * APART;
      z += Math.cos(course) * APART;
      this.marks.set(i, x, LEVEL, z, course, this.shown * (1 - (i / MARKS) * 0.65));
    }
  }

  dispose(): void {
    this.material.dispose();
  }
}
