import { describe, expect, it } from 'vitest';
import {
  ARROWS,
  entries,
  GRADE,
  GRADES,
  ITEM_IDS,
  itemInfo,
  PIECES,
  RUNES,
  suitInfo,
  WEAVING,
  coinsForGood,
  priceOfGoods,
  type ItemId,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { levelOf } from '../rules/skills';
import { nameOfCopy, wearing } from '../rules/items';
import { newQueue } from '../rules/workQueue';
import { homeLayout } from './layout';
import { newMarket } from './market';
import { todoOf } from './todo';
import { hammer } from './testPilot';

const DT = 1 / 60;
const copies = (ids: readonly ItemId[]) => ids.map((id) => ({ id }));

/** A house with the bed of the player, and what is needed here beside it. */
const PLACED = [
  ['wall', -3, -4, 0],
  ['wall', -1, -4, 0],
  ['wall', -3, 0, 0],
  ['door', -1, 0, 0],
  ['wall', -4, -3, 1],
  ['wall', -4, -1, 1],
  ['wall', 0, -3, 1],
  ['wall', 0, -1, 1],
  ['bed', -3, -3, 0],
  ['gearchest', -1, -3, 0],
  ['chest', -3, 3, 0],
  ['anvil', 1, 3, 0],
] as const;
/** Someone who can forge everything, beside an anvil and a gear chest, with nothing in the way. */
function start(change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  const { player, home } = state;
  player.items = wearing({ axe: 4, pick: 4 });
  for (const skill of ['smithing', 'carrying', 'crafting'] as const) player.xp[skill] = 1e7;
  player.quests.done = ['flint', 'tree', 'pick', 'stone', 'room', 'bed', 'chest', 'sleep', 'smelt', 'forge'];
  player.quests.counts = { forge: 1 };
  Object.assign(player.stock, { hasChest: true, chest: { wood: 20, ironbar: 60, goldbar: 20 } });
  const { trees, rocks } = homeLayout();
  home.felled = trees.map((_, i) => i);
  home.mined = rocks.map((_, i) => i);
  for (const [id, x, z, turn] of PLACED)
    home.pieces.push({ id, ...snap(PIECES[id].kind, x, z, turn), ...(id === 'bed' && { owner: 0 }) });
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(1), events);
  const { home: sim } = game;
  sim.playing = true;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) game.step(DT);
  };
  const forge = (id: ItemId) => {
    sim.hero.place({ x: 1, z: 1.5 });
    const began = sim.smithy.forge(id);
    // Cloth and leather without metal need no blow of the player.
    if (!sim.smithy.hot) run(5);
    hammer(sim, run, false);
    run(1);
    return began;
  };
  return { game, home: sim, player: game.player, events, run, forge };
}

