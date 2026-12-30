import { describe, expect, it } from 'vitest';
import { titleView } from './titleView';

const FIRE = { x: 1, z: 0 };
const { yaw: usual, tilt: low } = titleView(FIRE, []);
const beside = (yaw: number, away: number) => ({
  x: FIRE.x + Math.sin(yaw) * away,
  z: FIRE.z + Math.cos(yaw) * away,
  what: 'wall' as const,
});

describe('the camera of the title screen', () => {
  it('stays where it is when a house stands behind the fire', () => {
    expect(titleView(FIRE, [beside(usual + Math.PI, 5)])).toEqual({ yaw: usual, tilt: low });
  });
  it('walks around a house in front of the fire', () => {
    const view = titleView(FIRE, [beside(usual, 5)]);
    expect(view.yaw).not.toBe(usual);
    expect(view.tilt).toBe(low);
  });
  it('looks from higher up when there are houses all around', () => {
    const around = Array.from({ length: 24 }, (_, i) => beside((i / 24) * Math.PI * 2, 6));
    expect(titleView(FIRE, around).tilt).toBeGreaterThan(low);
  });
});
