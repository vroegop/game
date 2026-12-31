import { describe, expect, it } from 'vitest';
import {
  CHESTS,
  FURNITURE,
  GOOD_IDS,
  PIECE_IDS,
  PIECES,
  pieceInfo,
  QUEST_IDS,
  SURPRISE,
  TRADER,
  WORTH,
  WRECK,
  type Loot,
  type PieceId,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance } from '../math';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { priceFor } from '../rules/loot';
import { Stock } from '../rules/stock';
import { SAVE_VERSION, migrations, parseSave, defaultSave } from '../save/schema';
import { HOME_RIVER } from './island';
import { homeLayout } from './layout';
import { PLAYER } from './pieces';
import { inlandAt, outerAt } from './sea';
import { CHEST, CRATES, place } from './surprises';
import { STALL } from './trader';
import { wearing } from '../rules/items';

const DT = 1 / 60;
/** Someone with a house, a bed and a copper tool. */
function start(change: (state: GameState) => void = () => undefined, seed = 1, today = 100) {
  const state = newGame();
  const { player } = state;
  Object.assign(player.items.worn, wearing({ axe: 2, pick: 2 }).worn);
  player.quests.done = QUEST_IDS.slice(0, QUEST_IDS.indexOf('sleep') + 1);
  player.quests.done.push('smelt', 'forge');
  player.quests.counts = { forge: 1, sleep: 1, bed: 1, bar: 3 };
  player.stock.hasChest = true;
  player.energy.nights = 3;
  house(state);
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(seed), events);
  const { home } = game;
  home.surprises.today = today;
  home.playing = true;
  const seen: (keyof GameEvents)[] = [];
  const mornings: GameEvents['morning'][] = [];
  const emit = events.emit.bind(events);
  events.emit = (type, payload) => {
    seen.push(type);
    emit(type, payload);
  };
  events.on('morning', (morning) => mornings.push(morning));
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) game.step(DT);
  };
  const night = () => {
    game.player.energy.left = 30;
    run(0.1);
    if (home.hearths.own) home.hearths.own.wood = 10;
    home.hero.place(home.ownBed!);
    run(0.1);
    expect(home.offer?.id).toBe('sleep');
    home.accept();
    run(20);
    expect(home.night.now).toBeNull();
    return mornings.at(-1)!;
  };
  /** Uses the button until there is nothing left to do here. */
  const work = (seconds = 20) => {
    for (let t = 0; t < seconds; t += 0.1) {
      if (home.offer?.id === 'salvage' || home.offer?.id === 'dig') home.accept();
      run(0.1);
    }
  };
  return { game, home, player: game.player, events, seen, run, night, work };
}
type Plan = readonly [PieceId, number, number, number];
const HOUSE: readonly Plan[] = [
  ['wall', -3, -4, 0],
  ['wall', -1, -4, 0],
  ['wall', -3, 0, 0],
  ['door', -1, 0, 0],
  ['wall', -4, -3, 1],
  ['wall', -4, -1, 1],
  ['wall', 0, -3, 1],
  ['wall', 0, -1, 1],
  ['bed', -3, -3, 0],
];
/** A finished house by the first fire. Without trees, nothing distracts the hero. */
function house(state: GameState, off = { x: 0, z: 0 }): void {
  const { trees, rocks } = homeLayout();
  state.home.felled = trees.map((_, i) => i);
  state.home.mined = rocks.map((_, i) => i);
  for (const [id, x, z, turn] of HOUSE) {
    const spot = snap(PIECES[id].kind, x + off.x, z + off.z, turn);
    state.home.pieces.push({ id, ...spot, ...(id === 'bed' ? { owner: PLAYER } : {}) });
  }
}
const knowsVillage = (state: GameState) => {
  state.home.village.known = true;
};
const lastWas =
  (last: 'storm' | 'trader', day = 100) =>
  (state: GameState) => {
    knowsVillage(state);
    Object.assign(state.home.surprises, { last, day });
  };
/** Lets the trader have something new tomorrow. */
const traderNext = (state: GameState) => {
  knowsVillage(state);
  Object.assign(state.home.surprises, { next: 'trader', last: 'storm', day: 99 });
};

