import { describe, expect, it } from 'vitest';
import {
  FAVORS,
  FIRE_IDS,
  FIRE_QUESTS,
  FOLK_IDS,
  folkInfo,
  folkOf,
  GREAT_FIRE,
  GREAT_FIRES,
  ISLE_IDS,
  isleInfo,
  PIECE_IDS,
  PIECES,
  pieceInfo,
  QUEST_IDS,
  questInfo,
  roleOf,
  wallOf,
  type FolkId,
  type IsleId,
  type PieceId,
  type QuestId,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { wearing } from '../rules/items';
import { ISLE_LANDS } from './island';
import { PLAYER } from './pieces';
import { landAt } from './sea';
import { placeOf } from './guide';
import { todoOf as todo } from './todo';

const lit = (isle: 'home' | IsleId, step = GREAT_FIRES[isle].steps.length) => {
  const { spots, steps } = GREAT_FIRES[isle];
  const now = steps[step];
  return { ...spots[0]!, step, left: now && 'bring' in now ? { ...now.bring } : {}, blows: 0 };
};

/** A late game with a sailboat, where the fire at home burns. */
function start(state?: GameState, change: (state: GameState) => void = () => undefined) {
  const fresh = newGame();
  fresh.player.items = wearing({ axe: 5, pick: 5, hoe: 2 });
  fresh.player.quests = {
    counts: { forge: 1, fire: 6 },
    done: ['flint', 'light'],
    pinned: 'golden:find',
    free: true,
  };
  fresh.player.stock.hasChest = true;
  fresh.home.greatFires = { home: lit('home') };
  fresh.home.boat = { id: 'sailboat', x: 0, z: 60, heading: 0, level: 0, damaged: false };
  if (!state) change(fresh);
  const events = new Emitter<GameEvents>();
  const game = new Game(state ?? fresh, new Rng(3), events);
  const { home, player } = game;
  home.playing = true;
  home.setAutoWork(false);
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) game.step(1 / 60);
  };
  const go = (at: Vec2) => {
    home.hero.place(at);
    run(0.3);
  };
  const build = (id: PieceId, x: number, z: number, turn = 0, owner?: number) =>
    home.pieces.add({ id, ...snap(PIECES[id].kind, x, z, turn), ...(owner === undefined ? {} : { owner }) });
  /** A house with a bed and what it takes, around a place. */
  const house = (at: Vec2, things: readonly PieceId[], wall: PieceId = 'wall', owner?: number) => {
    const { style } = pieceInfo(wall);
    const door = PIECE_IDS.find((id) => roleOf(id) === 'door' && pieceInfo(id).style === style)!;
    const [x, z] = [Math.round(at.x / 2) * 2, Math.round(at.z / 2) * 2];
    for (const [id, dx, dz, turn] of [
      [wall, -3, -4, 0],
      [wall, -1, -4, 0],
      [wall, -3, 0, 0],
      [door, -1, 0, 0],
      [wall, -4, -3, 1],
      [wall, -4, -1, 1],
      [wall, 0, -3, 1],
      [wall, 0, -1, 1],
    ] as const)
      build(id, x + dx, z + dz, turn);
    build('bed', x - 3, z - 3, 0, owner);
    things.forEach((id, i) => build(id, x + [-1, -3, -1][i]!, z + [-3, -1, -1][i]!));
    home.moveIn();
    run(0.5);
  };
  /** Where a house fits: open land beside the fire of an island. */
  const nearFire = (isle: IsleId, nth: number): Vec2 => {
    const fire = isleInfo(isle).fire;
    return { x: fire[0] + [10, -8, 2][nth]!, z: fire[1] + [2, 2, 14][nth]! };
  };
  const settle = (id: FolkId, at: Vec2) => {
    home.folk.promise(id);
    const { wishes } = folkInfo(id);
    const style = wishes.find((wish) => 'style' in wish);
    house(
      at,
      wishes.flatMap((wish) => ('has' in wish ? [wish.has] : [])),
      style && 'style' in style ? wallOf(style.style) : 'wall',
    );
  };
  const workUntil = (isle: IsleId, step: number) => {
    const fire = home.greatFires.of(isle);
    go({ x: fire.x + 2.9, z: fire.z });
    for (let i = 0; i < 120 && fire.step < step; i++) {
      const { now } = fire;
      if (now && 'bring' in now) Object.assign(player.stock.pack, now.bring);
      if (home.offer?.id === 'repair') home.accept();
      run(1);
    }
    player.stock.pack.stone = 0;
    for (const good in player.stock.pack) delete player.stock.pack[good as 'stone'];
    run(4);
  };
  return { game, home, player, events, run, go, house, settle, workUntil, nearFire };
}

