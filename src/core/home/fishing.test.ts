import { describe, expect, it } from 'vitest';
import {
  FISH_IDS,
  FISH_POT,
  FISHING_LEVELS,
  fishInfo,
  FISHING,
  type FishId,
  isLegend,
  PIECES,
  LANDMARK_IDS,
  QUEST_IDS,
  RARITIES,
  SEA_LEVEL,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance } from '../math';
import { Rng } from '../rng';
import {
  challengeOf,
  chancesOf,
  gemsFished,
  pickFish,
  pullsOf,
  richness,
  sizeOf,
  type Waters,
} from '../rules/fishing';
import { levelOf } from '../rules/skills';
import { HOME_RIVER } from './island';
import { LANDMARK_SPOTS } from './layout';
import { wearing } from '../rules/items';

const DT = 1 / 60;
const RIVER: Waters = {
  kind: 'river',
  rich: 0,
  isle: 'home',
  night: false,
  storm: false,
  level: 1,
  bait: null,
  gone: [],
};
const SEA: Waters = { ...RIVER, kind: 'sea', level: SEA_LEVEL };
const ids = (waters: Waters) => chancesOf(waters).map((f) => f.id);
const chance = (waters: Waters, id: FishId) => chancesOf(waters).find((f) => f.id === id)?.chance ?? 0;

function start(change: (state: GameState) => void = () => undefined, seed = 1) {
  const state = newGame();
  Object.assign(state.player.items.worn, wearing({ axe: 1, pick: 1 }).worn);
  state.player.quests.done = QUEST_IDS.slice(0, QUEST_IDS.indexOf('sleep') + 1);
  state.player.stock.hasChest = true;
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(seed), events);
  const { home, player } = game;
  home.playing = true;
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += DT) {
      each?.();
      game.step(DT);
    }
  };
  /** On the bank beside a fishing spot. */
  const toWater = (index = 0) => {
    const spot = home.fishing.spots[index]!;
    home.hero.place(HOME_RIVER.bank(HOME_RIVER.nearest(spot), 1, 0.8));
    run(0.1);
    return spot;
  };
  /** Casts whenever it can, and pulls at the right moment. */
  const fish = () => (home.fishing.perfect || home.offer?.id === 'cast') && home.accept();
  const strings = () => home.loose.filter((l) => l.what === 'string');
  return { game, home, player, events, run, toWater, fish, strings };
}
const withRod = (s: GameState) => {
  Object.assign(s.player.items.worn, wearing({ rod: 1 }).worn);
  s.player.quests.done.push('string');
  // They know the float already.
  s.player.quests.counts.float = 1;
};

describe('the rod', () => {
  it('takes the only string in the world, which lies at whichever landmark comes first', () => {
    const { home, player, run, toWater, strings } = start((s) => (s.player.stock.pack = { wood: 3 }));
    expect(strings()).toHaveLength(LANDMARK_IDS.length);
    for (const id of LANDMARK_IDS)
      expect(strings().some((at) => distance(at, LANDMARK_SPOTS[id]) < 13)).toBe(true);
    toWater();
    // Only someone who is after fish sees what a rod takes.
    expect(home.offer).toBeNull();
    player.pin('string');
    run(0.1);
    expect(home.offer).toMatchObject({ id: 'rod', ready: false });

    home.hero.place(strings()[1]!);
    run(1.5);
    expect(player.stock.count('string')).toBe(1);
    expect(strings()).toHaveLength(0);
    run(4);
    expect(strings()).toHaveLength(0);
    expect(player.quests.isDone('string')).toBe(true);

    toWater();
    expect(home.offer).toMatchObject({ id: 'rod', ready: true });
    home.accept();
    expect(player.rod).toBe(1);
    expect([player.stock.count('wood'), player.stock.count('string')]).toEqual([0, 0]);
    run(4);
    expect(strings()).toHaveLength(0);
  });
  it('can always be made: a string that was thrown away is out there again', () => {
    const { player, run, strings } = start((s) => (s.player.stock.pack = { string: 1 }));
    expect(strings()).toHaveLength(0);
    player.stock.use('string');
    run(4);
    expect(strings()).toHaveLength(LANDMARK_IDS.length);
  });
});

