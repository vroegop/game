import { describe, expect, it } from 'vitest';
import { CAPTAIN_IDS, PARTS, pieceInfo, type CaptainId, type Rank, type Tier } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, headingTo, type Vec2 } from '../math';
import { Rng } from '../rng';
import { captainAt, rankAt } from '../rules/waves';
import type { Foe, Warning } from './foe';
import type { WildSim } from './wild';
import { wearing } from '../rules/items';

const DT = 1 / 60;
type Skill = 'taps' | 'steps aside';
interface Plan {
  skill?: Skill;
  sword?: Tier;
  combat?: number;
  prey?: CaptainId;
  /** Goes home at the crossroads after this wave. */
  until?: number;
  change?: (state: GameState) => void;
}

function trip(seed: number, { sword = 0, combat = 0, prey = 'grumm', change }: Plan = {}) {
  const state = newGame();
  state.player.items = wearing({ axe: 1, pick: 1, sword });
  state.player.xp.combat = combat;
  state.player.hunts.prey = prey;
  change?.(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(seed), events);
  game.home.playing = true;
  game.startTrip();
  return { game, events, trip: game.trip! };
}

const covers = (blow: Warning, p: Vec2, slack: number) => {
  const d = distance(blow, p);
  return d < blow.radius + slack && d > blow.inner - slack;
};
/** The way out of a patch: the shortest one that does not lead into another. */
function wayOut(blows: Warning[], from: Vec2): number {
  let best = { heading: 0, cost: Infinity };
  for (let i = 0; i < 16; i++) {
    const heading = (i / 16) * Math.PI * 2;
    for (let far = 0.5; far < 8; far += 0.5) {
      const at = { x: from.x + Math.sin(heading) * far, z: from.z + Math.cos(heading) * far };
      if (blows.some((blow) => covers(blow, at, 0.4))) continue;
      if (far < best.cost) best = { heading, cost: far };
      break;
    }
  }
  return best.heading;
}

/** Someone who taps when there is something to hit, or who also leaves the red and waits for the ring. */
function play(seed: number, plan: Plan = {}) {
  const world = trip(seed, plan);
  const { game, trip: wild } = world;
  const { hero, input } = wild;
  const skilled = plan.skill === 'steps aside';
  let hurt = 0;
  world.events.on('heroHurt', () => void (hurt += 1));
  for (let t = 0; t < 420 && !wild.result; t += DT) {
    if (wild.crossroads) {
      if (wild.wave >= (plan.until ?? Infinity)) wild.goHome();
      else wild.fightOn();
    }
    if (wild.choice) wild.takeBoost(wild.choice[0]!);
    const blows = wild.foes.flatMap((f) => f.warnings).filter((w) => w.filled > 0.25);
    const danger = blows.some((blow) => covers(blow, hero.position, 0.3));
    const foe = nearest(wild);
    input.amount = 0;
    if (skilled && danger) {
      input.heading = wayOut(blows, hero.position);
      input.amount = 1;
    } else if (foe && !wild.target) {
      input.heading = headingTo(hero.position, foe.body.position);
      input.amount = 1;
    }
    if (skilled ? wild.perfect : wild.target) wild.strike();
    game.step(DT);
  }
  return { ...world, hurt };
}
const nearest = ({ foes, hero }: WildSim): Foe | undefined =>
  foes
    .filter((f) => f.ready && !f.dead)
    .sort((a, b) => distance(a.body.position, hero.position) - distance(b.body.position, hero.position))[0];

describe('the Wildlands', () => {
  it('ends soon for someone who only taps, and rewards skill and a better sword', () => {
    const waves = (sword: Tier, skill: Skill) =>
      [1, 2, 3, 4].reduce((sum, seed) => sum + play(seed, { sword, skill, until: 10 }).trip.wave, 0) / 4;
    const careless = waves(0, 'taps');
    expect(careless).toBeGreaterThanOrEqual(1);
    expect(careless).toBeLessThan(8);
    expect(waves(3, 'taps')).toBeGreaterThan(careless);
    expect(waves(0, 'steps aside')).toBeGreaterThan(careless);
  });
  it('takes half the gems home after a fall, and remembers the best wave', () => {
    const { trip: wild, game } = [1, 2, 3, 4]
      .map((seed) => play(seed, { sword: 2 }))
      .find((p) => p.trip.result?.safe === false)!;
    expect(wild.result!.kept).toBe(Math.ceil(wild.gemCount / 2));
    expect(game.player.stock.gems).toBe(wild.result!.kept);
    expect(game.player.quests.best).toBe(wild.result!.waves);
  });
});

/** Straight to a captain at some rank, alone on the field. */
function meet(captain: CaptainId, rank: Rank, plan: Plan = {}) {
  const turn = CAPTAIN_IDS.indexOf(captain) + CAPTAIN_IDS.length * 2 - (rank - 1);
  const prey = CAPTAIN_IDS[turn % CAPTAIN_IDS.length]!;
  const world = trip(1, { sword: 4, combat: 2000, prey, ...plan });
  const { trip: wild, game } = world;
  wild.wave = rank * 5 - 1;
  const seen: Warning[] = [];
  world.events.on('foeStrikes', ({ blow }) => void seen.push(blow));
  const run = (seconds: number, each?: () => boolean) => {
    for (let t = 0; t < seconds; t += DT) {
      if (each?.()) return true;
      game.step(DT);
    }
    return false;
  };
  run(8, () => wild.boss?.ready ?? false);
  const boss = wild.boss!;
  // The others would only get in the way.
  const alone = () => {
    for (const foe of [...wild.foes])
      if (foe !== boss && !foe.called) wild.foes.splice(wild.foes.indexOf(foe), 1);
  };
  /** The next strike ends it. */
  const beat = () => {
    boss.health = 0.1;
    return run(30, () => {
      alone();
      wild.safe = 1;
      const { hero, input } = wild;
      input.heading = headingTo(hero.position, boss.body.position);
      input.amount = wild.target === boss ? 0 : 1;
      if (wild.target === boss) wild.strike();
      return boss.dead;
    });
  };
  return { ...world, wild, boss, run, seen, alone, beat };
}