describe('The Great Fires of the far islands', () => {
  it('each stand on open land of their own island, with room for the camps of their neighbours', () => {
    const { home } = start();
    for (const isle of ISLE_IDS) {
      const fire = home.greatFires.of(isle);
      for (const spot of GREAT_FIRES[isle].spots)
        expect(ISLE_LANDS[isle].inland(spot.x, spot.z)).toBeGreaterThan(12);
      expect(home.plants.near.around(fire, 5)).toHaveLength(0);
      for (const id of folkOf(isle)) {
        const { camp, after } = folkInfo(id);
        expect(landAt(camp)).toBe(isle);
        expect(home.plants.near.around(camp, 1.6)).toHaveLength(0);
        // Whoever a step waits for has come by then.
        for (const [step, { folk = 0 }] of GREAT_FIRES[isle].steps.entries())
          if (folk > folkOf(isle).indexOf(id)) expect(after).toBeLessThanOrEqual(step);
      }
    }
  });

  it('have a quest for every step, one after the other', () => {
    for (const isle of ISLE_IDS) {
      const steps = FIRE_QUESTS.map((quest) => questInfo(`${isle}:${quest}`)).filter(
        ({ deed }) => deed === `fire:${isle}`,
      );
      expect(steps.map(({ of }) => of)).toEqual(GREAT_FIRES[isle].steps.map((_, i) => i + 1));
      expect(questInfo(`${isle}:find`).after).toBe('light');
    }
  });

  it('have a text of their own for every quest, which the list of quests goes by', () => {
    const texts = QUEST_IDS.map((id) => questInfo(id).text);
    expect(texts.filter((text, i) => texts.indexOf(text) !== i)).toEqual([]);
  });

  it('count the one that burned before there were more', () => {
    const { game, home } = start(undefined, (s) => void delete s.player.quests.counts.allfires);
    home.play();
    expect(game.player.quests.times('allfires')).toBe(1);
  });

  it('wait for the one at home', () => {
    const early = start(undefined, (s) => {
      s.home.greatFires = {};
      s.player.quests.counts.fire = 0;
      s.player.quests.done = ['flint'];
    });
    const fire = early.home.greatFires.of('golden');
    early.go({ x: fire.x + 2.9, z: fire.z });
    expect(fire.isFound).toBe(true);
    expect(early.home.offer?.id).not.toBe('repair');

    const { home, events, go } = start();
    const found: string[] = [];
    events.on('fireFound', ({ fire }) => found.push(fire));
    const bowl = home.greatFires.of('golden');
    go({ x: bowl.x + 2.9, z: bowl.z });
    expect(found).toEqual(['golden']);
    expect(home.offer).toMatchObject({ id: 'repair', label: 'Dig it out of the sand' });
  });

  it.each(ISLE_IDS)(
    'can be lit from the ruin to the end: %s',
    (isle) => {
      const { game, home, player, events, run, house, settle, workUntil, nearFire } = start();
      const [one, two] = folkOf(isle) as [FolkId, FolkId];
      const came: FolkId[] = [];
      const burning: GameEvents['fireLit'][] = [];
      const waits: number[] = [];
      events.on('folkCame', ({ id }) => came.push(id));
      events.on('fireLit', (e) => burning.push(e));
      events.on('fireWaits', ({ folk }) => waits.push(folk));
      const fire = home.greatFires.of(isle);

      workUntil(isle, 1);
      house(nearFire(isle, 0), [], 'wall', PLAYER);
      expect(player.quests.did(`settle:${isle}`)).toBe(true);
      workUntil(isle, 2);
      expect([fire.step, came, fire.hasBoard]).toEqual([2, [one], true]);
      workUntil(isle, 3);
      expect([fire.step, waits]).toEqual([2, [1]]);

      // A home on another island is none for them.
      const near = 'near' in folkInfo(one).wishes[0]!;
      settle(one, near ? shoreOf(isle) : nearFire(isle, 1));
      expect(home.folk.livingOn(isle).map(({ id }) => id)).toEqual([one]);
      expect(home.folk.livingOn('home')).toHaveLength(0);
      workUntil(isle, 3);
      expect(came).toEqual([one, two]);
      settle(two, nearFire(isle, 2));
      workUntil(isle, 5);
      expect(fire.isReady).toBe(true);
      const seen = () => home.explorer.seen.reduce((sum, s) => sum + s, 0);
      const before = seen();
      home.accept();
      run(6);
      expect(burning).toEqual([{ fire: isle, lit: 2 }]);
      expect(seen()).toBeGreaterThan(before + 200);
      expect(player.quests.quest(`${isle}:light`).count).toBe(6);
      expect(player.quests.times('allfires')).toBe(2);
      expect(home.kitchen.fire).toBe(fire);

      const again = start(game.save());
      expect(again.home.greatFires.of(isle)).toMatchObject({ x: fire.x, z: fire.z, isLit: true });
      expect(again.home.folk.livingOn(isle).every(({ bed }) => bed && landAt(bed) === isle)).toBe(true);
    },
    60_000,
  );

  /** Open land close to the sea, for a house of somebody who wants to hear it. */
  function shoreOf(isle: IsleId): Vec2 {
    const { home } = start();
    const fire = home.greatFires.of(isle);
    for (let r = 20; r < 200; r += 4)
      for (let a = 0; a < 40; a++) {
        const at = {
          x: Math.round((fire.x + Math.cos(a / 6.4) * r) / 2) * 2,
          z: Math.round((fire.z + Math.sin(a / 6.4) * r) / 2) * 2,
        };
        const inland = ISLE_LANDS[isle].inland(at.x - 2, at.z - 2);
        if (inland > 5 && inland < 9 && landAt(at) === isle) return at;
      }
    throw new Error('No shore');
  }

  it('each give something for good', () => {
    const all = start(undefined, (s) => {
      for (const id of FIRE_IDS) s.home.greatFires[id] = lit(id);
    });
    const one = start();
    expect(all.home.boat.now.speed / one.home.boat.now.speed).toBeCloseTo(GREAT_FIRE.sails);
    expect(all.home.boat.now.hold).toBe(one.home.boat.now.hold);
    expect([all.home.greatFires.ripens, all.home.greatFires.refills]).toEqual([1.3, 2]);
    expect([one.home.greatFires.ripens, one.home.greatFires.refills]).toEqual([1, 1]);
    expect(all.home.night.fullDay - one.home.night.fullDay).toBe(GREAT_FIRE.longerDay);
    expect(one.home.lockOn('fourlamp')).not.toBe('');
    expect(all.home.lockOn('fourlamp')).toBe('');
  });

  it('bring gems with the last of the four, once', () => {
    const { home, player, go, run } = start(undefined, (s) => {
      for (const id of FIRE_IDS) s.home.greatFires[id] = lit(id);
      s.home.greatFires.frost = lit('frost', 5);
      s.home.folk.living = folkOf('frost').map((id) => ({ id, done: 0, favor: null, last: null }));
      s.player.quests.counts = { ...s.player.quests.counts, 'ruin:frost': 1, 'fire:frost': 5 };
    });
    const crown = home.greatFires.of('frost');
    go({ x: crown.x + 2.9, z: crown.z });
    const { gems } = player.stock;
    home.accept();
    run(5);
    expect(home.greatFires.allLit).toBe(true);
    expect(player.stock.gems).toBeGreaterThanOrEqual(gems + GREAT_FIRE.gems);
    expect(player.quests.times('allfires')).toBe(4);
  });
});

