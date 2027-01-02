import { describe, expect, it } from 'vitest';
import {
  DUNGEON_IDS,
  dungeonAt,
  DUNGEONS,
  ENTRANCE,
  RUBBLE,
  SCOUT,
  type DungeonId,
  type LandmarkId,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance } from '../math';
import { Rng } from '../rng';
import { wearing } from '../rules/items';
import { defaultSave, parseSave } from '../save/schema';
import { doorstepOf, rubbleAt } from './dungeons';
import { newHelper } from './helpers';
import { CAMP } from './island';
import { LANDMARK_SPOTS } from './layout';
import { inlandAt, outerAt } from './sea';
import { HOME_RIVER } from './island';

function start(change: (state: GameState) => void = () => undefined, saved?: GameState) {
  const state = newGame();
  state.player.items = wearing({ axe: 1, pick: 1 });
  state.player.quests = { counts: {}, done: ['sleep', 'forge'], pinned: 'rubble', free: true };
  state.home.map.found = ['lighthouse'];
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(saved ?? state, new Rng(1), events);
  const { home } = game;
  home.playing = true;
  const run = (seconds: number, until?: () => boolean) => {
    for (let i = 0; i < seconds * 60; i++) {
      if (until?.()) return true;
      game.step(1 / 60);
    }
    return false;
  };
  const visit = (id: DungeonId) => {
    home.hero.place(doorstepOf(id));
    run(0.5);
  };
  return { game, home, events, run, visit, player: game.player };
}
const beaten = (...ids: DungeonId[]) => Object.fromEntries(ids.map((id) => [id, 1]));