describe('forging', () => {
  it('puts on what is better, and keeps every other copy in the bag', () => {
    const { player, forge } = start();
    const bars = player.stock.count('ironbar');
    expect(forge('helmet4')).toBe(true);
    expect(player.items.worn.helmet).toEqual({ id: 'helmet4' });
    expect(player.stock.count('ironbar')).toBe(bars - itemInfo('helmet4').forge!.cost.ironbar!);
    forge('helmet4');
    expect(player.items.bag).toEqual([{ id: 'helmet4' }]);
    expect(player.items.count('helmet4')).toBe(2);
  });

  it('only the player strikes, and whoever walks away loses nothing', () => {
    const { home, player, events, run } = start();
    const left = [] as unknown[];
    events.on('forgingLeft', () => left.push(1));
    const bars = player.stock.count('ironbar');
    const begin = () => {
      home.builder.close();
      home.hero.place({ x: 1, z: 1.5 });
      expect(home.smithy.forge('helmet4')).toBe(true);
      run(2);
    };
    begin();
    // It never finishes by itself, however long the player waits.
    run(40);
    expect(home.smithy.hot).toMatchObject({ blows: 0 });
    expect(home.smithy.teaches).toBe(true);
    const ways = [
      () => home.openBuilder(),
      () => home.smithy.forge('boots4'),
      () => home.smithy.forgeNails('ironbar'),
      () => Object.assign(home.input, { amount: 1, heading: 0 }),
    ];
    for (const [i, away] of ways.entries()) {
      if (i) begin();
      away();
      run(0.5);
      expect(left).toHaveLength(i + 1);
      expect(player.items.count('helmet4')).toBe(0);
      Object.assign(home.input, { amount: 0 });
      home.smithy.leave();
      left.length = i + 1;
    }
    expect(player.stock.count('ironbar')).toBeGreaterThan(bars - 3);
  });
  it('is fine with three blows on gold, and that makes it better', () => {
    const { home, player, run } = start((s) => void (s.player.stock.chest.willow = 50));
    home.hero.place({ x: 1, z: 1.5 });
    home.rng.chance = () => false;
    const make = (good: boolean) => {
      expect(home.smithy.forge('sword4')).toBe(true);
      hammer(home, run, good);
      run(3);
    };
    make(false);
    const plain = player.items.powerOf('sword');
    expect(player.items.worn.sword).toEqual({ id: 'sword4' });
    make(true);
    // Better work goes on at once, and the other one in the bag.
    expect(player.items.worn.sword).toEqual({ id: 'sword4', grade: GRADE.fine });
    expect(player.items.bag).toEqual([{ id: 'sword4' }]);
    expect(player.items.powerOf('sword')).toBeCloseTo(plain * (1 + GRADES[GRADE.fine].power));
    expect(player.quests.times('goodblow')).toBe(3);
    // Sometimes it is a masterpiece, with a name of its own.
    home.rng.chance = () => true;
    make(true);
    const { sword } = player.items.worn;
    expect(sword).toMatchObject({ grade: GRADE.master });
    expect(nameOfCopy(sword!)).not.toBe(itemInfo('sword4').name);
    // The lesson is over, until the player keeps missing.
    for (let i = 0; i < 2; i++) make(false);
    expect(home.smithy.forge('sword4')).toBe(true);
    expect(home.smithy.teaches).toBe(true);
  });

  it('counts five different pieces for the quest of the iron suit', () => {
    const { home, player, forge } = start();
    forge('helmet4');
    forge('helmet4');
    expect(player.quests.quest('armor').count).toBe(1);
    expect(todoOf(home, 'armor').filter(({ done }) => done)).toHaveLength(1);
    for (const id of suitInfo('metal4').items) forge(id);
    expect(player.items.suit?.id).toBe('metal4');
    expect(player.quests.quest('armor').count).toBe(5);
  });

  it('stops when the bag is full, before anything is paid', () => {
    const { home, player, forge } = start((s) => {
      s.player.items.bag = copies(Array<ItemId>(20).fill('boots2'));
    });
    const before = player.stock.count('ironbar');
    expect(home.smithy.forgeProblem('axe4')).not.toBe('');
    expect(forge('axe4')).toBe(false);
    expect(player.stock.count('ironbar')).toBe(before);
  });
});

describe('an armour stand', () => {
  const withSuit = (state: GameState) => {
    state.player.items.chest = copies([...suitInfo('metal4').items, ...suitInfo('metal2').items, 'boots4']);
  };
  it('takes the suit out of the gear chest, and gives it back when it is taken down', () => {
    const { home, player } = start(withSuit);
    expect(player.items.suits).toEqual(['metal4', 'metal2']);
    home.builder.showSuit('metal2');
    expect(home.builder.suit).toBe('metal2');
    home.builder.drag(3 - home.builder.spot.x, -3 - home.builder.spot.z);
    home.builder.confirm();
    const stand = home.pieces.list.find(({ id }) => id === 'armorstand')!;
    expect(stand.suit).toEqual(copies(suitInfo('metal2').items));
    expect(player.items.chest).toHaveLength(6);
    expect(player.quests.did('stand')).toBe(true);
    // The chest cannot go while suits belong in it.
    expect(home.takePiece(home.pieces.list.find(({ id }) => id === 'gearchest')!)).not.toBe('');
    expect(home.takePiece(stand)).toBe('');
    expect(player.items.suits).toEqual(['metal4', 'metal2']);
  });
  it('is saved with its suit', () => {
    const { game, home } = start(withSuit);
    home.builder.showSuit('metal4');
    home.builder.drag(3 - home.builder.spot.x, -3 - home.builder.spot.z);
    home.builder.confirm();
    const again = new Game(structuredClone(game.save()), new Rng(1));
    expect(again.home.pieces.list.find(({ suit }) => suit)?.suit).toEqual(copies(suitInfo('metal4').items));
  });
});

