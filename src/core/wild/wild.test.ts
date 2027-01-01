import { describe, expect, it } from 'vitest';
import {
  CAPTAIN_IDS,
  FOES,
  MASTERY,
  PARTS,
  pieceInfo,
  SHIELDED,
  WEAK_POWER,
  WEAK_TO,
  weaponAgainst,
  BOW,
  captainInfo,
  FEATHERED,
  type CaptainId,
  type Fighting,
  type Rank,
  type RankId,
  type SpellId,
  type Tier,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, distanceToLine, headingTo, type Vec2 } from '../math';
import { Rng } from '../rng';
import { captainAt, rankAt, togetherAt } from '../rules/waves';
import { Foe, type Warning } from './foe';
import type { WildSim } from './wild';
import { wearing } from '../rules/items';

const DT = 1 / 60;
type Skill = 'taps' | 'steps aside';
interface Plan {
  skill?: Skill;
  sword?: Tier;
  combat?: number;
  /** Without these the player only has a sword. `both` and `all` take what hits the target hardest. */
  bow?: Tier;
  staff?: Tier;
  uses?: 'sword' | 'bow' | 'staff' | 'both' | 'all';
  spell?: SpellId;
  prey?: CaptainId;
  /** Goes home at the crossroads after this wave. */
  until?: number;
  change?: (state: GameState) => void;
}

function trip(
  seed: number,
  { sword = 0, combat = 0, prey = 'grumm', bow = 0, staff = 0, change }: Plan = {},
) {
  const state = newGame();
  state.player.items = wearing({ axe: 1, pick: 1, sword, bow, staff });
  state.player.stock.pack.arrow = bow ? 500 : 0;
  state.player.stock.pack.rune = staff ? 500 : 0;
  Object.assign(state.player.xp, { combat, swords: combat, archery: combat, magic: combat });
  state.player.hunts.prey = prey;
  change?.(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(seed), events);
  game.home.playing = true;
  game.startTrip();
  return { game, events, trip: game.trip! };
}

