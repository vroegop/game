import { describe, expect, it } from 'vitest';
import {
  DEEP_MINE,
  entries,
  GOOD_IDS,
  isStone,
  layerInfo,
  LAYERS,
  MINE_UPGRADE_IDS,
  mineUpgrade,
  repairInfo,
  STONE_IDS,
  stonesIn,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance } from '../math';
import { Rng } from '../rng';
import { wearing } from '../rules/items';
import { atMine, CART, newMine, type MineState } from './deepMine';
import { Neighbor } from './folk';
import { newHelper } from './helpers';
import { CAMP } from './island';
import { LANDMARK_SPOTS } from './layout';

const HOUR = 3600;

/** The lost mine is repaired, and Fern and Poppy live with the player. */
function start(mine: Partial<MineState> = {}) {
  const state = newGame();
  state.player.items = wearing({ axe: 4, pick: 6, sword: 2 });
  state.player.quests = {
    counts: { tin: 1, iron: 1 },
    done: ['flint', 'tree', 'pick', 'stone', 'chest', 'room', 'bed', 'sleep', 'mendMine'],
    pinned: 'miners',
  };
  state.player.stock = { ...state.player.stock, hasChest: true };
  state.home.repairs = { mine: { step: repairInfo('mine').steps.length, left: {}, blows: 0 } };
  state.home.map.found = ['mine'];
  state.home.helpers = [newHelper('fern')];
  state.home.folk.living = [{ id: 'poppy', done: 0, favor: null, last: null }];
  state.home.mine = { ...newMine(), ...mine };
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(1), events);
  const { home, player } = game;
  home.playing = true;
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) game.step(1 / 60);
  };
  const visit = () => {
    home.hero.place(atMine(0, 6.4));
    run(0.5);
  };
  return { game, home, mine: home.mine, player, events, run, visit };
}

describe('The Deep Mine in numbers', () => {
  it('has a stone of its own in every layer, and every stone in one', () => {
    expect(LAYERS.map(({ stone }) => stone)).toEqual(STONE_IDS);
    for (const id of STONE_IDS) expect(GOOD_IDS).toContain(id);
  });
  it('gets deeper and tougher, and only the last layer has no end', () => {
    for (let i = 1; i < LAYERS.length; i++) {
      expect(layerInfo(i).to).toBeGreaterThan(layerInfo(i - 1).to);
      expect(layerInfo(i).tough).toBeGreaterThan(layerInfo(i - 1).tough);
      expect(layerInfo(i).opens!.pick).toBeGreaterThanOrEqual(layerInfo(i - 1).opens?.pick ?? 0);
    }
    expect(LAYERS.filter(({ to }) => to === Infinity)).toHaveLength(1);
  });
  it('asks for nothing that the first chest cannot hold', () => {
    const costs = [
      ...LAYERS.flatMap((_, i) => layerInfo(i).opens?.cost ?? []),
      ...MINE_UPGRADE_IDS.flatMap((id) => mineUpgrade(id).costs),
    ];
    for (const cost of costs)
      for (const [good, n] of entries(cost)) if (good !== 'nails') expect(n).toBeLessThanOrEqual(20);
    for (const id of MINE_UPGRADE_IDS)
      expect(mineUpgrade(id).costs).toHaveLength(mineUpgrade(id).values.length - 1);
  });
});