describe('the ways down', () => {
  it('lie on open ground that can be reached, far from everything else', () => {
    const { home } = start();
    for (const id of DUNGEON_IDS) {
      const at = dungeonAt(id);
      const { isle } = DUNGEONS[id] as { isle?: string };
      expect(outerAt(at), id).toBe(isle ?? null);
      expect(inlandAt(at.x, at.z), id).toBeGreaterThan(8);
      expect(HOME_RIVER.edge(at.x, at.z), id).toBeGreaterThan(5);
      const close = home.plants.list.filter((p) => distance(p, at) - p.r < ENTRANCE.clear - 1.5);
      expect(close, id).toEqual([]);
      for (const spot of Object.values(LANDMARK_SPOTS)) expect(distance(spot, at), id).toBeGreaterThan(20);
      const before = home.freeSpot(doorstepOf(id));
      expect(distance(before, doorstepOf(id)), id).toBeLessThan(0.8);
    }
    expect(distance(dungeonAt('cellar'), CAMP)).toBeLessThan(45);
  });
  it('get harder in the order of the list', () => {
    DUNGEON_IDS.forEach((id, i) => {
      expect(DUNGEONS[id].difficulty).toBe(i + 1);
      const before = DUNGEON_IDS[i - 1];
      if (before) expect(DUNGEONS[id].danger).toBeGreaterThan(DUNGEONS[before].danger);
    });
    expect(RUBBLE.times).toHaveLength(DUNGEON_IDS.length);
    for (let i = 1; i < RUBBLE.times.length; i++)
      expect(RUBBLE.times[i]).toBeGreaterThan(RUBBLE.times[i - 1]!);
  });
  it('can be cleared one level above the best, or two in much more time', () => {
    const open = (...won: DungeonId[]) => {
      const { dungeons } = start((s) => void (s.player.hunts.won = beaten(...won))).home;
      return DUNGEON_IDS.filter((id) => dungeons.canClear(id)).at(-1);
    };
    expect([open(), open('cellar'), open('cellar', 'roots'), open('cellar', 'chapel')]).toEqual([
      'cellar',
      'chapel',
      'amber',
      'iron',
    ]);
    const { dungeons } = start((s) => void (s.player.hunts.won = beaten('cellar'))).home;
    expect(dungeons.timeOf('roots')).toBe(RUBBLE.times[1]);
    expect(dungeons.timeOf('chapel')).toBe(RUBBLE.times[2] * RUBBLE.skipping);
    expect([dungeons.before('amber'), dungeons.before('roots')]).toEqual(['roots', 'cellar']);
  });
  it('take a minute for the first, and never more than a day', () => {
    const { dungeons } = start((s) => void (s.player.hunts.won = beaten('petal'))).home;
    expect(dungeons.timeOf('cellar')).toBe(60);
    expect(dungeons.timeOf('ice')).toBeLessThan(24 * 3600);
    expect(dungeons.skips('storm')).toBe(true);
    expect(dungeons.timeOf('storm')).toBe(24 * 3600);
  });
  it('only ask for a tap, and Rattle digs when there is no helper', () => {
    const { home, visit, run, player, events, game } = start(
      (s) => void (s.player.items = wearing({ axe: 1 })),
    );
    const opened: DungeonId[] = [];
    let blows = 0;
    events.on('entranceOpened', ({ id }) => void opened.push(id));
    events.on('rubbleBlow', () => (blows += 1));
    visit('roots');
    expect(home.offer).toMatchObject({ id: 'rubble', ready: false });
    visit('cellar');
    expect(home.offer).toMatchObject({ id: 'rubble', label: 'Clear the rubble', ready: true });
    home.accept();
    run(5);
    expect(home.hero.busy).toBe(false);
    expect([home.crew.rattleAt, home.dungeons.digger.body.hidden]).toEqual(['cellar', false]);
    expect(blows).toBeGreaterThan(1);
    // The button shows its page now, where gems can help.
    expect(home.offer).toMatchObject({ id: 'rubble', label: 'Hurry it up' });
    home.accept();
    home.hero.place(home.freeSpot(CAMP));
    const seen = blows;
    run(20);
    expect([blows, home.dungeons.digger.body.hidden]).toEqual([seen, true]);
    expect(run(40, () => home.dungeons.open.has('cellar'))).toBe(true);
    expect(player.quests.times('cleared')).toBe(1);
    visit('cellar');
    expect(home.offer?.id).toBe('enter');
    home.accept();
    expect(opened).toEqual(['cellar', 'cellar']);
    game.startTrip('cellar');
    game.trip!.leave();
    game.endTrip();
    expect(distance(home.hero.position, doorstepOf('cellar'))).toBeLessThan(0.5);
  });
  it('are cleared by a helper who has time, who goes on while the game is closed', () => {
    const { home, visit, run, game } = start((s) => {
      s.home.helpers = [newHelper('fern')];
      s.player.hunts.won = beaten('cellar');
    });
    visit('roots');
    home.accept();
    run(2);
    const [fern] = home.helpers;
    expect(fern!.activity).toEqual({ what: 'build', at: 'roots' });
    expect([fern!.tool, home.crew.rattleAt]).toEqual(['pickaxe', null]);
    home.hero.place(home.freeSpot(CAMP));
    const left = home.dungeons.rubbleOf('roots');
    run(5);
    expect(home.dungeons.rubbleOf('roots')).toBeLessThan(left);
    const saved = parseSave(JSON.parse(JSON.stringify({ ...defaultSave(), ...game.save() })));
    const later = start(undefined, saved);
    expect(later.home.dungeons.rubbleOf('roots')).toBeCloseTo(home.dungeons.rubbleOf('roots'));
    expect(later.game.away(RUBBLE.times[1]).built).toEqual(['roots']);
    expect(later.home.dungeons.open.has('roots')).toBe(true);
  });
  it('keep nobody from an errand or from a ruin, because Rattle goes on', () => {
    const { home, visit, run, player } = start((s) => {
      s.home.helpers = [newHelper('fern')];
      s.player.hunts.won = beaten('cellar', 'roots');
      s.player.quests.counts = { tree: 50, stone: 50 };
    });
    visit('chapel');
    home.accept();
    run(2);
    const [fern] = home.helpers;
    const who = () => home.crew.list.map(({ id, by }) => [id, by]);
    expect(who()).toEqual([['chapel', 'fern']]);
    expect(fern!.isFree).toBe(true);
    expect(fern!.send(fern!.choices[0]!.way)).toBe(true);
    run(6);
    expect([fern!.isOut, home.crew.rattleAt]).toEqual([true, 'chapel']);
    fern!.dawn();
    fern!.give();
    run(1);
    expect(who()).toEqual([['chapel', 'fern']]);
    home.crew.begin('lighthouse' satisfies LandmarkId);
    expect(who()).toEqual([
      ['chapel', null],
      ['lighthouse', 'fern'],
    ]);
    const left = home.dungeons.rubbleOf('chapel');
    run(2);
    expect(home.dungeons.rubbleOf('chapel')).toBeLessThan(left);
    expect(player.quests.times('errand')).toBe(1);
  });
  it('open sooner for gems, all at once or an hour at a time', () => {
    const { home, visit, player } = start(
      (s) => void (s.player.hunts.won = beaten('cellar', 'roots', 'chapel', 'amber')),
    );
    const { crew, dungeons } = home;
    visit('iron');
    expect(dungeons.begin('sand')).toBe(false);
    expect(dungeons.begin('iron')).toBe(true);
    const all = crew.gemsFor('iron');
    const hour = crew.gemsFor('iron', RUBBLE.part);
    expect([all, hour]).toEqual([46, 6]);
    player.stock.gems = 5;
    expect(crew.rush('iron', RUBBLE.part)).toBe(false);
    player.stock.gems = 50;
    expect(crew.rush('iron', RUBBLE.part)).toBe(true);
    expect(crew.timeLeft(crew.of('iron')!)).toBe(3600);
    // Two steps cost as much as one.
    expect(crew.gemsFor('iron')).toBe(all - hour);
    expect(crew.rush('iron')).toBe(true);
    expect([player.stock.gems, dungeons.open.has('iron'), crew.list.length]).toEqual([4, true, 0]);
  });
  it('keep their ground free of new buildings', () => {
    const { home } = start();
    expect(home.dungeons.covers(rubbleAt('cellar'))).toBe(true);
    expect(home.dungeons.covers(CAMP)).toBe(false);
  });
  it('mark the next ones on the map after a win', () => {
    const { home, game } = start((s) => void (s.player.hunts.won = beaten('cellar')));
    game.startTrip('cellar');
    game.trip!.leave();
    game.endTrip();
    expect(home.dungeons.known).toEqual(['cellar', 'roots', 'chapel']);
  });
});