describe('coins', () => {
  const stocked = (state: GameState) => {
    state.player.items.bag = copies(['axe3', 'helmet4', 'minerring']);
    state.player.stock.coins = 10;
    state.home.surprises.trader = {
      deals: [],
      wares: [
        { get: { seeds: 3 }, coins: 8, left: 2 },
        { get: { goods: { worm: 5 } }, coins: 900, left: 1 },
      ],
      order: null,
      gift: null,
      market: newMarket(),
    };
  };
  it('come from selling a copy, which can be taken back for the same', () => {
    const { home, player } = start(stocked);
    const { market } = home.surprises.trader;
    const { worth } = itemInfo('helmet4');
    expect(market.sellItem(1)).toBe(true);
    expect(player.stock.coins).toBe(10 + worth);
    expect(player.items.bag).toEqual(copies(['axe3', 'minerring']));
    expect(player.quests.did('sell')).toBe(true);
    expect(market.takeBack(0)).toBe(true);
    expect(player.stock.coins).toBe(10);
    expect(player.items.count('helmet4')).toBe(1);
    expect(market.sellItem(9)).toBe(false);
  });
  it('buy what is on the counter, as often as it is there and as far as they go', () => {
    const { home, player } = start(stocked);
    const { trader } = home.surprises;
    const { seeds } = player.stock;
    expect(trader.buy(1)).toBe(false);
    expect(trader.buy(0)).toBe(true);
    expect(player.stock.coins).toBe(2);
    expect(player.stock.seeds).toBe(seeds + 3);
    expect(trader.today!.wares![0]!.left).toBe(1);
    expect(trader.buy(0)).toBe(false);
  });
  it('never make forging a way to earn more than the material is worth', () => {
    // The best anvil saves one bar in five.
    for (const { worth, forge } of ITEM_IDS.map(itemInfo)) {
      if (!forge) continue;
      expect(worth).toBeLessThanOrEqual(Math.ceil(priceOfGoods(forge.cost) * 0.8));
      // And it always brings more than the bars would.
      const raw = entries(forge.cost).reduce((sum, [good, n]) => sum + coinsForGood(good) * n, 0);
      expect(worth).toBeGreaterThan(raw);
    }
  });
});

describe('what archers use', () => {
  it('makes arrows until the wood or the bars run out, always into the backpack', () => {
    const { home, player, run } = start();
    player.stock.chest.wood = 5;
    expect(home.smithy.makeArrows('ironbar')).toBe(true);
    run(12);
    const { gives } = ARROWS.ironbar;
    expect(player.stock.pack.arrow).toBe(gives * 2);
    expect(player.stock.count('wood')).toBe(1);
    expect(player.quests.quest('arrows').count).toBe(30);
  });
  it('puts feathers on arrows that are there', () => {
    const { home, player, run } = start();
    player.stock.pack.arrow = 25;
    expect(home.smithy.featherArrows()).toBe(false);
    player.stock.pack.feather = 5;
    expect(home.smithy.featherArrows()).toBe(true);
    run(12);
    const { stock } = player;
    expect([stock.count('arrow'), stock.count('featherarrow'), stock.count('feather')]).toEqual([5, 20, 1]);
    expect(player.quests.times('feathered')).toBe(20);
  });
  it('puts studs on leather only with a needle, and takes hides for every piece', () => {
    const { home, player, forge, run } = start();
    expect(home.smithy.forgeProblem('leatherplate4')).not.toBe('');
    expect(home.smithy.makeNeedle()).toBe(true);
    run(4);
    expect(home.smithy.hasNeedle).toBe(true);
    expect(home.smithy.makeNeedle()).toBe(false);
    expect(forge('leatherhelmet2')).toBe(false);
    player.stock.chest.hide = 20;
    for (const id of suitInfo('leather4').items) expect(forge(id), id).toBe(true);
    expect(player.stock.count('hide')).toBe(13);
    expect(player.items.suit?.id).toBe('leather4');
    expect(player.quests.quest('leather').count).toBe(5);
    expect(player.quests.quest('armor').count).toBe(0);
  });
  it('can be learned at a dummy up to level five, the weaker weapon first', () => {
    const { home, player, run } = start((s) => {
      s.player.items = wearing({ axe: 4, pick: 4, sword: 4, bow: 4 });
      s.player.xp.swords = 60;
      s.home.pieces.push({ id: 'dummy', ...snap('thing', -7, -5, 0) });
    });
    home.hero.place({ x: -7, z: -3.8 });
    run(1);
    expect(home.offer).toMatchObject({ id: 'practise', label: 'Practise with your bow' });
    home.offer!.run();
    run(200);
    expect(levelOf(player.xp.archery).level).toBe(5);
    expect(levelOf(player.xp.swords).level).toBe(5);
    expect(player.xp.combat).toBe(0);
    expect(home.offer).toBeNull();
  });
});