describe('fishing', () => {
  it('shows every fish that may bite, and leaves to chance which one does', () => {
    const { home, toWater } = start(withRod);
    toWater();
    const { offer } = home;
    expect(offer).toMatchObject({ id: 'cast', label: 'Cast', ready: true });
    expect(offer!.fishes!.map((f) => f.id)).toEqual(['perch', 'bream', 'trout', 'carp', 'pike']);

    const firsts = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const other = start(withRod, seed);
      other.toWater();
      other.home.accept();
      other.run(2);
      firsts.add(other.home.fishing.fish);
    }
    expect(firsts.size).toBeGreaterThan(2);
  });

  it('keeps the same fish after a new cast, and loses it after a pull that is too early or too late', () => {
    for (const early of [true, false]) {
      let changed = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const { home, run, toWater } = start(withRod, seed);
        toWater();
        home.accept();
        run(2);
        const first = home.fishing.fish;
        home.fishing.stop();
        run(0.1);
        home.accept();
        run(2);
        expect(home.fishing.phase).toBe('wait');
        expect(home.fishing.fish).toBe(first);
        if (early) home.accept();
        run(early ? 2 : 12);
        expect(home.fishing.missed).toBe(early ? 'early' : 'late');
        if (home.fishing.fish !== first) changed += 1;
      }
      expect(changed).toBeGreaterThan(5);
    }
  });

  it('moves the float in three steps: still, jiggling, and under water until it is too late', () => {
    const { home, events, run, toWater } = start(withRod);
    toWater();
    const seen: string[] = [];
    let time = 0;
    const at: Record<string, number> = {};
    for (const name of ['fishBites', 'floatSinks', 'fishGone'] as const)
      events.on(name, () => {
        seen.push(name);
        at[name] ??= time;
      });
    home.accept();
    run(11, () => (time += DT));
    expect(seen).toEqual(['fishBites', 'floatSinks', 'fishGone']);
    expect(at.floatSinks! - at.fishBites!).toBeCloseTo(FISHING.warning, 1);
    expect(at.fishGone! - at.floatSinks!).toBeCloseTo(home.fishing.window, 1);
  });
  it('gives who has to learn it more time, until the first catch', () => {
    const { home, player, run, toWater, fish } = start((s) => {
      withRod(s);
      delete s.player.quests.counts.float;
    });
    toWater();
    home.accept();
    run(2);
    expect([home.fishing.isLearning, home.fishing.window]).toEqual([true, FISHING.first]);
    for (let t = 0; t < 40 && home.fishing.isLearning; t++) run(1, fish);
    expect(player.quests.did('float')).toBe(true);
    run(3, fish);
    expect(home.fishing.window).toBeLessThan(FISHING.first);
  });

  it('catches a fish in about ten seconds with a perfect pull, after a warning', () => {
    const { home, player, events, run, toWater } = start(withRod);
    const spot = toWater();
    let [time, warned, open, landed] = [0, 0, 0, 0];
    events.on('fishBites', () => (warned = time));
    events.on('fishCaught', () => (landed = time));
    home.accept();
    run(14, () => {
      time += DT;
      if (home.fishing.perfect) open ||= time;
      // At the very end of the window.
      if (home.fishing.perfect && home.fishing.left < 0.03) home.accept();
    });
    expect(fishInfo(home.fishing.fish).rarity).toBe('common');
    expect(open - warned).toBeCloseTo(FISHING.warning, 1);
    expect(landed - open).toBeCloseTo(FISHING.window + 0.6, 0);
    expect(landed).toBeGreaterThan(8.5);
    expect(landed).toBeLessThan(10.5);
    expect(player.stock.count('fish')).toBe(1);
    expect(spot.fish).toBe(FISHING.perSpot - 1);
    expect(player.fish[home.fishing.fish]?.n).toBe(1);
  });

  it('gives nothing for a pull that is too early or too late, and stops when the player walks away', () => {
    const { home, player, events, run, toWater } = start(withRod);
    const spot = toWater();
    const missed: boolean[] = [];
    events.on('fishGone', ({ early }) => missed.push(early));
    home.accept();
    run(5);
    home.accept();
    expect(home.fishing.phase).toBe('lost');
    run(10);
    expect(missed).toEqual([true, false]);
    expect([player.stock.count('fish'), spot.fish, player.xp.fishing]).toEqual([0, FISHING.perSpot, 0]);
    home.input.amount = 1;
    run(0.1);
    expect(home.fishing.phase).toBeNull();
  });

  it('empties a spot until the morning, and leaves the fish when there is no room', () => {
    const { home, player, run, toWater, fish } = start(withRod);
    const spot = toWater();
    run(75, fish);
    expect(spot.fish).toBe(0);
    expect(home.offer?.id).not.toBe('cast');
    expect(player.quests.isDone('fish')).toBe(true);
    const full = start((s) => {
      withRod(s);
      s.player.stock.pack = { fish: 20 };
    });
    full.toWater();
    expect(full.home.offer?.id).not.toBe('cast');
  });

  it('gives one fish more from level 15', () => {
    const caught = (level: number) => {
      const { player, run, toWater, fish, events } = start((s) => {
        withRod(s);
        while (levelOf(s.player.xp.fishing).level < level) s.player.xp.fishing += 10;
      });
      let more = NaN;
      events.on('fishCaught', ({ fish: id }) => {
        more = player.stock.count('fish') - RARITIES[fishInfo(id).rarity].gives;
      });
      toWater();
      run(20, () => Number.isNaN(more) && fish());
      return more;
    };
    expect(caught(FISHING.more - 1)).toBe(0);
    expect(caught(FISHING.more)).toBe(1);
  });

  it('brings gems now and then, instead of a fish', () => {
    const { home, player, events, run, toWater, fish } = start(withRod);
    let gems = 0;
    let fishes = 0;
    events.on('gemsFished', ({ n }) => (gems += n));
    events.on('fishCaught', () => (fishes += 1));
    toWater();
    // The next number of the dice says two gems.
    home.accept();
    run(12, () => {
      if (!home.fishing.perfect) return;
      home.rng.next = () => 0;
      fish();
    });
    expect([gems, fishes]).toEqual([2, 0]);
    expect(player.stock.gems).toBe(2);
    expect(player.stock.count('fish')).toBe(0);
  });
});