describe('mornings', () => {
  it('stay quiet until the first copper tool', () => {
    const { night, home } = start((s) => {
      s.player.quests.done = s.player.quests.done.filter((q) => q !== 'forge');
      delete s.player.quests.counts.forge;
    });
    expect(night().surprise).toBeNull();
    expect(home.surprises.wreck).toBeNull();
  });

  it('start with a storm that gathers in the evening and is gone by dawn', () => {
    const { run, home, player, seen, night } = start();
    expect(home.surprises.storm).toBe(0);
    player.energy.left = player.energy.full * 0.35;
    run(0.2);
    expect(seen).toContain('stormGathers');
    const pieces = JSON.stringify(home.pieces.save());
    player.energy.left = 40;
    run(0.2);
    expect(home.surprises.storm).toBeGreaterThan(0.6);
    expect(night().surprise).toEqual({ id: 'storm', lucky: true, chest: true, damaged: false });
    expect(seen).toContain('lightning');
    expect(home.surprises.storm).toBe(0);
    // It never breaks anything.
    expect(JSON.stringify(home.pieces.save())).toBe(pieces);
  });

  it('fill the stall of the trader on every real day, and no more to someone who naps', () => {
    const { night, home } = start(lastWas('storm'));
    // It is still the same day, and hardly any time has passed.
    for (let i = 0; i < 4; i++) expect(night().surprise).toBeNull();
    home.surprises.today = 101;
    expect(night().surprise).toMatchObject({ id: 'trader', lucky: true });
    expect(night().surprise).toBeNull();
  });

  it('have a storm about once in ten nights, never soon after the last', () => {
    const gaps: number[] = [];
    for (let seed = 1; seed <= 30; seed++) {
      const { home } = start(lastWas('storm'), seed);
      for (let nights = 1; ; nights++) {
        home.surprises.nightFalls();
        if (home.surprises.dawn()?.id !== 'storm') continue;
        gaps.push(nights);
        break;
      }
    }
    const { calm, most } = SURPRISE.storms;
    expect(Math.min(...gaps)).toBeGreaterThan(calm);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(most + 1);
    const usual = gaps.reduce((sum, n) => sum + n, 0) / gaps.length;
    expect(usual).toBeGreaterThan(9);
    expect(usual).toBeLessThan(11);
  });

  it.each([1, 2, 3])(
    'fill the stall again for someone who plays on, never twice as late (world %i)',
    (seed) => {
      const { night, run, player } = start(lastWas('storm'), seed);
      let nights = 0;
      for (; nights < 8; nights++) {
        for (let t = 0; t < 4; t++) {
          player.energy.left = 200;
          run(35);
        }
        if (night().surprise) break;
      }
      expect(nights).toBeLessThan(7);
    },
  );

  it('come back after a week without a loss', () => {
    const { night, home } = start(lastWas('trader', 93));
    expect(home.surprises.save().since).toBe(0);
    expect(night().surprise).toMatchObject({ lucky: true });
  });

  it('only fill the stall for someone who found the village', () => {
    const { night } = start((s) => Object.assign(s.home.surprises, { last: 'storm', day: 1 }));
    expect(night().surprise).toBeNull();
  });
});

describe('after a storm', () => {
  it('wreckage lies on the closest beach, within reach and off the building ground', () => {
    for (let seed = 1; seed < 12; seed++) {
      const { night, home } = start(undefined, seed);
      night();
      const wreck = home.surprises.wreck!;
      expect(distance(wreck, home.hero.position)).toBeLessThan(75);
      for (const offset of [CHEST, ...CRATES]) {
        const at = place(wreck, offset);
        expect(inlandAt(at.x, at.z)).toBeGreaterThan(1.6);
        expect(HOME_RIVER.edge(at.x, at.z)).toBeGreaterThan(1);
        expect(home.ground.freeSpot(at, 2)).not.toBeNull();
      }
    }
  });

  it('crates break open, the chest holds gems, and the tide takes what is empty', () => {
    const { night, home, player, work, seen, run } = start();
    night();
    const { surprises } = home;
    expect(surprises.calling?.id).toBe('storm');
    const { gems, seeds } = player.stock;
    for (const offset of [CHEST, ...CRATES]) {
      const at = place(surprises.wreck!, offset);
      const out = place(surprises.wreck!, [offset[0], offset[1] - 1.4]);
      home.hero.place(distance(out, at) > 1 ? out : at);
      run(0.2);
      work(5);
    }
    expect(surprises.hasSalvage).toBe(false);
    expect(surprises.calling?.id).not.toBe('storm');
    expect(seen.filter((type) => type === 'crateHit')).toHaveLength(WRECK.crates * WRECK.blows);
    expect(player.stock.gems).toBeGreaterThanOrEqual(gems + CHESTS.washed.gems[0]);
    expect(player.stock.seeds).toBeGreaterThan(seeds);
    expect(player.quests.isDone('beach')).toBe(true);
    night();
    expect(surprises.wreck).toBeNull();
  });

  it('what was not opened is still there the next day', () => {
    const { night, home } = start();
    night();
    const { wreck } = home.surprises.save();
    night();
    expect(home.surprises.save().wreck).toEqual(wreck);
  });

  it('only things the player knows wash ashore', () => {
    const { night, home } = start();
    night();
    const kinds = new Set(home.loose.map((l) => l.what));
    for (const good of ['tin', 'iron', 'gold', 'crystal', 'blossom'] as const)
      expect(kinds.has(good)).toBe(false);
  });

  it('someone with no room for anything still finds a gem', () => {
    const { night, home, player, run, work, seen } = start((s) => {
      s.player.stock.chest = Object.fromEntries(GOOD_IDS.map((good) => [good, 20]));
    });
    night();
    const before = player.stock.gems;
    home.hero.place(place(home.surprises.wreck!, [CRATES[1]![0], CRATES[1]![1] - 1.3]));
    run(0.2);
    work(3);
    const found = seen.filter((type) => type === 'gemsWashed').length;
    expect(found).toBeGreaterThan(0);
    expect(player.stock.gems).toBe(before + found);
  });
});

