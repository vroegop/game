import { describe, expect, it } from 'vitest';
import { BUILD_TIMES, GATE, HELPERS, type LandmarkId, type SiteId } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance } from '../math';
import { Rng } from '../rng';
import { Helper, newHelper } from './helpers';
import { CAMP } from './island';
import { footprint, LANDMARK_SPOTS } from './layout';
import { wearing } from '../rules/items';

/** After the first day, with one helper and everything in the chest. */
function start(change: (state: GameState) => void = () => undefined, saved?: GameState) {
  const state = newGame();
  state.player.items = wearing({ axe: 1, pick: 1 });
  state.player.quests = {
    counts: {},
    done: ['flint', 'tree', 'pick', 'stone', 'chest', 'room', 'bed', 'sleep'],
    pinned: 'mendLighthouse',
  };
  const chest = { wood: 80, stone: 80, bar: 40, fish: 40 };
  state.player.stock = { ...state.player.stock, hasChest: true, chest };
  state.home.helpers = [newHelper('fern')];
  state.home.map.found = ['lighthouse', 'mill', 'oak', 'mine', 'wreck'];
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(saved ?? state, new Rng(1), events);
  const { home } = game;
  home.playing = true;
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) game.step(1 / 60);
  };
  const visit = (id: LandmarkId) => {
    const { x, z, turn, fire } = LANDMARK_SPOTS[id];
    const [edge] = footprint({ id, x, z, turn, size: 1 }).sort(
      (a, b) => distance(a, fire) - distance(b, fire),
    );
    const off = (edge!.r + 0.8) / distance(fire, edge!);
    home.hero.place({ x: edge!.x + (fire.x - edge!.x) * off, z: edge!.z + (fire.z - edge!.z) * off });
  };
  /** Brings everything for the step that is next. */
  const bring = (id: LandmarkId) => {
    visit(id);
    for (let i = 0; i < 60 && !home.crew.of(id); i++) run(0.5);
  };
  /** Out of reach, so nothing more is brought. */
  const leave = () => home.hero.place(home.freeSpot(CAMP));
  const seen: SiteId[] = [];
  events.on('siteBuilt', ({ id }) => seen.push(id));
  return { game, home, player: game.player, events, run, visit, bring, leave, seen };
}
/** The first step is cleared already. */
const cleared =
  (...ids: LandmarkId[]) =>
  ({ home }: GameState) => {
    const left = { lighthouse: { stone: 4 }, mill: { wood: 4 }, oak: { fish: 4 }, mine: {}, wreck: {} };
    for (const id of ids) home.repairs[id] = { step: 1, left: left[id], blows: 0 };
  };

