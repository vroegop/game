import { describe, expect, it } from 'vitest';
import { VILLAGE, VILLAGE_STEPS, VILLAGER_IDS, VILLAGERS, VILLAGERS_SAY } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import { findPath } from '../rules/path';
import { defaultSave, migrations, parseSave } from '../save/schema';
import { START } from './island';
import { inlandAt } from './sea';
import { STALL } from './trader';
import {
  isHouse,
  isOnJetty,
  JUNO_BERTH,
  PLAYGROUND,
  SQUARE,
  VILLAGE_BEDS,
  VILLAGE_GATE,
  VILLAGE_JETTY,
  VILLAGE_ROADS,
  VILLAGE_THINGS,
  VILLAGER_DAYS,
} from './villageLayout';

const DT = 1 / 60;
function start(change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(3), events);
  game.home.playing = true;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) game.step(DT);
  };
  return { game, home: game.home, player: game.player, events, run };
}
const known = (state: GameState) => {
  state.home.village.known = true;
};

describe('the layout of the village', () => {
  it('stands on dry land, in the ground that belongs to it', () => {
    for (const { id, x, z } of VILLAGE_THINGS) {
      if (id === 'jetty') continue;
      expect.soft(inlandAt(x, z), `${id} at ${x}, ${z}`).toBeGreaterThan(id === 'boatOnLand' ? 1 : 4);
      expect.soft(distance({ x, z }, VILLAGE.ground), id).toBeLessThan(VILLAGE.keeps - 3);
    }
    for (const bed of VILLAGE_BEDS) expect(inlandAt(bed.x, bed.z)).toBeGreaterThan(4);
  });

  it('has a jetty that starts on the beach and ends in deep water, beside the boat of the trader', () => {
    const { x, z, heading, length } = VILLAGE_JETTY;
    expect(inlandAt(x, z)).toBeGreaterThan(0);
    const end = { x: x + Math.sin(heading) * length, z: z + Math.cos(heading) * length };
    expect(inlandAt(end.x, end.z)).toBeLessThan(-4);
    expect(inlandAt(JUNO_BERTH.x, JUNO_BERTH.z)).toBeLessThan(-2.4);
    expect(isOnJetty(JUNO_BERTH, 0.8)).toBe(false);
  });

  it('leaves every road, every place of a villager and every bed within reach, at every step', () => {
    for (const trades of [0, 5, 15, 30]) {
      const { home } = start((s) => {
        known(s);
        s.player.quests.counts.trade = trades;
      });
      const { ground } = home;
      const way = (to: Vec2) => findPath(ground, VILLAGE_GATE, to);
      for (const { line } of VILLAGE_ROADS.slice(0, 5))
        for (const at of line.slice(1, -1))
          expect.soft(home.isBlocked(at, 0.3), JSON.stringify(at)).toBe(false);
      for (const id of VILLAGER_IDS) {
        const { work, evening } = VILLAGER_DAYS[id];
        for (const stop of [...work, evening]) {
          const spot = home.freeSpot(stop.at);
          expect
            .soft(distance(spot, stop.at), `${id} ${JSON.stringify(stop)}`)
            .toBeLessThan(stop.sits === 'bench' ? 1.6 : 0.8);
          expect.soft(way(spot), id).not.toBeNull();
        }
      }
      for (const at of PLAYGROUND) expect.soft(home.isBlocked(at, 0.3), JSON.stringify(at)).toBe(false);
    }
  });

  it('has room between its houses', () => {
    const houses = VILLAGE_THINGS.filter(({ id }) => isHouse(id));
    for (const one of houses)
      for (const other of houses) if (one !== other) expect(distance(one, other)).toBeGreaterThan(7);
  });
});

