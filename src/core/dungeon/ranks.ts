import { ARROW, BULWARK, DRUM, foeInfo, RETREAT, type RankId } from '../data';
import { angleDelta, clamp, distance, headingTo } from '../math';
import { windupAt } from '../rules/rooms';
import type { Field } from './captain';
import type { Foe } from './foe';

/** One step of a skeleton that is no captain: come as close as it wants to be, and strike. */
export function fight(foe: Foe, kind: RankId, field: Field, dt: number): void {
  const { body } = foe;
  if (foe.striking || body.busy) return;
  const { from, keeps, reach, windup } = foeInfo(kind);
  if (kind === 'bulwark' && foe.shield) {
    // So somebody who is quick gets behind it.
    const by = BULWARK.turns * dt;
    body.heading += clamp(angleDelta(body.heading, headingTo(body.position, field.hero)), -by, by);
  } else body.look(field.hero);
  if (foe.wait > 0) return body.move(foe.moves.idle);
  const d = distance(body.position, field.hero);
  if (d > from) return field.walk(foe, dt, 1);
  // It would rather have some room, but it strikes when it has to.
  if (d < keeps && foe.retreat > 0) {
    foe.retreat -= dt;
    return field.walk(foe, dt, -1);
  }
  foe.retreat = RETREAT;
  const time = windupAt(windup, field.danger) * (field.driven ? DRUM.windup : 1);
  if (kind === 'drummer' && d > reach) {
    foe.wait = DRUM.every;
    return body.perform('hammer', { speed: 1.5, onImpact: () => field.drummed(foe) });
  }
  const blow = { ...body.position, heading: body.heading, radius: reach, time };
  if (kind === 'archer') {
    // The line stays where it is, so whoever leaves it is safe.
    body.move('aim');
    foe.warn({ ...blow, spread: Math.PI, half: ARROW.half, swing: { move: 'shoot', speed: 1 } });
  } else if (kind === 'drummer') {
    foe.warn({ ...blow, spread: Math.PI, swing: { move: 'hammer', speed: 1.5 } });
  } else if (kind === 'mage') {
    body.perform('conjure', { speed: 1.3 });
    foe.warn({ ...blow, ...field.hero, spread: Math.PI });
  } else {
    body.move(foe.moves.idle);
    foe.warn({ ...blow, spread: 0.95, swing: { move: 'slash', speed: 1.5 } });
  }
  field.warned(foe);
}