describe('Neighbours of a far island', () => {
  const settled = () =>
    start(undefined, (s) => {
      s.home.greatFires.golden = lit('golden', 3);
      s.player.quests.counts['ruin:golden'] = 1;
      s.home.folk.living = (['poppy', 'kiri', 'idris'] as const).map((id) => ({
        id,
        done: 0,
        favor: null,
        last: null,
      }));
    });

  it('have their requests on the board of their own island', () => {
    const { home } = settled();
    home.folk.dawn();
    expect(home.folk.askingOn('home').map(({ id }) => id)).toEqual(['poppy']);
    expect(home.folk.askingOn('golden').map(({ id }) => id)).toEqual(['kiri', 'idris']);
  });

  it('leave their gifts in the chest there, and nails with the player', () => {
    const { home, player } = settled();
    player.stock.setChest('golden', true);
    const gifts = home.folk.dawn();
    expect(player.stock.count('nails')).toBeGreaterThan(5);
    expect(player.stock.chestOf('golden').goldbar).toBe(1);
    // At home nobody tells of what lies across the sea.
    expect(gifts.map(({ id }) => id)).toEqual(['poppy', 'kiri']);
  });
});

describe('The way to them', () => {
  const beside = (isle: IsleId, dx = 12) => {
    const fire = GREAT_FIRES[isle].spots[0]!;
    return { x: fire.x + dx, z: fire.z };
  };

  it('leads over the sea, and then to the ruin', () => {
    const { home, go } = start();
    expect(home.guide.next('golden:find')).toMatchObject({
      landmark: { type: 'boat' },
      step: { do: 'sail', isle: 'golden' },
    });
    const fire = home.greatFires.of('golden');
    go({ x: fire.x + 30, z: fire.z });
    expect(home.guide.next('golden:find').landmark).toMatchObject({ type: 'greatfire', fire: 'golden' });
  });

  it('asks for what the island does not have before the crossing', () => {
    const { home, player } = start(undefined, (s) => {
      s.home.greatFires.golden = lit('golden', 3);
    });
    // Gold bars are made at home.
    expect(home.guide.next('golden:crown').step).toMatchObject({ do: 'get' });
    Object.assign(player.stock.chest, { goldbar: 20, steelbar: 20 });
    expect(home.guide.next('golden:crown')).toMatchObject({
      landmark: { type: 'boat' },
      step: { do: 'load', goods: { goldbar: 12, steelbar: 4 }, isle: 'golden' },
    });
    Object.assign(player.stock.hold, { goldbar: 12, steelbar: 4 });
    expect(home.guide.next('golden:crown').step).toEqual({ do: 'sail', isle: 'golden' });
  });

  it('leads back to what lies in a chest at home', () => {
    const { home, player, go } = start(undefined, (s) => {
      s.home.greatFires.golden = lit('golden', 3);
    });
    go(beside('golden'));
    Object.assign(player.stock.chest, { goldbar: 20 });
    expect(landAt(home.hero.position)).toBe('golden');
    expect(home.guide.next('golden:crown')).toMatchObject({
      landmark: { type: 'boat' },
      step: { do: 'fetch', goods: { goldbar: 12 }, from: 'home' },
    });
  });

  it('never points over the sea at something that nobody can walk to', () => {
    for (const isle of ISLE_IDS) {
      const { home, go } = start();
      go(beside(isle));
      for (const quest of FIRE_QUESTS) {
        const { landmark } = home.guide.next(`${isle}:${quest}` as QuestId);
        if (!landmark || ['boat', 'islet', 'dock'].includes(landmark.type)) continue;
        expect(landAt(placeOf(landmark))).toBe(isle);
      }
    }
  });

  it('has a checklist for every quest that takes more than one thing', () => {
    const { home } = start();
    for (const isle of ISLE_IDS) {
      const many = FIRE_QUESTS.filter((quest) => home.guide && quest !== 'meet1' && quest !== 'meet2');
      for (const quest of many) expect(todo(home, `${isle}:${quest}` as QuestId).length).toBeGreaterThan(0);
    }
    expect(todo(home, 'fourfires')).toHaveLength(4);
  });
});

describe('Everyone', () => {
  it('has a home island, and enough to ask for', () => {
    expect(FOLK_IDS).toHaveLength(9);
    for (const fire of FIRE_IDS) expect(folkOf(fire).length).toBeGreaterThanOrEqual(2);
    expect(FAVORS.hearts.length).toBe(5);
    expect(distance(GREAT_FIRES.golden.spots[0]!, GREAT_FIRES.home.spots[0]!)).toBeGreaterThan(100);
  });
});