const covers = (blow: Warning, p: Vec2, slack: number) => {
  const { x, z, heading, radius, half } = blow;
  const end = { x: x + Math.sin(heading) * radius, z: z + Math.cos(heading) * radius };
  if (half) return distanceToLine(p, blow, end) < half + slack;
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
    if (plan.uses === 'bow' || plan.uses === 'staff') wild.swap(plan.uses);
    wild.chooseSpell(plan.spell ?? 'fire');
    if (plan.uses === 'all' && foe && !hero.busy)
      wild.swap(foe.style === 'magic' ? 'bow' : foe.style === 'ranged' ? 'sword' : 'staff');
    if (plan.uses === 'both' && foe && !hero.busy) {
      const away = distance(hero.position, foe.body.position);
      wild.swap(away < 3.2 && foe.style !== 'magic' ? 'sword' : 'bow');
    }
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

describe('skeletons', () => {
  /** One skeleton that stands, a few paces from a hero in the open. */
  function face(kind: RankId, away: number, plan: Plan = { sword: 3 }) {
    const world = trip(1, plan);
    const { trip: wild, game } = world;
    wild.wave = 1;
    wild.waveSize = wild.foesLeft = 9;
    wild.hero.place({ x: 0, z: 6 }, 0);
    const { size, speed, hp } = FOES[kind];
    const foe = new Foe({ kind, gem: false, at: { x: 0, z: 6 + away }, size, speed, health: hp });
    foe.ready = true;
    foe.wait = 0;
    wild.foes.push(foe);
    let hurt = 0;
    world.events.on('heroHurt', () => void (hurt += 1));
    const run = (seconds: number, each?: () => boolean) => {
      for (let t = 0; t < seconds; t += DT) {
        if (each?.()) return true;
        game.step(DT);
      }
      return false;
    };
    return { ...world, wild, foe, run, hurts: () => hurt };
  }
  const shoot = (kind: 'archer' | 'mage') => {
    const world = face(kind, FOES[kind].from - 1);
    expect(world.run(3, () => world.foe.striking)).toBe(true);
    return world;
  };

  it('are weak to each other in a circle', () => {
    const styles: Fighting[] = ['melee', 'ranged', 'magic'];
    expect(new Set(styles.map((style) => WEAK_TO[style]))).toEqual(new Set(styles));
    for (const style of styles) expect(WEAK_TO[style]).not.toBe(style);
  });
  it('take twice as much from what they are weak to, and half from quick blows on a shield', () => {
    const blow = (kind: RankId, perfect: boolean) => {
      const { wild, foe, events, run } = face(kind, 1.6);
      let damage = 0;
      foe.health = 1000;
      foe.wait = 100;
      events.on('struck', (hit) => void (damage ||= hit.damage));
      run(3, () => {
        if (wild.target && wild.perfect === perfect) wild.strike();
        return damage > 0;
      });
      return damage;
    };
    const usual = blow('minion', false);
    expect(blow('mage', false)).toBeCloseTo(usual);
    expect(blow('archer', false)).toBeCloseTo(usual * WEAK_POWER);
    expect(blow('warrior', false)).toBeCloseTo(usual * SHIELDED);
    expect(blow('warrior', true)).toBeCloseTo(blow('minion', true));
  });
  it('hit whoever stands still with an arrow or a spell, and nobody who steps aside', () => {
    for (const kind of ['archer', 'mage'] as const) {
      const still = shoot(kind);
      still.run(3, () => still.hurts() > 0);
      expect(still.hurts()).toBe(1);
      // Someone who needs half a second to see it.
      const quick = shoot(kind);
      quick.run(0.5);
      quick.wild.input.heading = Math.PI / 2;
      quick.wild.input.amount = 1;
      quick.run(0.45);
      quick.wild.input.amount = 0;
      quick.run(1.5);
      expect(quick.hurts()).toBe(0);
    }
  });
  it('can be left while the arrow already flies', () => {
    const { wild, run, hurts } = shoot('archer');
    expect(run(3, () => wild.arrows.length > 0)).toBe(true);
    wild.input.heading = Math.PI / 2;
    wild.input.amount = 1;
    run(1);
    expect([hurts(), wild.arrows.length]).toEqual([0, 0]);
  });
  it('lose their spell when they are hit', () => {
    const { wild, foe, run, hurts } = shoot('mage');
    foe.health = 1000;
    wild.hero.place({ x: foe.body.position.x, z: foe.body.position.z - 1.5 });
    run(0.6, () => (wild.strike(), !foe.striking));
    expect(foe.striking).toBe(false);
    expect(hurts()).toBe(0);
  });
  it('never crowd the field with archers and mages', () => {
    const { trip: wild, game } = trip(3);
    let most = 0;
    for (const wave of [6, 12, 15]) {
      wild.wave = wave - 1;
      wild.foes.length = 0;
      wild.foesLeft = 0;
      for (let t = 0; t < 25; t += DT) {
        wild.safe = 1;
        wild.choice = null;
        game.step(DT);
        for (const kind of ['archer', 'mage'] as const) {
          const n = wild.foes.filter((f) => f.kind === kind).length;
          most = Math.max(most, n);
          expect(n).toBeLessThanOrEqual(togetherAt(kind, wild.wave));
        }
      }
    }
    expect(most).toBeGreaterThan(0);
  });
});

/** One foe on the field, this many paces ahead, and more behind it. */
function facing(kind: RankId, away: number, more: number[] = [], plan: Plan = {}) {
  const world = trip(1, { sword: 4, bow: 4, staff: 4, ...plan });
  const { trip: wild, game } = world;
  wild.wave = 1;
  const foes = [away, ...more].map((d) => {
    const at = { x: wild.hero.position.x, z: wild.hero.position.z + d };
    const foe = new Foe({ kind, gem: false, at, size: 1, speed: 0, health: 99 });
    foe.ready = true;
    foe.wait = 99;
    wild.foes.push(foe);
    return foe;
  });
  wild.foesLeft = 99;
  wild.hero.heading = 0;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) game.step(DT);
  };
  const shoot = (perfect: boolean) => {
    for (let t = 0; t < 3 && wild.perfect !== perfect; t += DT) game.step(DT);
    wild.strike();
    run(1.2);
  };
  wild.swap(plan.uses === 'staff' ? 'staff' : 'bow');
  run(DT);
  return { ...world, wild, foes, run, shoot, first: foes[0]! };
}

