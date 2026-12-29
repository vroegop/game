import { describe, expect, it, vi } from 'vitest';
import { CampSim, COMBO_WINDOW, EMOTES } from './camp';

const DT = 1 / 60;
const run = (sim: CampSim, seconds: number) => {
  for (let t = 0; t < seconds; t += DT) sim.step(DT);
};

describe('CampSim', () => {
  it('walks to the target, faces it and stops', () => {
    const sim = new CampSim();
    const arrive = vi.fn();
    sim.events.on('arrive', arrive);
    sim.walkTo({ x: 2, z: 0 });
    run(sim, 2);
    expect(sim.state.position).toEqual({ x: 2, z: 0 });
    expect(sim.state.heading).toBeCloseTo(Math.PI / 2);
    expect(sim.state.speed).toBe(0);
    expect(arrive).toHaveBeenCalledTimes(1);
  });

  it('keeps the hero on the island', () => {
    const sim = new CampSim();
    sim.walkTo({ x: 100, z: 0 });
    run(sim, 5);
    expect(sim.state.position.x).toBeLessThan(3);
  });

  it('walks around the fire and never through it', () => {
    const fire = { x: 0, z: 0, radius: 1 };
    for (const start of [-0.01, 0, 0.4]) {
      const sim = new CampSim({ start: { x: start, z: 2 }, obstacles: [fire] });
      sim.walkTo({ x: 0, z: -2 });
      let nearest = Infinity;
      for (let i = 0; i < 300; i++) {
        sim.step(DT);
        nearest = Math.min(nearest, Math.hypot(sim.state.position.x, sim.state.position.z));
      }
      expect(nearest).toBeGreaterThanOrEqual(0.98);
      expect(sim.state.position).toEqual({ x: 0, z: -2 });
    }
  });

  it('sends a tap inside the fire to its edge', () => {
    const sim = new CampSim({ start: { x: 0, z: 2 }, obstacles: [{ x: 0, z: 0, radius: 1 }] });
    expect(sim.walkTo({ x: 0, z: 0 })).toEqual({ x: 0, z: 1 });
  });

  it('counts every tap at once and builds a combo that pays more', () => {
    const sim = new CampSim({ sparks: 10 });
    const sparks = vi.fn();
    sim.events.on('sparks', sparks);
    for (let i = 0; i < 6; i++) sim.tapHero();
    expect(sim.state.sparks).toBe(10 + 4 * 1 + 2 * 2);
    expect(sparks).toHaveBeenCalledTimes(6);
  });

  it('ends the combo after a pause', () => {
    const sim = new CampSim();
    const end = vi.fn();
    sim.events.on('comboEnd', end);
    sim.tapHero();
    sim.tapHero();
    run(sim, COMBO_WINDOW + 0.1);
    expect(sim.state.combo).toBe(0);
    expect(end).toHaveBeenCalledExactlyOnceWith({ combo: 2 });
  });

  it('fires one impact per emote, at its moment, and lets a walk interrupt it', () => {
    const sim = new CampSim();
    const impact = vi.fn();
    sim.events.on('impact', impact);
    sim.play('cheer');
    run(sim, EMOTES.cheer.total + 0.1);
    expect(impact).toHaveBeenCalledTimes(1);
    expect(sim.state.emote).toBeNull();
    sim.play('jump');
    sim.walkTo({ x: 1, z: 0 });
    run(sim, 2);
    expect(impact).toHaveBeenCalledTimes(1);
  });
});
