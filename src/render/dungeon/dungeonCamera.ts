import { MathUtils, Vector3 } from 'three';
import { showsCircle } from '../../app/circles';
import { controls } from '../../app/controls';
import { overlay, THREATS } from '../../app/overlay';
import { RING } from '../../core/data';
import { angleDelta, clamp, distance, headingTo, lerpAngle } from '../../core/math';
import type { Vec2 } from '../../core/math';
import type { Foe } from '../../core/dungeon/foe';
import type { DungeonRun } from '../../core/dungeon/dungeon';
import { frame, smooth } from '../engine/frame';
import { drawGleam, drawMark } from '../engine/mark';
import type { Stage, View } from '../engine/stage';
import type { FighterView } from './fighterView';
import { chestOf, headOf } from './foesView';
import { clearestYaw, type Seen } from './framing';
import type { HallsView } from './hallsView';

export const DUNGEON_FOV = 52;
/** High enough to see over the hero who stands behind them, and where the red ground ends. */
const FIGHTING_PITCH = 0.62;
/** Lower between fights, so the next door is in the picture. */
const RESTING_PITCH = 0.42;
/** Steps back when a fight gets crowded. */
const FAR = { one: 12.4, many: 14, crowd: 4 };
/** Foes within this many paces of the hero are part of the fight. */
const FIGHT = 6.5;
/** Archers and mages strike from further away. */
const FAR_FIGHT = 10.5;
/** What the camera cares about most. */
const WEIGHT = { foe: 1, striking: 2, target: 3 };
/** Radians per second. Faster than this feels like being thrown around, and bends the way that the thumb steers. */
const FASTEST_TURN = 1.6;
/** The picture moves this far from the hero to the fight, in paces. */
const LEAN = 1.1;
/** Seconds after the player looked around that the camera leaves them alone. */
const HANDS_OFF = 1.1;

/** Follows the hero from behind, and turns to whatever they fight. */
export class DungeonCamera implements View {
  /** The first door lies straight ahead. */
  yaw = Math.PI;
  private readonly stage: Stage;
  private readonly trip: DungeonRun;
  private readonly halls: HallsView;
  private readonly fighter: FighterView;
  private readonly at = new Vector3();
  private pitch = 0.45;
  private sinceLook = HANDS_OFF;
  /** Foes close to the hero. The list is used again every frame. */
  private readonly fight: (Seen & Vec2)[] = [];
  private readonly lean = new Vector3();
  private far = FAR.one;
  /** Radians per second. It starts and stops softly. */
  private turning = 0;
  /** Jumps closer for a moment on a perfect strike. */
  private kick = 0;

  constructor(stage: Stage, trip: DungeonRun, halls: HallsView, fighter: FighterView) {
    this.stage = stage;
    this.trip = trip;
    this.halls = halls;
    this.fighter = fighter;
    this.at.copy(fighter.figure.object.position);
    stage.on('perfectStrike', () => (this.kick = 0.6));
  }

  update(): void {
    this.watch();
    this.look();
    const { stage, at, yaw, pitch } = this;
    const { camera } = stage;
    const hero = this.fighter.figure.object.position;
    this.kick *= Math.exp(-8 * frame.delta);
    at.lerp(hero, smooth(12));
    const crowd = clamp((this.fight.length - 1) / (FAR.crowd - 1), 0, 1);
    this.far += (FAR.one + (FAR.many - FAR.one) * crowd - this.far) * smooth(1.5);
    const far = this.far - this.kick;
    const flat = far * Math.cos(pitch);
    const [x, z] = [at.x + this.lean.x, at.z + this.lean.z];
    camera.position.set(x - Math.sin(yaw) * flat, 1.6 + far * Math.sin(pitch), z - Math.cos(yaw) * flat);
    camera.lookAt(x + Math.sin(yaw) * 1.6, 1.5, z + Math.cos(yaw) * 1.6);
    camera.updateMatrixWorld();
    stage.lightAt(at.x + Math.sin(yaw) * 7, at.z + Math.cos(yaw) * 7);
    this.halls.clearView(hero, this.fight);
    this.drawAim();
    this.drawEdges();
  }

  /** Who is close, and how much each of them matters. The picture leans to where they stand. */
  private watch(): void {
    const { trip, fight, lean } = this;
    const { hero, target, foes } = trip;
    let n = 0;
    let [x, z, total] = [0, 0, 1];
    for (const foe of trip.result ? [] : foes) {
      const { position } = foe.body;
      const away = distance(hero.position, position);
      const reach =
        trip.weapon !== 'sword' || foe.style === 'ranged' || foe.style === 'magic' ? FAR_FIGHT : FIGHT;
      if (foe.dead || !foe.ready || away > reach) continue;
      const seen = (fight[n++] ??= { x: 0, z: 0, heading: 0, away: 0, weight: 0 });
      const matters =
        foe === target ? WEIGHT.target : foe.striking || foe.isBoss ? WEIGHT.striking : WEIGHT.foe;
      seen.heading = headingTo(hero.position, position);
      seen.away = away;
      seen.x = position.x;
      seen.z = position.z;
      seen.weight = matters * clamp((reach - away) / 2, 0, 1);
      x += (position.x - hero.position.x) * seen.weight;
      z += (position.z - hero.position.z) * seen.weight;
      total += seen.weight;
    }
    fight.length = n;
    const length = Math.max(1, Math.hypot(x, z) / total / LEAN);
    leaning.set(x / total / length, 0, z / total / length);
    lean.lerp(leaning, smooth(3));
  }