describe('the water', () => {
  const N = 20_000;
  const share = (wanted: (rng: Rng) => boolean) => {
    const rng = new Rng(3);
    let n = 0;
    for (let i = 0; i < N; i++) if (wanted(rng)) n += 1;
    return n / N;
  };

  it('has better fish and more gems far from home', () => {
    const rare = (rich: number) =>
      share((rng) => ['rare', 'legendary'].includes(fishInfo(pickFish({ ...SEA, rich }, rng)).rarity));
    expect(rare(0)).toBeLessThan(0.03);
    expect(rare(0.5)).toBeGreaterThan(rare(0) * 4);
    expect(rare(1)).toBeGreaterThan(0.4);
    const gems = (rich: number, n: number) => share((rng) => gemsFished(rich, rng) === n);
    expect(gems(0, 1)).toBeCloseTo(0.02, 2);
    expect(gems(0, 2)).toBeCloseTo(0.01, 2);
    expect(gems(1, 1)).toBeCloseTo(0.06, 2);
  });
  it('gives every fish the chance that the button shows, and rarer fish less close to home', () => {
    for (const water of [RIVER, SEA])
      for (const rich of [0, 0.3, 1]) {
        const chances = chancesOf({ ...water, rich });
        expect(chances.reduce((sum, f) => sum + f.chance, 0)).toBeCloseTo(1);
        // Every fish is counted in the same draws, because drawing again for each of them takes seconds.
        const caught = new Map<string, number>();
        const rng = new Rng(3);
        for (let i = 0; i < N; i++) {
          const id = pickFish({ ...water, rich }, rng);
          caught.set(id, (caught.get(id) ?? 0) + 1);
        }
        for (const { id, chance: part } of chances) expect((caught.get(id) ?? 0) / N).toBeCloseTo(part, 1);
      }
    expect(chancesOf(RIVER).map((f) => Math.round(f.chance * 100))).toEqual([40, 40, 9, 9, 2]);
    expect(ids({ ...SEA, rich: 0.3 }).at(-1)).toBe('moonfish');
  });
  it('is the same around the first camp, and better with every step from there', () => {
    expect(richness(5)).toBe(0);
    expect(richness(20)).toBe(0);
    expect(richness(100)).toBeGreaterThan(richness(60));
    expect(richness(900)).toBe(1);
  });

  it('makes rare fish slower and harder, until the player is good enough', () => {
    const first = challengeOf('perch', { rich: 0, level: 1 });
    expect(first).toEqual({ wait: FISHING.wait, window: FISHING.window });
    expect(challengeOf('perch', { rich: 0, level: 5 }).window).toBeGreaterThan(first.window);
    const hard = challengeOf('moonfish', { rich: 1, level: 1 });
    expect(hard.wait).toBeGreaterThan(first.wait * 1.5);
    expect(hard.window).toBe(FISHING.least);
    expect(challengeOf('moonfish', { rich: 1, level: 21 }).window).toBeCloseTo(FISHING.window);
    expect(challengeOf('moonfish', { rich: 1, level: SEA_LEVEL }).window).toBe(FISHING.least);
  });

  it('has fish of every size that the book promises', () => {
    const rng = new Rng(8);
    for (const id of FISH_IDS) {
      const [least, most] = fishInfo(id).size;
      for (let i = 0; i < 50; i++) {
        const size = sizeOf(id, 0.5, rng);
        expect(size).toBeGreaterThanOrEqual(least);
        expect(size).toBeLessThanOrEqual(most);
      }
    }
  });
});