describe('the trader', () => {
  it('stands at the stall in the village, day and night', () => {
    const { night, home, run, seen } = start(traderNext);
    expect(night().surprise).toMatchObject({ id: 'trader', lucky: true });
    const { trader } = home.surprises;
    home.hero.place(home.freeSpot({ x: STALL.x + 1, z: STALL.z + 2 }));
    run(0.3);
    expect(home.offer).toMatchObject({ id: 'trade', ready: true });
    expect(trader.met).toBe(true);
    home.accept();
    expect(seen).toContain('traderTalks');
    night();
    expect(trader.today).not.toBeNull();
  });

  it('keeps a gift until the player comes for it', () => {
    const { night, home } = start(traderNext);
    night();
    const { gift, deals } = home.surprises.trader.today!;
    expect(gift).not.toBeNull();
    home.surprises.trader.restock(false);
    expect(home.surprises.trader.today!.gift).toEqual(gift);
    expect(home.surprises.trader.today!.deals).not.toBe(deals);
  });

  it('swaps what the player has a lot of, as often as it is for sale', () => {
    const { night, home, player } = start((s) => {
      traderNext(s);
      s.player.stock.chest = { wood: 20, stone: 20, ore: 20 };
    });
    night();
    const { trader } = home.surprises;
    const { deals } = trader.today!;
    expect(deals).toHaveLength(3);
    for (const { give, get } of deals) {
      expect(player.stock.has(give)).toBe(true);
      for (const good of Object.keys(give)) expect(Object.keys(get.goods ?? {})).not.toContain(good);
    }
    const plan = deals[2]!.get.plan!;
    expect(home.lockOn(plan)).toContain(TRADER.name);
    const before = player.stock.save();
    expect(trader.swap(2)).toBe(true);
    expect(home.lockOn(plan)).toBe('');
    for (const [good, n] of Object.entries(deals[2]!.give))
      expect(player.stock.count(good as 'wood')).toBe((before.chest[good as 'wood'] ?? 0) - n);
    // Only once.
    expect(trader.swap(2)).toBe(false);
    expect(trader.problemWith(trader.today!.deals[2]!)).toBe('Sold');
  });

  it('pays gems for an order and has a gift on the first visit of a day', () => {
    const { night, home, player } = start((s) => {
      traderNext(s);
      s.player.stock.chest = Object.fromEntries(GOOD_IDS.map((good) => [good, 20]));
    });
    night();
    const { trader } = home.surprises;
    const { gems } = trader.today!.order!;
    const before = player.stock.gems;
    expect(trader.fillOrder()).toBe(true);
    expect(trader.fillOrder()).toBe(false);
    expect(player.stock.gems).toBe(before + gems);
    expect(trader.takeGift()).toBe(true);
    expect(trader.takeGift()).toBe(false);
    expect(home.surprises.treasure.at).not.toBeNull();
    // One treasure at a time, so a second map would be lost.
    expect(trader.problemWith({ get: { map: true }, left: 1 })).not.toBe('');
  });

  it('never asks more than fits in the storage, and only for things with a worth', () => {
    for (const hasChest of [false, true])
      for (const value of [5, 20, 60]) {
        const stock = new Stock({ hasChest });
        for (const [good, n] of Object.entries(priceFor(value, stock))) {
          expect(n).toBeGreaterThan(0);
          expect(n).toBeLessThanOrEqual(stock.limit(good as 'wood') * TRADER.asks);
          expect(WORTH[good as 'wood']).toBeGreaterThan(0);
        }
      }
  });

  it('is the only one with plans, for no more than three comfort in all', () => {
    const plans = PIECE_IDS.filter((id) => pieceInfo(id).plan);
    expect(plans.length).toBeGreaterThan(3);
    expect(plans.reduce((sum, id) => sum + (pieceInfo(id).comfort ?? 0), 0)).toBeLessThanOrEqual(3);
    for (const id of plans) expect(pieceInfo(id).needs).toBeUndefined();
    expect(FURNITURE.some((id) => plans.includes(id))).toBe(true);
  });
});

