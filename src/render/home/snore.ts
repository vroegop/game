import { pops } from '../../app/pops';
import type { Vec2 } from '../../core/math';
import { frame, now, random } from '../engine/frame';
import type { Stage } from '../engine/stage';

/** A "z" rises now and then above someone who sleeps. Call every frame. */
export function snore(stage: Stage, body: { position: Vec2 }): void {
  if (!frame.delta || !now(0.9)) return;
  const { x, z } = body.position;
  const at = stage.toScreen(x + random(-0.2, 0.4), 1.5, z);
  const seen = at && at.x > 20 && at.x < window.innerWidth - 20;
  if (seen) pops.emit('float', { ...at, text: Math.random() < 0.3 ? 'Z' : 'z', tone: 'sleep' });
}