describe('what decides the fish', () => {
  it('likes its own bait, and only that brings a legend', () => {
    expect(chance({ ...RIVER, bait: 'worm' }, 'trout')).toBeGreaterThan(chance(RIVER, 'trout') * 2);
    expect(chance({ ...RIVER, bait: 'minnow' }, 'pike')).toBeGreaterThan(chance(RIVER, 'pike') * 3);
    const right: Waters = { ...RIVER, level: FISHING_LEVELS.legends, night: true, bait: 'worm' };
    expect(ids(right)).toContain('mossback');
    for (const wrong of [
      { level: FISHING_LEVELS.legends - 1 },
      { night: false },
      { bait: null },
      { gone: ['mossback'] as const },
    ])
      expect(ids({ ...right, ...wrong })).not.toContain('mossback');
  });
  it('has night fish, storm fish and fish of one island, from the level that opens them', () => {
    const night: Waters = { ...RIVER, level: FISHING_LEVELS.night, night: true };
    expect(ids(night)).toEqual(expect.arrayContaining(['eel', 'catfish']));
    expect(ids({ ...night, level: FISHING_LEVELS.night - 1 })).not.toContain('eel');
    expect(ids({ ...night, night: false, storm: true })).toContain('salmon');
    expect(ids({ ...SEA, isle: 'frost' })).toContain('icecod');
    expect(ids(SEA)).not.toContain('icecod');
    expect(ids({ ...SEA, kind: 'deep' })).toEqual(expect.arrayContaining(['herring', 'halibut']));
  });
  it('can bring every fish there is', () => {
    const all = new Set<string>();
    for (const kind of ['river', 'sea', 'deep'] as const)
      for (const isle of ['home', 'golden', 'frost', 'blossom'] as const)
        for (const bait of ['worm', 'minnow', 'glowcap'] as const)
          for (const id of ids({ kind, isle, bait, rich: 1, night: true, storm: true, level: 50, gone: [] }))
            all.add(id);
    expect([...all].sort()).toEqual([...FISH_IDS].sort());
  });
  it('uses up a bait with every fish that bites, and a bait that is gone is off the hook', () => {
    const { home, player, run, toWater, fish } = start((s) => {
      withRod(s);
      s.player.stock.pack = { worm: 1 };
    });
    toWater();
    const before = home.offer!.fishes!;
    home.fishing.putOn('worm');
    run(0.1);
    expect(home.offer!.fishes).not.toEqual(before);
    for (let t = 0; t < 40 && !player.stock.count('fish') && !player.stock.gems; t++) run(1, fish);
    expect(player.stock.count('worm')).toBe(0);
    expect(home.fishing.bait).toBeNull();
  });
  it('tells when a miss costs the bait, and when the last one is gone', () => {
    const { home, player, events, run, toWater } = start((s) => {
      withRod(s);
      s.player.stock.pack = { worm: 2 };
    });
    const used: [left: number, caught: boolean][] = [];
    events.on('baitUsed', ({ left, caught }) => used.push([left, caught]));
    toWater();
    home.fishing.putOn('worm');
    home.accept();
    run(3);
    // Too early: the fish has not touched it.
    home.accept();
    expect(home.fishing.phase).toBe('lost');
    expect([used, player.stock.count('worm')]).toEqual([[], 2]);
    // Nobody pulls, so the fish eat them one by one.
    run(40, () => used.length === 1 && expect(home.fishing.isOutOfBait).toBe(false));
    expect(used).toEqual([
      [1, false],
      [0, false],
    ]);
    expect(home.fishing.isOutOfBait).toBe(true);
    home.fishing.stop();
    home.fishing.putOn(null);
    expect(home.fishing.isOutOfBait).toBe(false);
  });
});