describe('a treasure map', () => {
  const withMap = (seed = 1, change: (s: GameState) => void = () => undefined) => {
    const all = start(change, seed);
    all.home.surprises.receive({ map: true }, all.home.hero.position);
    return all;
  };
  it('marks open ground that the player can walk to', () => {
    for (let seed = 1; seed < 30; seed++) {
      const { home, seen } = withMap(seed);
      const at = home.surprises.treasure.at!;
      expect(seen).toContain('mapFound');
      expect(inlandAt(at.x, at.z)).toBeGreaterThan(5);
      expect(HOME_RIVER.edge(at.x, at.z)).toBeGreaterThan(1.9);
      expect(home.isBlocked(at, 1)).toBe(false);
      expect(home.explorer.knows(at)).toBe(true);
      expect(distance(at, home.hero.position)).toBeGreaterThan(40);
    }
  });

  it('leads to a chest with gems, and then there can be another one', () => {
    const { home, player, run, work, events } = withMap();
    const at = home.surprises.treasure.at!;
    let loot: Loot | null = null;
    events.on('treasureFound', (e) => (loot = e.loot));
    home.hero.place({ x: at.x + 1, z: at.z });
    run(0.3);
    expect(home.offer).toMatchObject({ id: 'dig', ready: true });
    // Nobody builds on top of it.
    expect(home.problemOnSite('stool', snap('thing', at.x, at.z, 0))).toMatch(/buried/);
    work(10);
    expect(loot).not.toBeNull();
    expect(player.stock.gems).toBeGreaterThanOrEqual(CHESTS.buried.gems[0]);
    expect(player.quests.isDone('dig')).toBe(true);
    expect(home.surprises.treasure.at).toBeNull();
    home.surprises.receive({ map: true }, home.hero.position);
    expect(home.surprises.treasure.at).not.toBeNull();
  });

  it('lies on an islet at times, once there is a boat', () => {
    const lands = Array.from({ length: 40 }, (_, seed) => {
      const { home } = withMap(seed + 1, (s) => {
        s.home.dock = {};
        s.home.boat = { id: 'raft', x: -40.5, z: 29.8, heading: 0, level: 0, damaged: false };
      });
      return outerAt(home.surprises.treasure.at!);
    });
    expect(lands.some((land) => land !== null)).toBe(true);
    expect(lands.some((land) => land === null)).toBe(true);
  });
});

describe('a save', () => {
  it('keeps the wreckage, the trader, the map and the plans', () => {
    const { night, home, game } = start((s) => {
      traderNext(s);
      s.home.surprises.wreck = { x: -40, z: 0, turn: 1, crates: [0, 2], chest: 'closed' };
      s.home.surprises.plans = ['plush'];
      s.player.stock.chest = { wood: 20 };
    });
    night();
    home.surprises.receive({ map: true }, home.hero.position);
    const saved = parseSave(JSON.parse(JSON.stringify({ ...defaultSave(), ...game.save() })));
    expect(saved.home.surprises).toEqual(home.surprises.save());
    const again = new Game(saved, new Rng(1));
    expect(again.home.surprises.save()).toEqual(home.surprises.save());
    expect(again.home.surprises.hasPlan('plush')).toBe(true);
  });

  it('of version 21 starts without surprises', () => {
    const { home } = newGame();
    Reflect.deleteProperty(home, 'surprises');
    const { player } = defaultSave();
    let data: unknown = { ...defaultSave(), home, player: { ...player, gear: {} } };
    for (let version = 21; version < SAVE_VERSION; version++) data = migrations[version]!(data);
    expect(parseSave(data).home.surprises).toEqual(newGame().home.surprises);
  });
});
