import { describe, expect, it } from 'vitest';
import {
  CAPTAIN_IDS,
  captainOf,
  DUNGEON_IDS,
  dungeonOf,
  DUNGEONS,
  hoardOf,
  rankOf,
  type DungeonId,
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
import { angleDelta, distance, distanceToLine, headingTo, type Vec2 } from '../math';
import { Rng } from '../rng';
import { togetherAt, type Newcomer } from '../rules/rooms';
import { Foe, type Warning } from './foe';
import type { DungeonRun } from './dungeon';
import { isBreakable, middleOf, SIDES, standsOn, type Fitting, type Rect } from './plan';
import { wearing } from '../rules/items';

const DT = 1 / 60;
/** The last one sees the red late, and waits for the golden ring only half of the time. */
type Skill = 'taps' | 'steps aside' | 'is slow';
interface Plan {
  skill?: Skill;
  /** It melts the amber of Grumm. */
  turnsLenses?: boolean;
  sword?: Tier;
  combat?: number;
  /** Without these the player only has a sword. `both` and `all` take what hits the target hardest. */
  bow?: Tier;
  staff?: Tier;
  uses?: 'sword' | 'bow' | 'staff' | 'both' | 'all';
  spell?: SpellId;
  id?: DungeonId;
  suit?: Tier;
  change?: (state: GameState) => void;
}

/** What only a test may change. */
type Inside = Omit<DungeonRun, 'queue' | 'solid' | 'open'> & {
  queue: Newcomer[];
  solid: Fitting[];
  open: Rect[];
};

function trip(
  seed: number,
  { sword = 0, combat = 0, id = 'cellar', suit = 0, bow = 0, staff = 0, change }: Plan = {},
) {
  const state = newGame();
  state.player.items = wearing({ axe: 1, pick: 1, sword, bow, staff, suit });
  state.player.stock.pack.arrow = bow ? 500 : 0;
  state.player.stock.pack.rune = staff ? 500 : 0;
  Object.assign(state.player.xp, { combat, swords: combat, archery: combat, magic: combat });
  change?.(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(seed), events);
  game.home.playing = true;
  game.startTrip(id);
  // Tests look behind the doors too.
  return { game, events, trip: game.trip! as unknown as Inside };
}

const covers = (blow: Warning, p: Vec2, slack: number) => {
  const { x, z, heading, radius, half } = blow;
  const end = { x: x + Math.sin(heading) * radius, z: z + Math.cos(heading) * radius };
  if (half) return distanceToLine(p, blow, end) < half + slack;
  const d = distance(blow, p);
  return d < blow.radius + slack && d > blow.inner - slack;
};
/** The way out of a patch: the shortest one that does not lead into another. */
function wayOut(blows: Warning[], from: Vec2, open: Rect[]): number {
  let best = { heading: 0, cost: Infinity };
  for (let i = 0; i < 16; i++) {
    const heading = (i / 16) * Math.PI * 2;
    for (let far = 0.5; far < 8; far += 0.5) {
      const at = { x: from.x + Math.sin(heading) * far, z: from.z + Math.cos(heading) * far };
      if (!standsOn(open, at, 0.4)) break;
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
  const skilled = plan.skill !== undefined && plan.skill !== 'taps';
  const sees = plan.skill === 'is slow' ? 0.5 : 0.25;
  let hurt = 0;
  world.events.on('heroHurt', () => void (hurt += 1));
  let time = 0;
  for (; time < 600 && !wild.result; time += DT) {
    if (wild.choice) wild.takeBoost(wild.choice[0]!);
    const blows = wild.foes.flatMap((f) => f.warnings).filter((w) => w.filled > sees);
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
      input.heading = wayOut(blows, hero.position, wild.open);
      input.amount = 1;
    } else if (plan.turnsLenses && melt(wild)) {
      // It strikes a lens, and light does the rest.
    } else if (!foe && (song(wild) || shine(wild) || solve(wild))) {
      // It pushes or rolls a cask.
    } else if (foe && !wild.target) {
      input.heading = headingTo(hero.position, foe.body.position);
      input.amount = 1;
    } else if (wild.wayOn) {
      input.heading = headingTo(hero.position, wild.wayOn);
      input.amount = 1;
    }
    const waits = skilled && (plan.skill === 'steps aside' || Math.floor(time) % 2 === 0);
    if (foe && (waits ? wild.perfect : wild.target)) wild.strike();
    game.step(DT);
  }
  return { ...world, hurt, time };
}
/** One step of somebody who reads the windows, and knows what the water does. */
function song(run: Inside): boolean {
  const { bells, room, hero, input, done } = run;
  const bell = done.has(room) || run.hint ? null : bells.next(room, hero.position);
  if (!bell) return false;
  input.heading = headingTo(hero.position, bells.towards(room, hero.position, bell));
  if (run.bellInReach === bell) run.strike();
  else input.amount = 1;
  return true;
}
/** One step of somebody who sees where the light has to go. */
function shine(run: Inside): boolean {
  const { beams, room, hero, input, done } = run;
  const lens = done.has(room) || run.hint ? null : beams.next(room, hero.position);
  if (!lens) return false;
  input.heading = headingTo(hero.position, beams.towards(room, hero.position, lens));
  if (run.lensInReach === lens) run.strike();
  else input.amount = distance(hero.position, lens) < 1.4 ? 0.2 : 1;
  return true;
}
/** One step towards a lens that burns a captain out of its amber. */
function melt(run: Inside): boolean {
  const { beams, boss, room, hero, input } = run;
  if (!boss?.ready || !boss.captain?.hasCoat) return false;
  const [lens] = beams
    .of(room)
    .filter(({ rest }) => !rest)
    .sort((a, b) => distance(a, hero.position) - distance(b, hero.position));
  if (!lens) return false;
  input.heading = headingTo(hero.position, lens);
  if (run.lensInReach === lens) run.strike();
  else input.amount = distance(hero.position, lens) < 1.6 ? 0.2 : 1;
  return true;
}
/** One step of somebody who knows how casks work. Returns false when there is nothing to solve here. */
function solve(run: Inside): boolean {
  const { casks, lights, room, hero, input, plan, done } = run;
  if (plan.rooms[room]!.blooms && !done.has(room) && !run.hint) {
    const bloom = lights.next(room, hero.position)?.bloom;
    if (!bloom) return false;
    input.heading = headingTo(hero.position, lights.towards(room, hero.position, bloom));
    input.amount = 1;
    return true;
  }
  const plate = casks
    .platesOf(room)
    .filter((one) => !one.cask)
    .sort((a, b) => Number(isAcross(a)) - Number(isAcross(b)))[0];
  if (!plate || done.has(room)) return false;
  function isAcross(at: Vec2) {
    const { walk } = plan.rooms[room]!;
    return !!walk && !standsOn(walk, at);
  }
  const across = isAcross(plate);
  const [cask] = casks.loose(room).sort((a, b) => distance(a, plate) - distance(b, plate));
  if (!cask || cask.speed || hero.busy) return true;
  const ahead = headingTo(cask, plate);
  const behind = { x: cask.x - Math.sin(ahead) * 1.3, z: cask.z - Math.cos(ahead) * 1.3 };
  const off = distance(hero.position, behind);
  const isBehind = Math.abs(angleDelta(headingTo(hero.position, cask), ahead)) < 0.12;
  if (isBehind && distance(hero.position, cask) < 1.9) {
    if (across) return (run.strike(), true);
    input.heading = ahead;
  } else {
    // Around the cask, and not through it.
    const to = headingTo(hero.position, behind);
    const inTheWay = distanceToLine(cask, hero.position, behind) < 1.25 && off > 0.6;
    const away = headingTo(cask, hero.position);
    const turn = Math.sign(angleDelta(away, headingTo(cask, behind))) || 1;
    input.heading = inTheWay ? away + (turn * Math.PI) / 2.2 : to;
  }
  input.amount = Math.min(1, Math.max(0.3, off));
  return true;
}
/** Walks to whoever is closest, and strikes. */
function fightOn(run: Inside): void {
  const foe = nearest(run);
  run.input.amount = foe && !run.target ? 1 : 0;
  if (foe) run.input.heading = headingTo(run.hero.position, foe.body.position);
  if (run.target) run.strike();
}
const nearest = ({ foes, hero }: Pick<DungeonRun, 'foes' | 'hero'>): Foe | undefined =>
  foes
    .filter((f) => f.ready && !f.dead)
    .sort((a, b) => distance(a.body.position, hero.position) - distance(b.body.position, hero.position))[0];

const firstFight = ({ plan }: Inside) => plan.rooms.findIndex(({ kind }) => kind === 'room');
const throneOf = ({ plan }: Inside) => plan.rooms.findIndex(({ kind }) => kind === 'throne');
/** In the first room with skeletons: whoever a test needs is put there. */
function enter(
  { game, trip: run }: Pick<ReturnType<typeof trip>, 'game' | 'trip'>,
  room = firstFight(run),
): void {
  const passage = run.plan.passages.find(({ to }) => to === room)!;
  run.done.add(passage.from);
  const { side, in: door } = passage;
  const { x, z } = SIDES[side];
  run.hero.place({ x: door.x + x * 2.8, z: door.z + z * 2.8 }, Math.atan2(x, z));
  game.step(DT);
  expect(run.room).toBe(room);
}
/** The same, with nobody and nothing in it, and the hero in the middle. */
function enterEmpty(world: Pick<ReturnType<typeof trip>, 'game' | 'trip'>): Vec2 {
  enter(world);
  const { trip: run } = world;
  run.foes.length = 0;
  run.foesLeft = 99;
  run.queue.length = 0;
  run.solid.length = 0;
  // Ground without walls, so that a test can use the distances that it needs.
  Object.assign(run, { open: [WIDE], everywhere: [WIDE] });
  const { x, z } = middleOf(run.plan.rooms[run.room]!);
  run.hero.place({ x, z }, 0);
  return { x, z };
}
const WIDE = { x0: -500, z0: -500, x1: 500, z1: 500 };

describe('a dungeon', () => {
  const won = (id: DungeonId, plan: Plan) =>
    [1, 2, 3, 4, 5].filter((seed) => play(seed, { ...plan, id }).trip.result?.won).length;
  it('is for who steps aside, and for who has the gear for it', () => {
    expect(won('cellar', { sword: 0, skill: 'steps aside' })).toBeGreaterThanOrEqual(4);
    expect(won('cellar', { sword: 0, skill: 'taps' })).toBeLessThanOrEqual(3);
    expect(won('iron', { sword: 0, skill: 'steps aside' })).toBeLessThanOrEqual(2);
  });
  it.each(DUNGEON_IDS)('%s can be won with the sword that it asks for', (id) => {
    const { sword, difficulty } = DUNGEONS[id];
    const combat = 400 * difficulty ** 2;
    expect(won(id, { sword, suit: sword, combat, skill: 'steps aside' })).toBeGreaterThanOrEqual(3);
  });
  it('is over sooner for who melts the amber of Grumm, and with fewer bruises', () => {
    const { sword, difficulty } = DUNGEONS.amber;
    const seconds = (turnsLenses: boolean) => {
      const runs = [1, 2, 3, 4].map((seed) =>
        play(seed, {
          ...{ id: 'amber', sword, suit: sword, combat: 400 * difficulty ** 2, skill: 'steps aside' },
          turnsLenses,
        }),
      );
      return [runs.reduce((n, { time }) => n + time, 0), runs.reduce((n, { hurt }) => n + hurt, 0)] as const;
    };
    const [[plain, bruises], [melted, fewer]] = [seconds(false), seconds(true)];
    expect(plain - melted).toBeGreaterThan(4 * 15);
    expect(fewer).toBeLessThan(bruises);
  });
  it('takes half of everything that was picked up after a fall', () => {
    const { trip: run, game } = [1, 2, 3, 4, 5, 6]
      .map((seed) => play(seed, { sword: 0, id: 'amber' }))
      .find((p) => p.trip.result?.safe === false && p.trip.gemCount > 0)!;
    expect(run.result!.kept).toBe(Math.ceil(run.gemCount / 2));
    expect(game.player.stock.gems).toBe(run.result!.kept);
    expect(run.result!.won).toBe(false);
    expect(game.player.quests.times('dungeon')).toBe(0);
  });
  it('shuts its doors during a fight, and opens the next one after it', () => {
    const world = trip(2, { sword: 4 });
    const { game, trip: run } = world;
    enter(world);
    const room = run.plan.rooms[run.room]!;
    run.input.amount = 1;
    for (let i = 0; i < 16; i++) {
      run.input.heading = (i / 16) * Math.PI * 2;
      run.safe = 9;
      for (let t = 0; t < 4; t += DT) game.step(DT);
      expect(standsOn([room], run.hero.position, 0.5)).toBe(true);
    }
    run.input.amount = 0;
    expect([run.canLeave, run.wayOn]).toEqual([false, null]);
    run.queue.length = 0;
    for (const foe of run.foes) foe.health = 0.1;
    run.foesLeft = run.foes.length;
    for (let t = 0; t < 60 && !run.choice; t += DT) {
      run.safe = 9;
      fightOn(run);
      game.step(DT);
    }
    run.takeBoost(run.choice![0]!);
    expect([run.cleared, run.canLeave]).toEqual([2, true]);
    expect(run.wayOn).not.toBeNull();
    run.leave();
    expect(run.result).toMatchObject({ safe: true, won: false, rooms: 2, of: 5 });
  });
  it('goes up at the stairs for who stands still there', () => {
    const { game, trip: run } = trip(1);
    const { x, z } = run.plan.rooms[0]!.fittings.find(({ id }) => id === 'stairs')!;
    for (let t = 0; t < 3; t += DT) game.step(DT);
    expect(run.result).toBeNull();
    run.hero.place({ x, z: z - 2.5 });
    for (let t = 0; t < 2; t += DT) game.step(DT);
    expect(run.result).toMatchObject({ safe: true, rooms: 0 });
  });
  it('breaks barrels with a blow, and they may hold something', () => {
    let coins = 0;
    for (let seed = 1; seed < 9; seed++) {
      const { game, trip: run } = trip(seed);
      const barrel = run.plan.rooms[0]!.fittings.find(isBreakable);
      if (!barrel) continue;
      const toMiddle = middleOf(run.plan.rooms[0]!);
      const d = distance(barrel, toMiddle);
      const at = {
        x: barrel.x + ((toMiddle.x - barrel.x) / d) * 1.3,
        z: barrel.z + ((toMiddle.z - barrel.z) / d) * 1.3,
      };
      run.hero.place(at);
      run.strike();
      for (let t = 0; t < 2; t += DT) game.step(DT);
      expect(run.isBroken(barrel)).toBe(true);
      coins += run.coins;
    }
    expect(coins).toBeGreaterThan(0);
  });
});

/** Straight to a captain at some rank, alone in its hall. */
function meet(captain: CaptainId, rank: Rank, plan: Plan = {}) {
  const world = trip(1, { sword: 4, combat: 2000, id: dungeonOf(captain, rank), ...plan });
  const { trip: wild, game } = world;
  enter(world, throneOf(wild));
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
  it('take turns, and come back stronger', () => {
    expect(DUNGEON_IDS.map((id) => `${captainOf(id)} ${rankOf(id)}`)).toEqual(
      ([1, 2, 3] as const).flatMap((rank) => CAPTAIN_IDS.map((id) => `${id} ${rank}`)),
    );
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
  it('lets everybody fall together with a captain, for no XP', () => {
    const { run, wild, alone, beat, game } = meet('whisper', 1);
    const called = () => wild.foes.filter((f) => f.called && !f.dead);
    expect(run(12, () => (alone(), (wild.safe = 1), called().length > 0))).toBe(true);
    const xp = game.player.xp.combat;
    expect(beat()).toBe(true);
    expect(called()).toEqual([]);
    expect([wild.foesLeft, wild.fighting]).toEqual([0, false]);
    expect(game.player.xp.combat - xp).toBe(60);
  });
  it('leave a chest behind, and what is in it is safe at once', () => {
    const { run, wild, beat, game, events } = meet('skitter', 2);
    const opened: string[] = [];
    events.on('hoardOpened', () => void opened.push('chest'));
    beat();
    const { gems, coins } = hoardOf('iron', true);
    expect(wild.hoard).toEqual({ gems, coins, isFirst: true });
    expect(game.player.stock).toMatchObject({ gems, coins });
    expect(game.player.quests.times('dungeon')).toBe(5);
    wild.input.amount = 0;
    run(3);
    expect(wild.wayOn).toBe(wild.chest);
    expect(wild.haul.parts).toEqual({ cog: 3 });
    run(20, () => {
      wild.input.heading = headingTo(wild.hero.position, wild.chest);
      wild.input.amount = 1;
      return wild.chestIsOpen;
    });
    run(4);
    expect(opened).toEqual(['chest']);
    expect(wild.result).toMatchObject({ safe: true, won: true, rooms: 4, parts: { cog: 3 }, lost: 0 });
    expect(wild.result!.trophy).toEqual({ captain: 'skitter', rank: 2, isNew: true });
    expect(game.player.stock.count('cog')).toBe(3);
    expect(game.save().player.hunts).toEqual({
      beaten: { skitter: { n: 1, rank: 2 } },
      won: { iron: 1 },
      camps: [],
    });
  });
  it('give less the second time', () => {
    const change = (s: GameState) => {
      s.player.hunts.won = { cellar: 1 };
      s.player.hunts.beaten = { grumm: { n: 1, rank: 1 } };
    };
    const { beat, wild } = meet('grumm', 1, { change });
    beat();
    expect(wild.hoard).toEqual({ ...hoardOf('cellar', false), isFirst: false });
    expect(wild.hoard!.gems).toBeLessThan(hoardOf('cellar', true).gems);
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
  const world = trip(1, { sword: 4, id: 'amber' });
  const { game, trip: wild } = world;
  enter(world);
  wild.boosts.push('wave');
  for (let t = 0; t < 40 && wild.fighting; t += DT) {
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
    const { x, z } = enterEmpty(world);
    const { size, speed, hp } = FOES[kind];
    const foe = new Foe({ kind, gem: false, at: { x, z: z + away }, size, speed, health: hp });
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
  it('never fill a room with archers and mages', () => {
    let most = 0;
    for (const id of ['amber', 'sand', 'storm'] as const) {
      const world = trip(3, { id });
      const { trip: wild, game } = world;
      for (const room of [firstFight(wild), throneOf(wild)]) {
        enter(world, room);
        for (let t = 0; t < 25; t += DT) {
          wild.safe = 1;
          game.step(DT);
          for (const kind of ['archer', 'mage'] as const) {
            const n = wild.foes.filter((f) => f.kind === kind).length;
            most = Math.max(most, n);
            expect(n).toBeLessThanOrEqual(togetherAt(kind, wild.danger, room === throneOf(wild)));
          }
        }
        wild.foes.length = wild.foesLeft = wild.queue.length = 0;
      }
    }
    expect(most).toBeGreaterThan(1);
  });
});

/** One foe on the field, this many paces ahead, and more behind it. */
function facing(kind: RankId, away: number, more: number[] = [], plan: Plan = {}) {
  const world = trip(1, { sword: 4, bow: 4, staff: 4, ...plan });
  const { trip: wild, game } = world;
  enterEmpty(world);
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
  it('gives half of the arrows back after a fight', () => {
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
    // Four arrows pushed it out of reach.
    first.body.place({ x: wild.hero.position.x, z: wild.hero.position.z + 6 });
    run(DT);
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
    for (const uses of ['bow', 'both'] as const)
      for (const seed of [1, 2, 3]) {
        const plan = { id: 'amber', sword: 4, bow: 4, combat: 4000, uses } as const;
        expect(play(seed, { ...plan, skill: 'steps aside' }).trip.cleared).toBeGreaterThanOrEqual(3);
      }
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
  it('keeps its spell from the first cast of a fight until the next one', () => {
    const { wild, shoot, run } = casting('ice', 'minion');
    shoot(false);
    expect([wild.canChoose, wild.chooseSpell('fire'), wild.spell]).toEqual([false, false, 'ice']);
    for (const foe of wild.foes) foe.health = 0.1;
    wild.foesLeft = 1;
    shoot(false);
    run(1);
    wild.takeBoost(wild.choice![0]!);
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
        const plan = { id: 'amber', sword: 4, bow: 4, staff: 4, combat: 4000, uses } as const;
        expect(play(seed, { ...plan, skill: 'steps aside' }).trip.cleared).toBeGreaterThanOrEqual(3);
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
    foes[1]!.body.place({ x: wild.hero.position.x + 2.5, z: wild.hero.position.z + 6 });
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