describe('a big fish', () => {
  /** A pike on the hook, which takes two pulls. */
  const hook = (rod: 1 | 3 = 1) => {
    const world = start((s) => {
      withRod(s);
      Object.assign(s.player.items.worn, wearing({ rod: rod }).worn);
    });
    const { home, run, toWater } = world;
    toWater();
    home.accept();
    run(1.5);
    home.fishing.fish = 'pike';
    const { wait, window } = challengeOf('pike', { rich: 0, level: 1 }, rod);
    Object.assign(home.fishing, { wait, window, left: wait });
    const pull = () => {
      run(12, () => home.fishing.perfect && home.fishing.phase === 'wait' && !done() && home.accept());
    };
    const before = home.fishing.pulled;
    const done = () => home.fishing.pulled > before;
    pull();
    expect(home.fishing.pulled).toBe(1);
    return world;
  };
  it('takes more pulls, each quicker, and then it is caught', () => {
    const { home, player, run, events } = hook();
    const caught: string[] = [];
    events.on('fishCaught', (e) => caught.push(e.fish));
    const first = challengeOf('pike', { rich: 0, level: 1 });
    expect(home.fishing.wait).toBeLessThan(first.wait);
    run(0.1);
    home.rng.next = () => 0.5;
    if (home.fishing.phase !== 'wait') run(0.8);
    run(8, () => home.fishing.perfect && home.accept());
    expect(caught[0]).toBe('pike');
    expect(player.fish.pike?.n).toBe(1);
  });
  it('is gone after a miss. A better rod holds it once', () => {
    for (const [rod, slips] of [
      [1, 0],
      [3, 1],
    ] as const) {
      const { home, events, run } = hook(rod);
      const ends: (string | null)[] = [];
      events.on('fishGone', ({ fight }) => ends.push(fight));
      for (let i = 0; i < 60 && !ends.includes('lost'); i++) run(0.5);
      expect(ends).toEqual([...Array<string>(slips).fill('slips'), 'lost']);
      expect(home.fishing.pulled).toBe(0);
    }
  });
  it('gives up sooner with an iron rod, and legends fight longest', () => {
    expect([pullsOf('perch', 1), pullsOf('pike', 4), pullsOf('mossback', 1), pullsOf('mossback', 4)]).toEqual(
      [1, 2, 4, 3],
    );
    for (const id of FISH_IDS.filter(isLegend))
      expect(challengeOf(id, { rich: 1, level: 30 }).window).toBeLessThan(FISHING.window);
  });
});

describe('the fish pot', () => {
  it('fills while the player is away, and is emptied by hand', () => {
    const { home, player, run, toWater } = start(withRod);
    const spot = toWater();
    const { position } = home.hero;
    home.pieces.add({
      id: 'fishpot',
      key: 't',
      x: position.x,
      z: position.z,
      turn: 0,
      pot: { fish: 0, left: 5 },
    });
    home.away(FISH_POT.every * 20);
    expect(home.pieces.pots[0]!.pot.fish).toBe(FISH_POT.holds);
    spot.fish = 0;
    run(0.2);
    expect(home.offer).toMatchObject({ id: 'empty' });
    home.accept();
    expect(player.stock.count('fish')).toBe(FISH_POT.holds);
    expect(PIECES.fishpot.needs.level).toBe(25);
  });
});

describe('the fish book', () => {
  it('remembers every kind with its biggest catch', () => {
    const { game, player } = start(withRod);
    expect(player.noteFish('trout', 40)).toBe('new');
    expect(player.noteFish('trout', 30)).toBeNull();
    expect(player.noteFish('trout', 41)).toBe('record');
    expect(game.save().player.fish).toEqual({ trout: { n: 3, best: 41 } });
  });
});