describe('The crew', () => {
  it('needs the mine to be repaired', () => {
    const { home, mine } = start();
    expect(mine.isOpen).toBe(true);
    expect(mine.people).toEqual(['fern', 'poppy']);
    const closed = new Game(newGame(), new Rng(1), new Emitter<GameEvents>()).home.mine;
    closed.send('fern');
    expect([closed.isOpen, closed.crew]).toEqual([false, []]);
    expect(home.away(HOUR).mine).toBeNull();
  });
  it('asks nobody who lives on another isle', () => {
    const { home, mine } = start();
    home.folk.living.push(new Neighbor(home, { id: 'nils', done: 0, favor: null, last: null }));
    expect(mine.people).toEqual(['fern', 'poppy']);
  });
  it('has one place at first, and who comes later takes over', () => {
    const { mine, player } = start();
    mine.send('fern');
    expect(mine.crew).toEqual(['fern']);
    mine.send('poppy');
    expect(mine.crew).toEqual(['poppy']);
    mine.send('poppy');
    expect(mine.crew).toEqual([]);
    expect(player.quests.did('miners')).toBe(true);
  });
  it('brings up amber within about a minute, so the player sees it', () => {
    const { mine, events, run } = start();
    let first: string | null = null;
    events.on('mineDug', ({ good, isFirst }) => isFirst && (first = good));
    mine.send('fern');
    run(DEEP_MINE.piece * DEEP_MINE.first + 1);
    expect(first).toBe('amber');
    expect(mine.stones).toBe(1);
  });
  it('digs until the cart is full, which takes about four hours, and then waits', () => {
    const { home, mine } = start({ crew: ['fern'] });
    const part = home.away(3 * HOUR).mine!;
    expect(part.isFull).toBe(false);
    expect(mine.untilFull).toBeGreaterThan(HOUR / 2);
    expect(mine.untilFull).toBeLessThan(2 * HOUR);
    const rest = home.away(30 * HOUR).mine!;
    expect(rest.isFull).toBe(true);
    expect(mine.load).toBe(60);
    expect(home.away(HOUR).mine!.pieces).toBe(0);
  });
  it('finds the same in one night as in many short moments', () => {
    const night = start({ crew: ['fern'], open: 3, at: 2, depth: 40 });
    const moments = start({ crew: ['fern'], open: 3, at: 2, depth: 40 });
    night.home.away(2 * HOUR);
    for (let i = 0; i < 120; i++) moments.home.mine.pass(60, new Map());
    expect(moments.mine.cart).toEqual(night.mine.cart);
    expect(moments.mine.depth).toBeCloseTo(night.mine.depth);
  });
  it('fetches nothing while it digs, and a building site goes first', () => {
    const { home, mine } = start({ crew: ['fern'] });
    const [fern] = home.helpers;
    expect(fern!.isFree).toBe(false);
    expect(fern!.activity).toEqual({ what: 'mine', waits: false });
    home.repairs.stepOf('mill');
    home.crew.begin('mill');
    expect(fern!.activity).toEqual({ what: 'build', at: 'mill' });
    const before = mine.dug;
    home.away(60);
    expect(mine.dug).toBe(before);
  });
  it('digs up only what the player knows', () => {
    const { mine, player } = start({ open: 6, at: 5 });
    expect(mine.goodsIn(5).map(({ good }) => good)).toEqual(['iron']);
    player.reach('crystal');
    expect(mine.goodsIn(5).map(({ good }) => good)).toEqual(['iron', 'crystal']);
  });
  it('works faster with lunch, better picks and amethyst', () => {
    const { mine, player } = start({ crew: ['fern'] });
    const plain = mine.perHour;
    player.stock.chest.minerstew = 9;
    for (let i = 0; i < 9; i++) mine.packLunch();
    expect(player.stock.chest.minerstew).toBe(9 - DEEP_MINE.lunch.most);
    expect(mine.perHour).toBeCloseTo(plain * DEEP_MINE.lunch.pace);
    player.stock.chest.wood = 20;
    player.stock.chest.bar = 20;
    expect(mine.improve('picks')).toBe(true);
    player.items.receive({ id: 'plainring', stone: { id: 'amethyst', size: 4 } });
    expect(mine.perHour).toBeCloseTo(plain * 1.5 * 1.25 * 1.4);
    const { lunch } = mine;
    mine.pass(600, new Map(), true);
    expect(mine.lunch).toBeCloseTo(lunch - 600);
  });
  it('walks into the hill, and comes up with a load', () => {
    const { home, run, events } = start({
      crew: ['fern', 'poppy'],
      levels: { ...newMine().levels, lift: 1 },
    });
    let tipped = 0;
    events.on('mineTipped', () => (tipped += 1));
    home.hero.place(atMine(0, 9));
    run(60);
    expect(tipped).toBeGreaterThan(1);
    const bodies = [home.helpers[0]!.body, home.folk.neighbor('poppy')!.body];
    for (const body of bodies) expect(distance(body.position, LANDMARK_SPOTS.mine)).toBeLessThan(9);
    home.mine.send('fern');
    home.mine.send('poppy');
    run(1);
    for (const body of bodies) expect(body.hidden).toBe(false);
    // Whoever can fetch something waits for a player who stands there, and walks home after that.
    home.hero.place(CAMP);
    run(20);
    expect(distance(bodies[0]!.position, CART)).toBeGreaterThan(9);
  });
  it('sleeps in bed or by the fire, and never in the hill', () => {
    const { home, run } = start({ crew: ['fern'] });
    run(25);
    const [fern] = home.helpers;
    fern!.sleep();
    expect(fern!.body.hidden).toBe(false);
    fern!.wake();
    run(25);
    expect(fern!.activity.what).toBe('mine');
  });
});

describe('The cart', () => {
  it('goes to the chest as far as there is room, and stones to the backpack', () => {
    const { mine, player } = start({ cart: { stone: 30, ore: 5, amber: 3 } });
    expect(mine.empty()).toEqual({ stone: 20, ore: 5, amber: 3 });
    expect(mine.cart).toEqual({ stone: 10 });
    expect(player.stock.pack.amber).toBe(3);
    mine.tipOut();
    expect(mine.load).toBe(0);
  });
  it('holds stones without limit', () => {
    const { mine } = start({ cart: { stone: 59, amber: 200 } });
    expect([mine.load, mine.stones, mine.isFull]).toEqual([59, 200, false]);
  });
});