describe('what wizards use', () => {
  it('cuts runes out of stone, and far more with ice crystal', () => {
    const { home, player, run } = start();
    Object.assign(player.stock.chest, { stone: 12, crystal: 1 });
    expect(home.smithy.makeRunes('crystal')).toBe(true);
    run(6);
    expect(player.stock.pack.rune).toBe(RUNES.crystal.gives);
    expect(home.smithy.makeRunes('plain')).toBe(true);
    run(12);
    expect(player.stock.pack.rune).toBe(RUNES.crystal.gives + 2 * RUNES.plain.gives);
    expect(player.stock.count('stone')).toBe(0);
    expect(player.quests.quest('runes').count).toBe(24);
  });
  it('weaves cotton in a loom, one at each campfire, and wears a suit of it', () => {
    const { home, player, run, forge } = start((s) => {
      s.player.stock.chest.cotton = 16;
      s.home.pieces.push({ id: 'loom', ...snap('thing', -7, -5, 0), loom: newQueue() });
    });
    home.hero.place({ x: -7, z: -3.8 });
    run(1);
    expect(home.menu).toMatchObject({ id: 'loom' });
    for (let i = 0; i < 6; i++) expect(home.works.add('cloth')).toBe(true);
    expect(home.works.add('cloth')).toBe(false);
    run(WEAVING.time * 2 + 1);
    expect(player.stock.count('cloth')).toBe(2);
    expect(home.away(3600).cloth).toBe(4);
    expect(player.quests.quest('cloth').count).toBe(6);
    player.stock.chest.cloth = 8;
    expect(forge('clothgloves4')).toBe(false);
    home.smithy.makeNeedle();
    run(4);
    for (const id of suitInfo('cloth4').items) expect(forge(id), id).toBe(true);
    expect([player.stock.count('cloth'), player.items.suit?.id]).toEqual([0, 'cloth4']);
    expect(player.quests.quest('robe').count).toBe(5);
    expect(player.items.powerOf('staff')).toBeCloseTo(1.24);
  });
});

describe('a loom', () => {
  it('makes cloth of wool too, once the player knows sheep', () => {
    const { home, player, run } = start((s) => {
      s.home.pieces.push({ id: 'loom', ...snap('thing', -7, -5, 0), loom: newQueue() });
    });
    expect(home.works.jobsAt('loom')).toEqual(['cloth']);
    player.stock.chest.wool = 2;
    expect(home.works.jobsAt('loom')).toEqual(['cloth', 'woolcloth']);
    home.hero.place({ x: -7, z: -3.8 });
    run(1);
    expect(home.works.add('woolcloth')).toBe(true);
    run(WEAVING.time + 1);
    expect([player.stock.count('cloth'), player.stock.count('wool')]).toEqual([1, 0]);
  });
});

describe('jewelry', () => {
  it('helps while it is worn, and only then', () => {
    const { home, player } = start((s) => {
      s.player.items.bag = copies(['carrierchain', 'minerring', 'helperbell']);
    });
    const { carry } = player.stock;
    const [rocks, helpers] = [player.perk('rocks'), player.perk('helpers')];
    home.wear(0);
    expect(player.stock.carry).toBe(carry + 8);
    home.wear(player.items.bag.findIndex(({ id }) => id === 'minerring'));
    expect(player.perk('rocks')).toBeCloseTo(rocks * 1.1);
    // One necklace at a time.
    home.wear(player.items.bag.findIndex(({ id }) => id === 'helperbell'));
    expect(player.stock.carry).toBe(carry);
    expect(player.perk('helpers')).toBeCloseTo(helpers * 1.25);
    home.takeOff('ring');
    expect(player.perk('rocks')).toBeCloseTo(rocks);
  });
});