describe('the bow', () => {
  it('hits from far away, uses an arrow, and trains archery', () => {
    const { wild, first, shoot, game } = facing('minion', 9);
    first.health = 1;
    expect(wild.target).toBe(first);
    shoot(false);
    expect(first.dead).toBe(true);
    expect(wild.shotsLeft()).toBe(499);
    expect([game.player.xp.archery, game.player.xp.swords, game.player.xp.combat]).toEqual([10, 0, 10]);
  });
  it('hits mages twice as hard, and archers as usual', () => {
    const lost = (kind: RankId) => {
      const { first, shoot } = facing(kind, 6);
      shoot(false);
      return 99 - first.health;
    };
    expect(lost('mage')).toBeCloseTo(lost('archer') * 2);
  });
  it('counts for the feats of archery, and a mage for two of them', () => {
    const { first, shoot, game } = facing('mage', 6);
    first.health = 1;
    shoot(false);
    const { quests } = game.player;
    expect(MASTERY.archery.flatMap((feat) => ('deed' in feat ? [quests.times(feat.deed)] : []))).toEqual([
      1, 1, 0,
    ]);
  });
  it('stops at the first one, unless the shot is perfect', () => {
    const hits = (perfect: boolean) => {
      const { foes, shoot } = facing('minion', 4, [6, 8]);
      shoot(perfect);
      return foes.filter(({ health }) => health < 99).length;
    };
    expect([hits(false), hits(true)]).toEqual([1, 3]);
  });
  it('goes back to the sword without arrows', () => {
    const { wild, shoot, game } = facing('minion', 5);
    game.player.stock.pack.arrow = 1;
    shoot(false);
    expect(wild.weapon).toBe('sword');
    expect(wild.swap('bow')).toBe(false);
  });
  it('gives half of the arrows back after a wave', () => {
    const { wild, first, shoot, run } = facing('minion', 5);
    for (let i = 0; i < 4; i++) shoot(false);
    expect(wild.shotsLeft()).toBe(496);
    wild.foesLeft = 1;
    first.health = 0.1;
    shoot(false);
    run(1);
    expect(wild.shotsLeft()).toBe(497);
  });
  it('shoots further with feathered arrows, and finds those back too', () => {
    const { wild, first, shoot, run, game } = facing('minion', (BOW.reach * (1 + FEATHERED.further)) / 2);
    const { stock } = game.player;
    expect(wild.target).toBeNull();
    stock.pack.featherarrow = 8;
    run(DT);
    expect(wild.target).toBe(first);
    for (let i = 0; i < 4; i++) shoot(false);
    expect([stock.count('featherarrow'), stock.count('arrow')]).toEqual([4, 500]);
    wild.foesLeft = 1;
    first.health = 0.1;
    shoot(false);
    run(1);
    expect([stock.count('featherarrow'), stock.count('arrow')]).toEqual([5, 500]);
  });
  it('is slower in metal', () => {
    const seconds = (suit: Tier) => {
      const world = trip(1, { bow: 2, change: (s) => (s.player.items = wearing({ bow: 2, suit })) });
      return world.game.player.items.draw;
    };
    expect(seconds(4)).toBeLessThan(seconds(0));
  });
  it('is as good a way to fight as the sword, and both together are better', () => {
    const reached = (uses: Plan['uses']) =>
      [1, 2, 3].map((seed) =>
        play(seed, { sword: 4, bow: 4, combat: 1500, skill: 'steps aside', uses, until: 10 }),
      );
    for (const uses of ['bow', 'both'] as const)
      for (const { trip: wild } of reached(uses)) expect(wild.wave).toBeGreaterThanOrEqual(8);
  });
});

