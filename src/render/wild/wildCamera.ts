import { MathUtils, Vector3 } from 'three';
import { controls } from '../../app/controls';
import { overlay, THREATS } from '../../app/overlay';
import { RING } from '../../core/data';
import { angleDelta, clamp, distance, headingTo, lerpAngle } from '../../core/math';
import type { Foe } from '../../core/wild/foe';
import type { WildSim } from '../../core/wild/wild';
import { frame, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import type { ArenaView } from './arenaView';
import type { FighterView } from './fighterView';
import { chestOf } from './foesView';

export const WILD_FOV = 52;
const FAR = 12.2;
const RESTING_PITCH = 0.5;
/** Seconds after the player looked around that the camera leaves them alone. */
const HANDS_OFF = 1.1;

/** Follows the hero from behind, and turns to whatever they fight. */
export class WildCamera implements View {
  yaw = 0.35;
  private readonly stage: Stage;
  private readonly trip: WildSim;
  private readonly arena: ArenaView;
  private readonly fighter: FighterView;
  private readonly at = new Vector3();
  private pitch = 0.45;
  private sinceLook = HANDS_OFF;
  /** Jumps closer for a moment on a perfect strike. */
  private kick = 0;

  constructor(stage: Stage, trip: WildSim, arena: ArenaView, fighter: FighterView) {
    this.stage = stage;
    this.trip = trip;
    this.arena = arena;
    this.fighter = fighter;
    this.at.copy(fighter.figure.object.position);
    stage.on('perfectStrike', () => (this.kick = 0.6));
  }

  update(): void {
    this.look();
    const { stage, at, yaw, pitch } = this;
    const { camera } = stage;
    const hero = this.fighter.figure.object.position;
    this.kick *= Math.exp(-8 * frame.delta);
    at.lerp(hero, smooth(12));
    const far = FAR - this.kick;
    const flat = far * Math.cos(pitch);
    camera.position.set(
      at.x - Math.sin(yaw) * flat,
      1.6 + far * Math.sin(pitch),
      at.z - Math.cos(yaw) * flat,
    );
    camera.lookAt(at.x + Math.sin(yaw) * 1.6, 1.5, at.z + Math.cos(yaw) * 1.6);
    camera.updateMatrixWorld();
    stage.lightAt(at.x + Math.sin(yaw) * 7, at.z + Math.cos(yaw) * 7);
    this.arena.clearView(hero);
    this.drawAim();
    this.drawEdges();
  }

  private look(): void {
    const { look, stick } = controls;
    const { trip } = this;
    const { hero, target } = trip;
    this.sinceLook += frame.delta;
    if (look.x || look.y) {
      this.yaw -= look.x * 0.008;
      this.pitch = clamp(this.pitch + look.y * 0.004, 0.08, 0.8);
      this.sinceLook = 0;
      look.x = look.y = 0;
    }
    if (this.sinceLook < HANDS_OFF) return;
    this.pitch += (RESTING_PITCH - this.pitch) * frame.delta * 0.8;
    const { boss } = trip;
    if (boss && !boss.ready) {
      // A captain is shown while it climbs up.
      this.yaw = lerpAngle(this.yaw, headingTo(hero.position, boss.body.position), smooth(4));
    } else if (target ?? boss) {
      // A captain stays in view whoever else is around. A bit from the side, so the hero does not stand in
      // front of the foe.
      const at = (boss ?? target)!.body.position;
      const angle = headingTo(hero.position, at);
      const far = clamp(4 / distance(hero.position, at), 0.35, 1);
      const side = (Math.sin(this.yaw - angle) < 0 ? -0.42 : 0.42) * far;
      this.yaw = lerpAngle(this.yaw, angle + side, smooth(2));
    } else if (stick.amount && !trip.result && !trip.choice) {
      this.yaw += Math.sin(Math.atan2(-stick.x, -stick.y)) * frame.delta * 1.3 * stick.amount;
    } else {
      const nearest = this.nearestFoe();
      if (nearest)
        this.yaw = lerpAngle(this.yaw, headingTo(hero.position, nearest.body.position), smooth(1.2));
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

  /** Two rings on the target: strike when the outer one meets the inner one. */
  private drawAim(): void {
    const { trip, stage } = this;
    const { target, ring, perfect } = trip;
    const strike = overlay.get('strike');
    strike?.classList.toggle('calm', !target);
    strike?.classList.toggle('ready', perfect);
    overlay.get('leaving')?.style.setProperty('--part', String(trip.result ? 0 : Math.min(1, trip.leaving)));
    overlay.get('leaving')?.toggleAttribute('hidden', !trip.leaving || !!trip.result);
    if (!target || trip.choice || trip.crossroads) return overlay.place('aim', null);
    const { x, z } = target.body.position;
    overlay.place('aim', stage.toScreen(x, chestOf(target), z));
    const aim = overlay.get('aim');
    if (!aim) return;
    const middle = (RING.from + RING.to) / 2;
    aim.style.setProperty('--size', String(Math.max(0.8, 1 + (middle - ring) * 2.6)));
    aim.style.setProperty('--shine', String(ring > RING.to ? 0.25 : 0.4 + ring * 0.6));
    aim.classList.toggle('gold', perfect);
  }

  /** Marks at the edge of the screen: who comes from behind, and where the gate is. */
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

    const home = overlay.get('way-home');
    if (!home) return;
    const angle = angleDelta(yaw, headingTo(hero, ORIGIN));
    const far = Math.hypot(hero.x, hero.z) >= 6;
    home.hidden = !!trip.result || (!far && (trip.foesLeft > 0 || Math.abs(angle) < half));
    home.style.setProperty('--angle', `${-angle - Math.PI / 2}rad`);
  }
}
const ORIGIN = { x: 0, z: 0 };