describe('the little skeleton', () => {
  it('shows up near the camp, runs ahead, waits, and ends at a way down', () => {
    const { home, run, events } = start();
    const { scout } = home.dungeons;
    const seen: string[] = [];
    for (const type of ['scoutCame', 'scoutHome', 'dungeonFound'] as const)
      events.on(type, () => void seen.push(type));
    expect(run(SCOUT.first + 8, () => scout.isHere)).toBe(true);
    const { hero } = home;
    expect(distance(scout.body.position, hero.position)).toBeGreaterThan(5);
    run(3);
    expect(scout.doing).toBe('calls');
    // It goes nowhere alone.
    hero.place(home.freeSpot({ x: scout.body.position.x + 3, z: scout.body.position.z + 2 }));
    run(4);
    expect(scout.doing).toBe('waits');
    const arrived = run(120, () => {
      hero.place(home.freeSpot({ x: scout.body.position.x + 2, z: scout.body.position.z + 2 }));
      return seen.includes('scoutHome');
    });
    expect(arrived).toBe(true);
    expect(seen).toEqual(['scoutCame', 'dungeonFound', 'scoutHome']);
    run(3);
    expect(scout.isHere).toBe(false);
    // Nothing is left to show until the cellar is beaten.
    run(SCOUT.every + 20);
    expect(scout.isHere).toBe(false);
  });
  it.each(['roots', 'chapel', 'amber', 'iron'] as const)('finds a way to %s, over the river too', (id) => {
    const before = DUNGEON_IDS.slice(0, DUNGEON_IDS.indexOf(id));
    const { home, run } = start((s) => {
      s.player.hunts.won = beaten(...before);
      s.home.dungeons.found = [...before, ...DUNGEON_IDS.slice(DUNGEON_IDS.indexOf(id) + 1)];
    });
    const { scout } = home.dungeons;
    expect(run(SCOUT.first + 8, () => scout.isHere)).toBe(true);
    expect(scout.target).toBe(id);
    run(120, () => {
      home.hero.place({ x: scout.body.position.x + 1, z: scout.body.position.z });
      return scout.doing === 'sinks';
    });
    expect(distance(scout.body.position, doorstepOf(id))).toBeLessThan(3);
  });
  it('goes back into the ground when nobody follows, and leaves a mark on the map', () => {
    const { home, run } = start();
    const { scout } = home.dungeons;
    run(SCOUT.first + 8, () => scout.isHere);
    run(3);
    home.hero.place(home.freeSpot({ x: 40, z: 22 }));
    run(SCOUT.gives + 3);
    expect(scout.isHere).toBe(false);
    expect(home.dungeons.known).toEqual(['cellar']);
  });
});
