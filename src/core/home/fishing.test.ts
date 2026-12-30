import { describe, expect, it } from 'vitest';
import { FISH_IDS, fishInfo, FISHING, LANDMARK_IDS, QUEST_IDS, RARITIES, SEA_LEVEL } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance } from '../math';
import { Rng } from '../rng';
import { challengeOf, chancesOf, gemsFished, pickFish, richness, sizeOf } from '../rules/fishing';
import { levelOf } from '../rules/skills';
import { HOME_RIVER } from './island';
import { LANDMARK_SPOTS } from './layout';

const DT = 1 / 60;
function start(change: (state: GameState) => void = () => undefined, seed = 1) {
  const state = newGame();
  Object.assign(state.player.gear, { axe: 1, pick: 1 });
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
  s.player.rod = true;
  s.player.quests.done.push('string');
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
    expect(player.rod).toBe(true);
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
    expect(offer!.fishes!.map((f) => f.id)).toEqual(['perch', 'bream', 'trout', 'pike']);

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

  it('keeps the same fish after an early pull or a new cast, and brings another after a late one', () => {
    let changed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { home, run, toWater } = start(withRod, seed);
      toWater();
      home.accept();
      run(2);
      const first = home.fishing.fish;
      home.accept();
      expect(home.fishing.phase).toBe('lost');
      run(2);
      expect(home.fishing.fish).toBe(first);
      home.fishing.stop();
      run(0.1);
      home.accept();
      run(2);
      expect(home.fishing.phase).toBe('ring');
      expect(home.fishing.fish).toBe(first);
      run(12);
      if (home.fishing.fish !== first) changed += 1;
    }
    expect(changed).toBeGreaterThan(5);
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
      share((rng) => ['rare', 'legendary'].includes(fishInfo(pickFish('sea', rich, rng)).rarity));
    expect(rare(0)).toBeLessThan(0.03);
    expect(rare(0.5)).toBeGreaterThan(rare(0) * 4);
    expect(rare(1)).toBeGreaterThan(0.4);
    const gems = (rich: number, n: number) => share((rng) => gemsFished(rich, rng) === n);
    expect(gems(0, 1)).toBeCloseTo(0.02, 2);
    expect(gems(0, 2)).toBeCloseTo(0.01, 2);
    expect(gems(1, 1)).toBeCloseTo(0.06, 2);
  });
  it('gives every fish the chance that the button shows, and rarer fish less close to home', () => {
    for (const water of ['river', 'sea'] as const)
      for (const rich of [0, 0.3, 1]) {
        const chances = chancesOf(water, rich);
        expect(chances.reduce((sum, f) => sum + f.chance, 0)).toBeCloseTo(1);
        for (const { id, chance } of chances)
          expect(share((rng) => pickFish(water, rich, rng) === id)).toBeCloseTo(chance, 1);
      }
    expect(chancesOf('river', 0).map((f) => Math.round(f.chance * 100))).toEqual([40, 40, 18, 2]);
    expect(chancesOf('sea', 0.3).at(-1)!.id).toBe('moonfish');
  });
  it('is the same around the first camp, and better with every step from there', () => {
    expect(richness(5)).toBe(0);
    expect(richness(20)).toBe(0);
    expect(richness(100)).toBeGreaterThan(richness(60));
    expect(richness(900)).toBe(1);
  });

  it('makes rare fish slower and harder, until the player is good enough', () => {
    const first = challengeOf('perch', 0, 1);
    expect(first).toEqual({ ring: FISHING.ring, window: FISHING.window });
    expect(challengeOf('perch', 0, 5).window).toBeGreaterThan(first.window);
    const hard = challengeOf('moonfish', 1, 1);
    expect(hard.ring).toBeGreaterThan(first.ring * 1.5);
    expect(hard.window).toBe(FISHING.least);
    expect(challengeOf('moonfish', 1, 21).window).toBeCloseTo(FISHING.window);
    expect(challengeOf('moonfish', 1, SEA_LEVEL).window).toBeLessThan(FISHING.window / 2);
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

describe('the fish book', () => {
  it('remembers every kind with its biggest catch', () => {
    const { game, player } = start(withRod);
    expect(player.noteFish('trout', 40)).toBe('new');
    expect(player.noteFish('trout', 30)).toBeNull();
    expect(player.noteFish('trout', 41)).toBe('record');
    expect(game.save().player.fish).toEqual({ trout: { n: 3, best: 41 } });
  });
});