describe('the staff', () => {
  const casting = (spell: SpellId, kind: RankId, more: number[] = []) => {
    const world = facing(kind, 5, more, { uses: 'staff', combat: 20000 });
    expect(world.wild.chooseSpell(spell)).toBe(true);
    return world;
  };
  const LOST = ({ health }: Foe) => 99 - health;
  it('uses a rune, trains magic, and hits who has a shield twice as hard', () => {
    const { wild, foes, first, shoot, game } = casting('fire', 'warrior');
    const { magic } = game.player.xp;
    shoot(false);
    expect(wild.shotsLeft()).toBe(499);
    expect(LOST(first)).toBeCloseTo(game.player.powerOf('staff') * WEAK_POWER);
    first.health = 0.1;
    shoot(false);
    expect(foes[0]!.dead).toBe(true);
    expect(game.player.xp.magic).toBeGreaterThan(magic);
  });
  it('burns who stands around with fire, and nobody further away', () => {
    const { foes, shoot } = casting('fire', 'archer', [6.2, 9]);
    shoot(false);
    expect(foes.map((foe) => LOST(foe) / LOST(foes[0]!))).toEqual([1, expect.closeTo(0.5), 0]);
  });
  it('slows a group down with ice, for a while', () => {
    const { foes, shoot, run } = casting('ice', 'archer', [7]);
    shoot(false);
    expect(foes.every(({ chill }) => chill > 0)).toBe(true);
    run(4);
    expect(foes.some(({ chill }) => chill > 0)).toBe(false);
  });
  it('lets lightning jump to two others, and less hard every time', () => {
    const { foes, shoot } = casting('lightning', 'archer', [8, 11, 14]);
    shoot(false);
    const [first, second, third, last] = foes.map(LOST) as [number, number, number, number];
    expect(first).toBeGreaterThan(second);
    expect(second).toBeGreaterThan(third);
    expect(third).toBeGreaterThan(0);
    expect(last).toBe(0);
  });
  it('keeps its spell from the first cast of a wave until the next wave', () => {
    const { wild, shoot, run } = casting('ice', 'minion');
    shoot(false);
    expect([wild.canChoose, wild.chooseSpell('fire'), wild.spell]).toEqual([false, false, 'ice']);
    for (const foe of wild.foes) foe.health = 0.1;
    wild.foesLeft = 1;
    shoot(false);
    run(1);
    expect(wild.chooseSpell('fire')).toBe(true);
  });
  it('knows only fire at first, and has nothing to choose then', () => {
    const { wild } = facing('minion', 5, [], { uses: 'staff' });
    expect(wild.spells).toEqual(['fire']);
    expect([wild.canChoose, wild.chooseSpell('lightning')]).toEqual([false, false]);
  });
  it('gives way to the sword without runes', () => {
    const { wild, shoot, game } = casting('fire', 'minion');
    game.player.stock.pack.rune = 1;
    shoot(false);
    expect([wild.weapon, wild.swap('staff'), wild.swap('bow')]).toEqual(['sword', false, true]);
  });
  it('is as good a way to fight as the others', () => {
    for (const uses of ['staff', 'all'] as const)
      for (const seed of [1, 2]) {
        const plan = { sword: 4, bow: 4, staff: 4, combat: 1500, uses, until: 10 } as const;
        expect(play(seed, { ...plan, skill: 'steps aside' }).trip.wave).toBeGreaterThanOrEqual(8);
      }
  });
});

describe('boosts for one way to fight', () => {
  const lost = ({ health }: Foe) => 99 - health;
  it('let a blow with the sword hit who stands close by, half as hard', () => {
    const { wild, foes, shoot, run } = facing('archer', 1.4, [1.6], {});
    wild.swap('sword');
    wild.boosts.push('sweep');
    run(DT);
    shoot(false);
    const [least, most] = foes.map(lost).sort((a, b) => a - b) as [number, number];
    expect(least).toBeGreaterThan(0);
    expect(most / least).toBeCloseTo(2);
  });
  it('send a free arrow to somebody else', () => {
    const { wild, foes, shoot } = facing('archer', 5, [7.5], { uses: 'bow' });
    wild.boosts.push('twin');
    foes[1]!.body.place({ x: 2.5, z: 11 });
    shoot(false);
    expect(foes.map((foe) => lost(foe) > 0)).toEqual([true, true]);
    expect(wild.shotsLeft()).toBe(499);
  });
  it('make every third spell stronger, and free', () => {
    const { wild, first, shoot } = facing('archer', 5, [], { uses: 'staff', combat: 20000 });
    wild.boosts.push('surge');
    const blows = [1, 2, 3].map(() => {
      const before = lost(first);
      shoot(false);
      return lost(first) - before;
    });
    expect(blows[2]).toBeCloseTo(blows[0]! * 2);
    expect(wild.shotsLeft()).toBe(498);
  });
  it('reward whoever changes weapons, once each time', () => {
    const { wild, first, shoot, run } = facing('archer', 5, [], { uses: 'staff', combat: 20000 });
    wild.boosts.push('hands');
    wild.swap('bow');
    run(DT);
    const blows = [1, 2].map(() => {
      const before = lost(first);
      shoot(false);
      return lost(first) - before;
    });
    expect(blows[0]).toBeCloseTo(blows[1]! * 2);
  });
});
it('makes each captain weak to another weapon', () => {
  const against = CAPTAIN_IDS.map((id) => weaponAgainst(captainInfo(id).style));
  expect(new Set(against).size).toBe(3);
  for (const id of CAPTAIN_IDS) expect(meet(id, 1).boss.style).toBe(captainInfo(id).style);
});