describe('Crew', () => {
  it('lets a helper build with the material, and only then the step is done', () => {
    const { home, run, bring, seen } = start(cleared('lighthouse'));
    bring('lighthouse');
    const build = home.crew.of('lighthouse')!;
    expect(build).toMatchObject({ by: 'fern', time: BUILD_TIMES[0] });
    expect(home.repairs.stepOf('lighthouse')).toBe(1);
    expect(home.offer?.id).not.toBe('repair');
    run(build.left - 1);
    expect(home.repairs.stepOf('lighthouse')).toBe(1);
    run(1.2);
    expect(home.repairs.stepOf('lighthouse')).toBe(2);
    expect(seen).toEqual(['lighthouse']);
  });

  it('takes longer every time, wherever it is, and also for the gate', () => {
    for (let i = 1; i < BUILD_TIMES.length; i++) expect(BUILD_TIMES[i]).toBeGreaterThan(BUILD_TIMES[i - 1]!);
    const { home, run } = start(({ home }) => {
      home.repairs = {
        mill: { step: 4, left: {}, blows: 0 },
        lighthouse: { step: 2, left: { bar: 4 }, blows: 0 },
      };
    });
    expect(home.crew.done).toBe(3);
    home.hero.place({ x: GATE.x - 2, z: GATE.z + 2 });
    run(5);
    expect(home.crew.of('gate')).toMatchObject({ time: BUILD_TIMES[3] });
    // What waits counts too.
    expect(home.crew.nextTime).toBe(BUILD_TIMES[4]);
  });

  it('brings the helper into view with a hammer, and sends them home to gather afterwards', () => {
    const { home, run, bring, leave, events } = start(cleared('mill'));
    const [fern] = home.helpers;
    let blows = 0;
    events.on('helperBlow', () => (blows += 1));
    const before = { ...fern!.body.position };
    bring('mill');
    expect(fern!.activity).toEqual({ what: 'build', at: 'mill' });
    const { wood } = fern!.ready;
    run(25);
    expect(fern!.isBuilding).toBe(true);
    expect(distance(fern!.body.position, home.crew.edgeOf('mill', fern!.body.position))).toBeLessThan(3);
    expect(blows).toBeGreaterThan(5);
    expect(fern!.ready.wood).toBe(wood);
    leave();
    run(60);
    expect(fern!.hasHammer).toBe(false);
    expect(fern!.activity.what).not.toBe('build');
    expect(distance(fern!.body.position, before)).toBeLessThan(35);
  });

  it('goes on in the next place, and two helpers build at the same time', () => {
    const one = start(cleared('lighthouse', 'mill'));
    one.bring('lighthouse');
    one.bring('mill');
    expect(one.home.crew.list.map(({ by }) => by)).toEqual(['fern', null]);
    one.run(BUILD_TIMES[0]!);
    expect(one.home.crew.list).toMatchObject([{ id: 'mill', by: 'fern', time: BUILD_TIMES[1] }]);

    const two = start((s) => {
      cleared('lighthouse', 'mill')(s);
      s.home.helpers.push(newHelper('bram'));
    });
    two.bring('lighthouse');
    two.bring('mill');
    expect(two.home.crew.list.map(({ by }) => by)).toEqual(['fern', 'bram']);
  });

  it('leads a player without a helper to Fern, and Fern starts when they move in', () => {
    const { home, player, bring, run, events } = start((s) => {
      cleared('lighthouse')(s);
      s.home.helpers = [];
    });
    let waits = 0;
    events.on('buildWaits', () => (waits += 1));
    bring('lighthouse');
    expect(waits).toBe(1);
    run(200);
    expect(home.repairs.stepOf('lighthouse')).toBe(1);
    expect(home.guide.next('mendLighthouse')).toMatchObject({
      landmark: { type: 'person', id: 'fern' },
      step: { do: 'findHelper', name: HELPERS.fern.name },
    });
    // The quest that is followed now is not the one that has to wait.
    expect(player.quests.pinned).toBe('meet');
    home.strangers.promise(home.strangers.list[0]!);
    expect(home.guide.next('mendLighthouse').landmark?.type).not.toBe('person');
    home.helpers.push(new Helper(home, newHelper('fern')));
    run(1);
    expect(home.crew.of('lighthouse')).toMatchObject({ by: 'fern' });
  });

  it('shows another quest meanwhile, and comes back to this one', () => {
    const { home, player, bring, leave, run } = start(cleared('lighthouse'));
    bring('lighthouse');
    expect(player.quests.pinned).toBe('smelt');
    expect(home.guide.next('mendLighthouse').step).toEqual({ do: 'building', at: 'lighthouse', by: 'Fern' });
    leave();
    run(BUILD_TIMES[0]! + 1);
    expect(player.quests.pinned).toBe('mendLighthouse');
  });
  it('does not call back a player who chose another quest', () => {
    const { player, bring, run } = start(cleared('lighthouse'));
    bring('lighthouse');
    player.pin('gate');
    run(BUILD_TIMES[0]! + 1);
    expect(player.quests.pinned).toBe('gate');
  });

  it('goes on after a night, and in the player’s sleep', () => {
    const { home, bring, run } = start(cleared('mill'));
    const [fern] = home.helpers;
    bring('mill');
    run(20);
    fern!.sleep();
    expect(fern!.activity.what).toBe('sleep');
    run(5);
    fern!.wake();
    run(15);
    expect(fern!.isBuilding).toBe(true);
    expect(home.crew.of('mill')!.left).toBeLessThan(BUILD_TIMES[0]! - 39);
  });

  it('is saved, and goes on while the game is closed', () => {
    const { game, home, bring } = start(cleared('lighthouse', 'mill'));
    bring('lighthouse');
    bring('mill');
    const later = start(undefined, game.save());
    expect(later.home.crew.list).toEqual(home.crew.list);
    const { built, brought } = later.game.away(BUILD_TIMES[0]! + 30);
    expect(built).toEqual(['lighthouse']);
    expect(brought).toEqual({});
    expect(later.game.away(BUILD_TIMES[1]!).built).toEqual(['mill']);
    expect(later.home.crew.list).toEqual([]);
  });
  it('keeps the gate shut in a save until it is built', () => {
    const { game, home, run } = start();
    home.hero.place({ x: GATE.x - 2, z: GATE.z + 2 });
    run(5);
    const later = start(undefined, game.save());
    expect(later.home.gate.open).toBe(false);
    later.game.away(BUILD_TIMES[0]!);
    expect(later.home.gate.open).toBe(true);
    expect(later.player.quests.did('gate')).toBe(true);
  });
});