describe('the village', () => {
  it('is found on foot, with a welcome, and gives a quick move that ends at its gate', () => {
    const { home, player, run, events } = start((s) => (s.player.stock.gems = 100));
    const found: unknown[] = [];
    events.on('villageFound', () => found.push(1));
    expect(home.quickMoves.list.some(({ key }) => key === 'village')).toBe(false);
    expect(home.surprises.trader.today).toBeNull();
    home.hero.place(home.freeSpot(VILLAGE_GATE));
    run(0.2);
    expect(found).toHaveLength(1);
    expect(player.stock.gems).toBe(100 + VILLAGE.gems);
    expect(player.quests.times('village')).toBe(1);
    expect(home.surprises.trader.today!.deals).toHaveLength(VILLAGE.swaps);
    expect(home.surprises.trader.today!.gift).not.toBeNull();
    home.hero.place(START);
    expect(home.quickMoves.go('village')).toBe(true);
    expect(distance(home.hero.position, VILLAGE_GATE)).toBeLessThan(3);
    run(1);
    expect(found).toHaveLength(1);
  });

  it('keeps the player from building, planting and lighting fires on its land', () => {
    const { home } = start((s) => {
      known(s);
      s.player.stock.hasChest = true;
      s.player.stock.chest = { wood: 50, stone: 50 };
    });
    for (const at of [SQUARE, VILLAGE_GATE, STALL, VILLAGE.ground])
      expect(home.village.covers(at)).toBe(true);
    const { ground } = VILLAGE;
    expect(home.village.covers({ x: ground.x + VILLAGE.keeps + 1, z: ground.z })).toBe(false);
    home.hero.place(home.freeSpot({ x: ground.x, z: ground.z }));
    home.builder.open('campfire');
    expect(home.builder.problem).toContain(VILLAGE.name);
  });

  it('grows with every trade, and gives more swaps and gems', () => {
    const { home, player, events } = start((s) => {
      known(s);
      s.player.stock.hasChest = true;
      s.player.stock.chest = { wood: 20, stone: 20 };
      Object.assign(s.player.quests.counts, { oak: 1, willow: 1, iron: 1 });
      s.player.quests.counts.trade = VILLAGE_STEPS[0]!.trades - 1;
    });
    const grew: number[] = [];
    events.on('villageGrew', ({ step }) => grew.push(step));
    const { trader } = home.surprises;
    trader.settleIn();
    const things = home.village.obstacles.length;
    expect(trader.swap(0)).toBe(true);
    expect(player.quests.times('trade')).toBe(VILLAGE_STEPS[0]!.trades);
    expect(grew).toEqual([1]);
    expect(home.village.obstacles.length).toBeGreaterThan(things);
    trader.restock(false);
    expect(trader.today!.deals).toHaveLength(VILLAGE.swaps + 1);
  });

  it('has people who work by day and meet on the square in the evening', () => {
    const { home, player, run } = start(known);
    home.hero.place(home.freeSpot(VILLAGE_GATE));
    const before = home.village.people.map(({ body }) => ({ ...body.position }));
    run(40);
    const moved = home.village.people.filter(({ body }, i) => distance(body.position, before[i]!) > 1);
    expect(moved.length).toBeGreaterThan(3);
    player.energy.left = 5;
    expect(player.energy.hour).toBeGreaterThan(VILLAGERS.evening);
    run(35);
    for (const { id, body } of home.village.people)
      expect.soft(distance(body.position, VILLAGER_DAYS[id].evening.at), id).toBeLessThan(1.6);
  });

  it('keeps boats off the jetty and off the boat of the trader', () => {
    const { village } = start().home;
    expect(village.blocksBoat(JUNO_BERTH)).toBe(true);
    expect(village.blocksBoat({ x: JUNO_BERTH.x - 12, z: JUNO_BERTH.z })).toBe(false);
  });
});

describe('a save', () => {
  it('from before the village sends the trader home', () => {
    const data = structuredClone(defaultSave()) as unknown as { home: Record<string, unknown> };
    delete data.home.village;
    Object.assign(data.home.surprises as object, {
      trader: { deals: [], order: null, gift: null },
      next: 'trader',
    });
    const save = parseSave(migrations[39]!(migrations[38]!(data)));
    expect(save.home.village).toEqual({ known: false });
    expect(save.home.surprises.trader).toBeNull();
    expect(save.home.surprises.next).toBe('none');
  });
});

describe('what villagers say', () => {
  const near = (home: ReturnType<typeof start>['home'], i: number) => {
    const { x, z } = home.village.people[i]!.body.position;
    home.hero.place({ x: x + 1, z: z + 1 });
  };
  const visit = (change?: (state: GameState) => void) => {
    const { home, events, run } = start((state) => {
      known(state);
      change?.(state);
    });
    const heard: string[] = [];
    events.on('villagerSpeaks', () => heard.push(home.village.speaks!.line));
    return { home, heard, run };
  };

  it('sends whoever never traded to the stall, once per visit and one at a time', () => {
    const { home, heard, run } = visit();
    near(home, 0);
    run(1);
    expect(heard).toHaveLength(1);
    expect(heard[0]).toMatch(/Juno/);
    expect(heard[0]).toMatch(/stripe/);
    run(40);
    expect(home.village.speaks?.who).not.toBe(home.village.people[0]);
    expect(new Set(heard).size).toBe(heard.length);
  });

  it('is only a friendly word after the first trade', () => {
    const { home, heard, run } = visit((state) => (state.player.quests.counts.trade = 1));
    near(home, 0);
    run(0.5);
    expect(heard).toEqual([VILLAGERS_SAY.elder.hello]);
  });
});
