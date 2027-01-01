import { describe, expect, it, vi } from 'vitest';
import { Emitter } from './events';
import { FixedStep } from './loop';
import { angleDelta, damp } from './math';
import { AdaptiveQuality } from './quality';
import { Rng } from './rng';
import { initialScreen, screenReducer, type ScreenState } from './screens';

describe('Rng', () => {
  it('replays the same numbers from the same seed or saved state', () => {
    const a = new Rng(42);
    const first = [a.next(), a.next()];
    const saved = a.state;
    const rest = [a.next(), a.next()];
    const b = new Rng(42);
    expect([b.next(), b.next()]).toEqual(first);
    expect([new Rng(saved).next(), rest[1]]).toEqual(rest);
  });

  it('keeps int within its inclusive range and reaches both ends', () => {
    const rng = new Rng(7);
    const seen = new Set(Array.from({ length: 500 }, () => rng.int(1, 3)));
    expect([...seen].sort()).toEqual([1, 2, 3]);
  });
});

describe('FixedStep', () => {
  it.each([30, 60, 90, 120, 144])('runs 60 steps per second on a %i Hz display', (hz) => {
    const loop = new FixedStep(60);
    const tick = vi.fn();
    for (let i = 0; i < hz * 10; i++) loop.advance(1 / hz, tick);
    expect(Math.abs(tick.mock.calls.length - 600)).toBeLessThanOrEqual(1);
  });

  it('drops time after a stall instead of fast-forwarding', () => {
    const tick = vi.fn();
    new FixedStep(60, 0.1).advance(30, tick);
    expect(tick).toHaveBeenCalledTimes(6);
  });
});

describe('math', () => {
  it('turns the short way round', () => {
    expect(angleDelta(3, -3)).toBeCloseTo(2 * Math.PI - 6);
    expect(angleDelta(0.5, 0.25)).toBeCloseTo(-0.25);
  });

  it('damps the same distance whatever the frame rate', () => {
    let fine = 0;
    for (let i = 0; i < 4; i++) fine = damp(fine, 1, 5, 0.025);
    expect(fine).toBeCloseTo(damp(0, 1, 5, 0.1));
  });
});

describe('Emitter', () => {
  it('stops after unsubscribe, also from inside a handler', () => {
    const bus = new Emitter<{ hit: number }>();
    const seen: number[] = [];
    const off = bus.on('hit', (n) => {
      seen.push(n);
      off();
    });
    bus.on('hit', (n) => seen.push(n * 10));
    bus.emit('hit', 1);
    bus.emit('hit', 2);
    expect(seen).toEqual([1, 10, 20]);
  });
});

describe('AdaptiveQuality', () => {
  const run = (q: AdaptiveQuality, fps: number, seconds: number) => {
    for (let i = 0; i < fps * seconds; i++) q.sample(1 / fps);
  };

  it('lowers resolution when frames are late, but never under the minimum', () => {
    const q = new AdaptiveQuality({ min: 1, max: 2 });
    run(q, 30, 20);
    expect(q.value).toBe(1);
  });

  it('ignores loading hitches', () => {
    const q = new AdaptiveQuality({ min: 1, max: 2 });
    for (let i = 0; i < 10; i++) {
      q.sample(0.8);
      q.sample(0.8);
      run(q, 60, 0.2);
    }
    expect(q.value).toBe(2);
  });

  it('goes to the minimum at once when every frame takes far too long', () => {
    const q = new AdaptiveQuality({ min: 1, max: 2 });
    run(q, 3, 2);
    expect([q.value, q.light]).toEqual([1, true]);
  });

  it('gives up a little sharpness first, then draws less, and only then takes the rest', () => {
    const q = new AdaptiveQuality({ min: 1, max: 2 });
    const steps: [number, boolean][] = [];
    for (let i = 0; i < 30 * 12; i++) if (q.sample(1 / 30)) steps.push([q.value, q.light]);
    expect(steps).toEqual([
      [1.75, false],
      [1.75, true],
      [1.5, true],
      [1.25, true],
      [1, true],
    ]);
  });

  it('is back at its best within a minute after a slow night', () => {
    const q = new AdaptiveQuality({ min: 1, max: 2 });
    run(q, 40, 30);
    expect([q.value, q.light]).toEqual([1, true]);
    // Never a whole 60, as on a real phone.
    run(q, 54, 60);
    expect([q.value, q.light]).toEqual([2, false]);
  });

  it('tries what keeps failing less and less often, and never gives up on it', () => {
    const q = new AdaptiveQuality({ min: 1, max: 2 });
    const tries: number[] = [];
    let time = 0;
    // A phone that is only fast enough with the second picture.
    while (time < 600) {
      const fps = q.value === 2 ? 42 : 60;
      if (q.sample(1 / fps) && q.value === 2) tries.push(time);
      time += 1 / fps;
    }
    const gaps = tries.slice(1).map((at, i) => at - tries[i]!);
    expect(gaps[0]).toBeLessThan(12);
    expect(gaps[1]! / gaps[0]!).toBeGreaterThan(1.4);
    expect(Math.max(...gaps)).toBeGreaterThan(60);
    expect(Math.max(...gaps)).toBeLessThan(70);
    expect(tries.length).toBeLessThan(14);
  });
});

describe('screenReducer', () => {
  type Id = 'title' | 'camp' | 'arena';
  const defs = { title: { world: 'camp' }, camp: { world: 'camp' }, arena: { world: 'arena' } };
  const run = (state: ScreenState<Id>, ...actions: Parameters<typeof screenReducer<Id>>[2][]) =>
    actions.reduce((s, a) => screenReducer(defs, s, a), state);
  const idle = run(initialScreen<Id>('title'), { type: 'ready' }, { type: 'revealed' });

  it('glides between screens that share a world', () => {
    expect(run(idle, { type: 'go', to: 'camp' })).toEqual({ current: 'camp', next: null, phase: 'idle' });
  });

  it('covers, loads and reveals when the world changes', () => {
    const covering = run(idle, { type: 'go', to: 'arena' });
    expect(covering).toEqual({ current: 'title', next: 'arena', phase: 'covering' });
    const loading = run(covering, { type: 'covered' });
    expect(loading).toEqual({ current: 'arena', next: null, phase: 'loading' });
    expect(run(loading, { type: 'ready' }, { type: 'revealed' }).phase).toBe('idle');
  });

  it('ignores a second tap during a transition', () => {
    const covering = run(idle, { type: 'go', to: 'arena' });
    expect(run(covering, { type: 'go', to: 'camp' })).toBe(covering);
  });
});