describe('The wall', () => {
  it('stops the crew, and opens with props and the pickaxe of the player', () => {
    const { home, mine, player, run, visit, events } = start({ crew: ['fern'], depth: 14.9 });
    let wall: number | null = null;
    events.on('mineWall', ({ layer }) => (wall = layer));
    expect(mine.next).toBeNull();
    mine.pass(HOUR, new Map());
    expect([mine.depth, mine.atWall, wall]).toEqual([15, true, 1]);
    expect(mine.propUp()).toBe(false);
    Object.assign(player.stock.chest, { oak: 12, nails: 12 });
    expect(mine.propUp()).toBe(true);
    visit();
    expect(home.offer).toMatchObject({ id: 'repair', label: 'Break the wall' });
    const { gems } = player.stock;
    const xp = player.xp.mining;
    home.accept();
    run(12);
    expect([mine.open, mine.at, mine.wall]).toEqual([2, 1, null]);
    expect(player.stock.count('moonstone')).toBe(1);
    expect(player.stock.gems).toBeGreaterThan(gems);
    expect(player.xp.mining).toBeGreaterThan(xp);
    expect(home.offer).toMatchObject({ id: 'mine' });
  });
  it('takes the right pickaxe', () => {
    const { mine, player } = start({ depth: 15 });
    player.items.worn.pick = { id: 'pick2' };
    Object.assign(player.stock.chest, { oak: 12, nails: 12 });
    expect(mine.next).toMatchObject({ hasPick: false });
    expect(mine.propUp()).toBe(false);
  });
  it('lets the crew go back to an older layer, without going deeper', () => {
    const { mine } = start({ crew: ['fern'], open: 2, at: 1, depth: 20 });
    mine.digAt(0);
    mine.digAt(5);
    expect(mine.at).toBe(0);
    mine.pass(HOUR, new Map());
    expect(mine.depth).toBe(20);
  });
  it('never ends in the last layer, and has old chests', () => {
    const last = LAYERS.length - 1;
    const { mine } = start({
      crew: ['fern'],
      open: LAYERS.length,
      at: last,
      depth: 365,
      levels: { ...newMine().levels, cart: 4 },
    });
    const report = mine.pass(10 * HOUR, new Map(), true);
    expect(mine.depth).toBeGreaterThan(370);
    expect(mine.cart.diamond).toBeGreaterThanOrEqual(DEEP_MINE.chest.stones);
    expect(report.stones).toBe(mine.stones);
    expect([mine.next, mine.atWall]).toEqual([null, false]);
  });
});

describe('Stones in jewelry', () => {
  it('grow with more of the same, and come back when another takes the place', () => {
    const { mine, player } = start();
    player.items.receive({ id: 'plainring' });
    Object.assign(player.stock.pack, { jade: stonesIn(3), amber: 1 });
    expect(mine.setStone('ring', 'jade')).toBe(true);
    expect(mine.sizeFor('ring', 'jade')).toEqual({ size: 2, cost: 4 });
    mine.setStone('ring', 'jade');
    mine.setStone('ring', 'jade');
    expect(mine.setStone('ring', 'jade')).toBe(false);
    expect(player.items.worn.ring).toEqual({ id: 'plainring', stone: { id: 'jade', size: 3 } });
    expect(player.perk('trees')).toBeCloseTo(1.13);
    mine.setStone('ring', 'amber');
    expect(player.stock.count('jade')).toBe(stonesIn(3));
    expect(player.perk('trees')).toBe(1);
    mine.takeStone('ring');
    expect(player.stock.count('amber')).toBe(1);
    expect(player.items.worn.ring).toEqual({ id: 'plainring' });
  });
  it('work in the gear bag too, and only for jewelry', () => {
    const { mine, player } = start();
    player.items.keep({ id: 'helmet4' });
    player.items.keep({ id: 'minerring' });
    player.stock.pack.sapphire = 2;
    expect(player.items.jewels).toEqual([1]);
    expect(mine.setStone(0, 'sapphire')).toBe(false);
    expect(mine.setStone(1, 'sapphire')).toBe(true);
    player.items.wear(1);
    expect(player.perk('rocks')).toBeCloseTo(1.14);
  });
  it('make days longer, the backpack larger and work more worth, but fights stay the same', () => {
    const { home, player } = start();
    const { fullDay } = home.night;
    const { carry } = player.stock;
    player.items.receive({ id: 'plainring', stone: { id: 'amber', size: 2 } });
    expect(home.night.fullDay).toBe(fullDay + 15);
    player.items.receive({ id: 'plainnecklace', stone: { id: 'moonstone', size: 4 } });
    expect(player.stock.carry).toBe(carry + 16);
    player.items.set('necklace', { id: 'diamond', size: 3 });
    const { xp } = player;
    const before = { ...xp };
    player.gain('mining', 100);
    player.gain('swords', 100);
    expect(xp.mining - before.mining).toBeCloseTo(110);
    expect(xp.swords - before.swords).toBe(100);
  });
  it('come back when the jewelry is sold', () => {
    const { home, player } = start();
    player.items.keep({ id: 'minerring', stone: { id: 'jade', size: 2 } });
    const { market } = home.surprises.trader;
    market.sellItem(0);
    expect(player.stock.count('jade')).toBe(5);
    expect(market.sold).toMatchObject([{ copy: { id: 'minerring' } }]);
  });
  it('are goods that weigh nothing', () => {
    for (const id of STONE_IDS) expect(isStone(id)).toBe(true);
    const { player } = start();
    player.stock.keep('jade', 500);
    expect(player.stock.packFull).toBe(false);
  });
});