  private look(): void {
    const { look, stick } = controls;
    const { trip } = this;
    const { hero } = trip;
    this.sinceLook += frame.delta;
    if (look.x || look.y) {
      this.yaw -= look.x * 0.008;
      this.pitch = clamp(this.pitch + look.y * 0.004, 0.08, 0.8);
      this.sinceLook = 0;
      look.x = look.y = 0;
    }
    const { turning } = this;
    this.turning = 0;
    if (this.sinceLook < HANDS_OFF) return;
    const pitch = this.fight.length ? FIGHTING_PITCH : RESTING_PITCH;
    this.pitch += (pitch - this.pitch) * smooth(this.fight.length ? 2 : 0.8);
    const { boss } = trip;
    if (boss && !boss.ready) {
      // A captain is shown while it climbs up.
      this.yaw = lerpAngle(this.yaw, headingTo(hero.position, boss.body.position), smooth(4));
    } else if (this.fight.length) {
      const turn = angleDelta(this.yaw, clearestYaw(this.yaw, this.fight)) * 4;
      this.turning = turning + (clamp(turn, -FASTEST_TURN, FASTEST_TURN) - turning) * smooth(9);
      this.yaw += this.turning * frame.delta;
      return;
    } else if (boss) {
      this.yaw = lerpAngle(this.yaw, headingTo(hero.position, boss.body.position), smooth(2));
    } else if (stick.amount && !trip.result && !trip.choice) {
      this.yaw += Math.sin(Math.atan2(-stick.x, -stick.y)) * frame.delta * 1.3 * stick.amount;
    } else {
      const ahead = this.nearestFoe()?.body.position ?? trip.wayOn;
      if (ahead) this.yaw = lerpAngle(this.yaw, headingTo(hero.position, ahead), smooth(1.2));
    }
  }
  private nearestFoe(): Foe | null {
    const { foes, hero } = this.trip;
    let best: Foe | null = null;
    let shortest = Infinity;
    for (const foe of foes) {
      const d = distance(foe.body.position, hero.position);
      if (foe.dead || !foe.ready || d >= shortest) continue;
      shortest = d;
      best = foe;
    }
    return best;
  }

  /**
   * When to strike. A small arrow falls on a line above the target, and light grows on the weapon. Who wants the circle
   * gets two rings instead: strike when the outer one meets the inner one.
   */
  private drawAim(): void {
    const { trip, stage } = this;
    const { target, ring, perfect } = trip;
    const strike = overlay.get('strike');
    strike?.classList.toggle('calm', !target);
    strike?.classList.toggle('ready', perfect);
    overlay.get('leaving')?.style.setProperty('--part', String(trip.result ? 0 : Math.min(1, trip.leaving)));
    overlay.get('leaving')?.toggleAttribute('hidden', !trip.leaving || !!trip.result);
    const shown = trip.choice ? null : target;
    const isCircle = showsCircle('fights');
    if (!shown || isCircle) {
      drawMark('strike-mark', null, NO_MARK);
      drawGleam(null, 0, false);
    }
    if (!shown || !isCircle) overlay.place('aim', null);
    if (!shown) return;
    const { x, z } = shown.body.position;
    if (!isCircle) {
      const isLate = !perfect && ring > RING.from;
      const part = perfect ? 1 : isLate ? 0 : ring / RING.from;
      drawMark('strike-mark', stage.toScreen(x, headOf(shown) + 0.35, z), {
        drop: 1 - part,
        isRight: perfect,
        isLate,
      });
      return drawGleam(stage.pageOf(this.fighter.tip()), part, perfect);
    }
    overlay.place('aim', stage.toScreen(x, chestOf(shown), z));
    const aim = overlay.get('aim');
    if (!aim) return;
    const middle = (RING.from + RING.to) / 2;
    aim.style.setProperty('--size', String(Math.max(0.8, 1 + (middle - ring) * 2.6)));
    aim.style.setProperty('--shine', String(ring > RING.to ? 0.25 : 0.4 + ring * 0.6));
    aim.classList.toggle('gold', perfect);
  }

  /** Marks at the edge of the screen: who comes from behind, and the way on. */
  private drawEdges(): void {
    const { trip, stage, yaw } = this;
    const { camera } = stage;
    const hero = trip.hero.position;
    const half = Math.atan(Math.tan(MathUtils.degToRad(camera.fov / 2)) * camera.aspect) * 0.92;
    let n = 0;
    for (const foe of trip.result ? [] : trip.foes) {
      if (foe.dead || !foe.ready || n >= THREATS || distance(foe.body.position, hero) >= 9) continue;
      const angle = angleDelta(yaw, headingTo(hero, foe.body.position));
      if (Math.abs(angle) < half + 0.15) continue;
      const mark = overlay.get(`threat-${n++}`);
      if (!mark) continue;
      mark.className = `threat threat--${angle > 0 ? 'left' : 'right'}${foe.striking ? ' threat--now' : ''}`;
      mark.hidden = false;
      const down = clamp((Math.abs(angle) - half) / (Math.PI - half), 0, 1);
      mark.style.top = `${30 + down * 32}%`;
    }
    for (; n < THREATS; n++) overlay.get(`threat-${n}`)?.setAttribute('hidden', '');

    const way = overlay.get('way-on');
    if (!way) return;
    const { wayOn } = trip;
    way.hidden = !wayOn || distance(wayOn, hero) < 3;
    if (!wayOn) return;
    const angle = angleDelta(yaw, headingTo(hero, wayOn));
    way.style.setProperty('--angle', `${-angle - Math.PI / 2}rad`);
  }
}
const leaning = new Vector3();
const NO_MARK = { drop: 0, isRight: false };