describe('captains', () => {
  it('sends the hunted one first, and the others after it', () => {
    expect([5, 10, 15, 20].map((n) => captainAt(n, 'whisper'))).toEqual([
      'whisper',
      'grumm',
      'skitter',
      'whisper',
    ]);
    expect([5, 10, 15, 20].map(rankAt)).toEqual([1, 2, 3, 3]);
    for (const id of CAPTAIN_IDS)
      for (const rank of [1, 2, 3] as const) {
        const { boss } = meet(id, rank);
        expect([boss.captain!.id, boss.captain!.rank]).toEqual([id, rank]);
      }
  });
  it('lets Grumm shake the ground from the second rank on', () => {
    const rings = (rank: Rank) => {
      const { run, seen, wild, alone } = meet('grumm', rank);
      run(9, () => {
        alone();
        wild.safe = 1;
        return false;
      });
      return seen.some((blow) => blow.inner > 0);
    };
    expect([rings(1), rings(2)]).toEqual([false, true]);
  });
  it('makes Skitter dizzy after a leap, out of reach during one', () => {
    const { run, boss, wild, alone } = meet('skitter', 1);
    let highest = 0;
    const landed = run(12, () => {
      alone();
      wild.safe = 1;
      highest = Math.max(highest, boss.body.lift);
      if (boss.body.lift > 1) expect(boss.inReach).toBe(false);
      return boss.captain!.dizzy > 0;
    });
    expect(landed).toBe(true);
    expect(highest).toBeGreaterThan(1.5);
    expect([boss.body.lift, boss.inReach]).toEqual([0, true]);
  });
  it('lets those that Whisper called fall together with it, for no XP', () => {
    const { run, wild, alone, beat, game } = meet('whisper', 1);
    const called = () => wild.foes.filter((f) => f.called && !f.dead);
    expect(run(12, () => (alone(), (wild.safe = 1), called().length > 0))).toBe(true);
    const size = wild.waveSize;
    expect(size).toBeGreaterThan(5);
    wild.foesLeft = called().length + 1;
    const xp = game.player.xp.combat;
    expect(beat()).toBe(true);
    expect(called()).toEqual([]);
    expect(wild.foesLeft).toBe(0);
    expect(game.player.xp.combat - xp).toBe(60);
  });
  it('waits at the crossroads with the haul, and takes all of it home', () => {
    const { run, wild, beat, game, events } = meet('skitter', 2);
    let asked = 0;
    events.on('crossroads', () => void (asked += 1));
    wild.foesLeft = 1;
    beat();
    expect(run(4, () => wild.crossroads !== null)).toBe(true);
    expect(wild.crossroads).toEqual({ captain: 'skitter', rank: 2, isNew: true });
    expect(wild.haul.parts).toEqual({ cog: 3 });
    run(5);
    expect([asked, wild.wave]).toEqual([1, 10]);
    wild.goHome();
    expect(wild.result).toMatchObject({ safe: true, waves: 10, parts: { cog: 3 }, lost: 0 });
    expect(wild.result!.trophies).toHaveLength(1);
    expect(game.player.stock.count('cog')).toBe(3);
    expect(game.save().player.hunts.beaten).toEqual({ skitter: { n: 1, rank: 2 } });
  });
  it('risks half of every part for whoever fights on, but never the trophy', () => {
    const { run, wild, beat, game } = meet('grumm', 2);
    wild.foesLeft = 1;
    beat();
    run(4, () => wild.crossroads !== null);
    wild.fightOn();
    // Wave 10 gives a boost too.
    wild.takeBoost(wild.choice![0]!);
    wild.hearts = 1;
    wild.boosts.length = 0;
    run(60, () => wild.result !== null);
    expect(wild.result).toMatchObject({ safe: false, parts: { ember: 2 }, lost: 1 });
    expect(game.player.stock.count('ember')).toBe(2);
    expect(game.player.hunts.rankOf('grumm')).toBe(2);
  });
  it('spends a charm when the trip starts', () => {
    const { game } = trip(1, { change: (s) => (s.player.stock.pack = { ember: 1, glass: 2 }) });
    const { hunts, stock } = game.player;
    for (const part of ['ember', 'cog', 'glass'] as const) hunts.pack(part, stock);
    expect([...hunts.packed]).toEqual(['ember', 'glass']);
    game.startTrip();
    expect(game.trip!.boosts).toEqual([PARTS.ember.charm, PARTS.glass.charm]);
    expect([stock.count('ember'), stock.count('glass'), hunts.packed.size]).toEqual([0, 1, 0]);
    game.startTrip();
    expect(game.trip!.boosts).toEqual([]);
  });
  it('can be paid with two trips at most', () => {
    for (const [part, { builds }] of Object.entries(PARTS))
      expect(pieceInfo(builds).cost[part as keyof typeof PARTS]).toBeLessThanOrEqual(4);
  });
});

it('does not let a shockwave stop someone who climbs up', () => {
  const { game, trip: wild } = trip(1, { sword: 4 });
  wild.boosts.push('wave');
  for (let t = 0; t < 40 && wild.wave < 3; t += DT) {
    wild.safe = 1;
    if (wild.perfect) wild.strike();
    game.step(DT);
  }
  const stuck = wild.foes.filter((f) => !f.ready && !f.dead && !f.body.busy);
  expect(stuck).toEqual([]);
});
