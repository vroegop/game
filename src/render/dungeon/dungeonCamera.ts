import { MathUtils, Vector3 } from 'three';
import { showsCircle } from '../../app/circles';
import { controls } from '../../app/controls';
import { overlay, THREATS } from '../../app/overlay';
import { ui } from '../../app/scale';
import { RING } from '../../core/data';
import { angleDelta, clamp, distance, headingTo, lerpAngle } from '../../core/math';
import type { Vec2 } from '../../core/math';
import { isGreat, type Theme } from '../../core/dungeon/plan';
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
/** Rooms that are larger than the others: steps back, how low it looks, and where the dark begins. */
const USUAL = { back: 0, low: 0, fog: [17, 40] } as const;
const WIDE: Partial<Record<Theme, { back: number; low: number; fog: readonly [number, number] }>> = {
  racks: { back: 1.5, low: 0.04, fog: [20, 46] },
  lane: { back: 2, low: 0.02, fog: [22, 50] },
  channel: { back: 2.6, low: 0, fog: [22, 50] },
  vault: { back: 3.4, low: 0.05, fog: [28, 64] },
  glade: { back: 1.5, low: 0.04, fog: [20, 46] },
  library: { back: 1, low: 0, fog: [20, 46] },
  // Nobody sees far in the dark, and that is what the buds are for.
  grove: { back: 1.6, low: 0, fog: [13, 30] },
  thicket: { back: 3, low: -0.1, fog: [24, 52] },
  hollow: { back: 3.4, low: -0.04, fog: [25, 56] },
  chime: { back: 2.2, low: 0.05, fog: [24, 54] },
  choir: { back: 2.2, low: 0, fog: [24, 54] },
  cistern: { back: 3.4, low: -0.02, fog: [27, 60] },
  rose: { back: 3.8, low: -0.02, fog: [28, 64] },
  nave: { back: 2.8, low: 0.06, fog: [28, 66] },
  belfry: { back: 4, low: 0.05, fog: [32, 76] },
  heart: { back: 3.8, low: 0.05, fog: [30, 70] },
  prism: { back: 2.6, low: 0.03, fog: [25, 56] },
  gallery: { back: 3.6, low: 0, fog: [28, 62] },
  solar: { back: 3, low: 0.02, fog: [26, 60] },
  camp: { back: -0.6, low: 0.08, fog: [18, 42] },
  shaft: { back: 4.2, low: -0.05, fog: [32, 74] },
  hoard: { back: 2.6, low: 0.03, fog: [28, 64] },
  scarab: { back: 4.4, low: 0.06, fog: [34, 80] },
};
/** Who comes into the hall of a captain sees all of it first: steps back, how low, and for how long. */
const REVEAL = { back: 8, low: 0.14, up: 3.4, seconds: 3 } as const;
/** The arrow keeps this far from the top, where the hearts and the words are, and from the sides, in pixels of the interface. */
const MARK_TOP = 264;
const MARK_SIDE = 30;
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
  /** The floor under the hero. Stairs do not shake the picture. */
  private floor = 0;
  private readonly fog = { near: 17, far: 40 };
  private revealed = Infinity;
  /** How much the picture looks up to what is high above the hero. */
  private upward = 0;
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
    stage.on('roomEntered', ({ room }) => void (isGreat(trip.plan.rooms[room]!) && (this.revealed = 0)));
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
    this.revealed += frame.delta;
    const shows = this.revealed < REVEAL.seconds ? 1 : 0;
    const { back, fog } = this.room;
    const goal = FAR.one + (FAR.many - FAR.one) * crowd + back + REVEAL.back * shows;
    this.far += (goal - this.far) * smooth(shows ? 2.6 : 1.5);
    this.fog.near += (fog[0] + REVEAL.back * shows - this.fog.near) * smooth(2);
    this.fog.far += (fog[1] + REVEAL.back * shows - this.fog.far) * smooth(2);
    stage.haze([this.fog.near, this.fog.far]);
    this.floor += (stage.heightAt(hero.x, hero.z) - this.floor) * smooth(7);
    this.upward += (shows * REVEAL.up - this.upward) * smooth(2.6);
    const { floor, upward } = this;
    const far = this.far - this.kick;
    const flat = far * Math.cos(pitch);
    const [x, z] = [at.x + this.lean.x, at.z + this.lean.z];
    camera.position.set(
      x - Math.sin(yaw) * flat,
      floor + 1.6 + far * Math.sin(pitch),
      z - Math.cos(yaw) * flat,
    );
    camera.lookAt(x + Math.sin(yaw) * 1.6, floor + 1.5 + upward, z + Math.cos(yaw) * 1.6);
    camera.updateMatrixWorld();
    stage.lightAt(at.x + Math.sin(yaw) * 7, at.z + Math.cos(yaw) * 7);
    this.halls.clearView(hero, this.fight, this.fog.far);
    this.drawAim();
    this.drawEdges();
  }

  private get room(): { back: number; low: number; fog: readonly [number, number] } {
    const { plan, room } = this.trip;
    const { theme } = plan.rooms[room]!;
    return (theme && WIDE[theme]) ?? USUAL;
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
    const resting = RESTING_PITCH - this.room.low - (this.revealed < REVEAL.seconds ? REVEAL.low : 0);
    const pitch = this.fight.length ? FIGHTING_PITCH : resting;
    this.pitch += (pitch - this.pitch) * smooth(this.fight.length ? 2 : 0.8);
    const { boss } = trip;
    if (this.revealed < REVEAL.seconds) {
      // All of the hall at once, with the chest that it is about.
      this.yaw = lerpAngle(this.yaw, headingTo(hero.position, trip.chest), smooth(4));
    } else if (boss && !boss.ready) {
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
    const middle = (RING.from + RING.to) / 2;
    if (!isCircle) {
      // It lands in the middle of the right time, where the two rings meet. So a bit early or late is fine too.
      const isLate = !perfect && ring > middle;
      const part = isLate ? 0 : Math.min(1, ring / middle);
      drawMark('strike-mark', this.overTarget(shown), {
        drop: 1 - part,
        isRight: perfect,
        isLate,
      });
      return drawGleam(stage.pageOf(this.fighter.tip()), part, perfect);
    }
    overlay.place('aim', stage.toScreen(x, chestOf(shown), z));
    const aim = overlay.get('aim');
    if (!aim) return;
    aim.style.setProperty('--size', String(Math.max(0.8, 1 + (middle - ring) * 2.6)));
    aim.style.setProperty('--shine', String(ring > RING.to ? 0.25 : 0.4 + ring * 0.6));
    aim.classList.toggle('gold', perfect);
  }

  /**
   * Where the arrow lands: on the head, and on the chest of a captain, who is so tall that it would be far from the
   * hero. Whoever stands high on the page gets it lower, below the words, and it never leaves the page.
   */
  private overTarget(foe: Foe): { x: number; y: number } | null {
    const { stage } = this;
    const { x, z } = foe.body.position;
    const chest = stage.toScreen(x, chestOf(foe), z);
    if (!chest) return null;
    const head = foe.isBoss ? chest : (stage.toScreen(x, headOf(foe) + 0.35, z) ?? chest);
    const side = MARK_SIDE * ui.scale;
    return {
      x: clamp(head.x, side, window.innerWidth - side),
      y: Math.max(head.y, Math.min(chest.y, MARK_TOP * ui.scale)),
    };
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
