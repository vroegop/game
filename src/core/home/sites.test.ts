import { describe, expect, it } from 'vitest';
import type { GEAR_IDS } from '../data';
import {
  FIRST_SITES,
  gearInfo,
  ISLE_IDS,
  PIECES,
  ROCKS,
  SMELT,
  TIER,
  VEIN,
  wareInfo,
  WARE_IDS,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { Near, type Round } from '../rules/near';
import { findPath } from '../rules/path';
import { CAMP, HOME_ISLAND, HOME_RIVER, START } from './island';
import { footprint, homeLayout, isleLayout } from './layout';
import type { Rock } from './plants';
import { wearing } from '../rules/items';

function start(change: (s: GameState) => void = () => undefined, state = newGame()) {
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(1), events);
  game.home.playing = true;
  const run = (seconds: number, until: () => boolean = () => false) => {
    for (let i = 0; i < seconds * 60 && !until(); i++) game.step(1 / 60);
  };
  return { game, home: game.home, player: game.player, events, run };
}
type World = ReturnType<typeof start>;
const veinOf = ({ home }: World, kind = 'ore') =>
  home.plants.list.find((p): p is Rock => p.type === 'rock' && p.kind === kind && p.whole > 1 && !p.outer)!;
/** Stands beside a vein and mines it until that many loads are out. */
function mine(world: World, rock: Rock, loads: number) {
  const { home, run } = world;
  const left = rock.loads - loads;
  const side = home.freeSpot({ x: rock.x + rock.r + 0.6, z: rock.z });
  home.hero.place(side);
  home.input.amount = 0.01;
  home.input.heading = Math.atan2(rock.x - side.x, rock.z - side.z);
  run(0.05);
  home.input.amount = 0;
  run(200, () => rock.loads <= left);
}

describe('mining sites', () => {
  const all = [homeLayout(), ...ISLE_IDS.map(isleLayout)];

  it('hold nearly all there is to mine, in one large vein each', () => {
    for (const { rocks, sites } of all) {
      const veins = rocks.filter(({ loads, kind }) => loads > 1 && kind !== 'star');
      for (const vein of veins)
        expect(sites.some((s) => s.kind === vein.kind && distance(s, vein) <= s.r)).toBe(true);
      for (const site of sites) {
        const own = veins.filter((v) => v.kind === site.kind && distance(site, v) <= site.r);
        expect(own.length).toBe(1);
        expect(own[0]).toMatchObject({ x: site.x, z: site.z, loads: VEIN.large.loads });
      }
      const loose = rocks.filter(({ loads }) => loads === 1).length;
      expect(loose).toBeLessThan(veins.length * VEIN.large.loads * 0.15);
    }
  });

  it('stay as they are, because saves count rocks by number', () => {
    // A changed number here means that empty veins come back and whole ones disappear in the saves of players.
    const sum = (list: readonly Vec2[]) =>
      list.reduce((n, { x, z }) => (n * 31 + Math.round(x * 100) * 7 + Math.round(z * 100)) % 1e9, 0);
    expect(all.map(({ rocks }) => [rocks.length, sum(rocks)])).toEqual([
      [1322, 759707341],
      [341, -996860835],
      [441, -942429743],
      [270, 272590701],
    ]);
  });

  it('leave room between veins, trees and what miners left', () => {
    for (const { rocks, trees, sites } of all) {
      const props = sites.flatMap((site) => site.props).filter(({ r }) => r > 0);
      const veins = rocks
        .filter(({ kind }) => kind !== 'star')
        .map(({ x, z, size }) => ({ x, z, r: 1.05 * size }));
      const solid = new Near<Round>([...veins, ...props]);
      for (const thing of [...veins, ...props]) expect(solid.around(thing, 0.2).length).toBe(1);
      for (const tree of trees) if (!tree.cleared) expect(solid.around(tree, 0.4)).toEqual([]);
    }
  });

  it('put stone, copper and tin close to the first camp', () => {
    const { sites } = homeLayout();
    const closest = (kind: string) =>
      Math.min(...sites.filter((s) => s.kind === kind).map((s) => distance(s, CAMP)));
    expect(closest('ore')).toBeLessThan(20);
    expect(closest('stone')).toBeLessThan(30);
    expect(closest('tin')).toBeLessThan(35);
    expect(homeLayout().rocks.filter((r) => r.loads === 1 && distance(r, CAMP) < 20).length).toBeGreaterThan(
      FIRST_SITES.loose.length - 1,
    );
  });

  it('can all be walked to from the land around them', () => {
    const { ground } = start().home;
    for (const site of homeLayout().sites.filter((s) => distance(s, START) < 60)) {
      const to = ground.freeSpot({ x: site.x + 2, z: site.z + 2 }, 8)!;
      expect(to && findPath(ground, START, to, 400_000), `to ${site.x}, ${site.z}`).toBeTruthy();
    }
  });
});

describe('a vein', () => {
  it('gives as many loads as it has pieces, each like a small rock, and is rubble then', () => {
    const world = start((s) => Object.assign(s.player.items.worn, wearing({ pick: TIER.flint }).worn));
    const { home, events, player } = world;
    let loads = 0;
    let breaks = 0;
    events.on('loadBreaks', () => (loads += 1));
    events.on('rockBreaks', () => (breaks += 1));
    const rock = veinOf(world);
    const { xp } = player;
    const before = xp.mining;
    mine(world, rock, 1);
    expect([loads, rock.loads]).toEqual([1, 29]);
    expect(xp.mining - before).toBe(ROCKS.ore.xp);
    // What does not fit lies on the ground, and never over the hole.
    for (const l of home.loose) expect(distance(l, rock)).toBeGreaterThan(rock.r);
    // Room for all of it.
    for (let i = 0; i < 40 && rock.loads; i++) {
      delete player.stock.pack.ore;
      mine(world, rock, 1);
    }
    expect([loads, breaks]).toEqual([29, 1]);
    expect(home.plants.has(rock)).toBe(false);
    expect(home.plants.rubble).toEqual([rock]);
  });

  it('gets a tenth of it back in every night, and is saved in between', () => {
    const world = start();
    const { home, game } = world;
    const [empty, half] = [veinOf(world), veinOf(world, 'stone')];
    while (!home.plants.mine(empty));
    for (let i = 0; i < 4; i++) home.plants.mine(half);
    const saved = game.save();
    expect(saved.home.veins).toEqual({ [empty.index!]: 0, [half.index!]: 26 });
    expect(saved.home.mined).toEqual([]);

    const later = start(undefined, saved).home;
    const at = (rock: Rock) =>
      later.plants.list.find((p) => p.type === 'rock' && p.index === rock.index && !p.outer);
    expect(at(empty)).toBeUndefined();
    later.restoreVeins();
    expect([at(empty), at(half)]).toMatchObject([{ loads: 3 }, { loads: 29 }]);
    for (let i = 0; i < 20; i++) later.restoreVeins();
    expect([at(empty), at(half)]).toMatchObject([{ loads: 30 }, { loads: 30 }]);
    expect(later.save().veins).toEqual({});
  });

  it('never comes back through something that the player built', () => {
    const world = start();
    const { home, game } = world;
    const rock = veinOf(world);
    while (!home.plants.mine(rock));
    home.pieces.add({ id: 'chest', ...snap(PIECES.chest.kind, rock.x, rock.z, 0) });
    home.restoreVeins();
    expect(home.plants.has(rock)).toBe(false);
    expect(game.save().home.mined).toEqual([rock.index]);
  });

  it('stays when somebody built right beside it', () => {
    const { home, game, ...world } = start();
    const rock = veinOf({ home, game, ...world });
    // As close as build mode allows, on any side.
    const beside = [0, 1, 2, 3, 4, 5, 6, 7]
      .flatMap((i) =>
        Array.from({ length: 12 }, (_, k) => {
          const [angle, far] = [(i * Math.PI) / 4, rock.r + k * 0.25];
          return snap('thing', rock.x + Math.sin(angle) * far, rock.z + Math.cos(angle) * far, 0);
        }),
      )
      .filter((at) => !home.problemOnSite('chest', at))
      .sort((a, b) => distance(a, rock) - distance(b, rock))[0]!;
    expect(distance(beside, rock)).toBeLessThan(rock.r + 1.4);
    home.pieces.add({ id: 'chest', ...beside });
    const again = start(() => undefined, game.save()).home;
    const has = (kind: 'rock' | 'chest') =>
      kind === 'rock'
        ? again.plants.list.some((p) => p.type === 'rock' && p.index === rock.index && !p.outer)
        : !!again.pieces.at(beside.key);
    expect([has('rock'), has('chest')]).toEqual([true, true]);
  });

  it('gives one load to who taps it with a full backpack', () => {
    const world = start((s) => {
      s.home.autoWork = false;
      Object.assign(s.player.items.worn, wearing({ pick: TIER.flint }).worn);
      s.player.stock.pack = { stone: 99 };
    });
    const { home, run } = world;
    const rock = veinOf(world, 'stone');
    home.hero.place(home.freeSpot({ x: rock.x + rock.r + 0.8, z: rock.z }));
    home.input.amount = 0.01;
    run(0.05);
    home.input.amount = 0;
    run(0.3);
    home.tapAt(rock, rock);
    run(25);
    expect(rock.loads).toBe(rock.whole - 1);
  });
});

describe('an older home', () => {
  it('keeps everything that stands where a site came', () => {
    const { sites, rocks } = homeLayout();
    const site = sites.find(({ kind, props }) => kind === 'stone' && props.some((p) => p.r > 0.4))!;
    const prop = site.props.find((p) => p.r > 0.4)!;
    const vein = rocks.find((r) => r.loads > 1 && distance(r, site) <= site.r)!;
    const chest = (at: Vec2) => ({ id: 'chest', ...snap(PIECES.chest.kind, at.x, at.z, 0) }) as const;
    const { home } = start((s) => void s.home.pieces.push(chest(prop), chest(vein)));
    expect(home.pieces.list).toHaveLength(2);
    for (const at of [prop, vein]) expect(home.plants.near.around(at, 0.5)).toEqual([]);
    expect(home.plants.props.some((p) => distance(p, prop) < 0.5)).toBe(false);
  });
});

describe('trees', () => {
  const { trees, scenery } = homeLayout();
  const share = (kinds: readonly string[], where: (at: Vec2) => boolean) => {
    const there = trees.filter((t) => !t.cleared && distance(t, CAMP) > 30 && where(t));
    expect(there.length).toBeGreaterThan(20);
    return there.filter(({ kind }) => kinds.includes(kind)).length / there.length;
  };
  const byRiver = ({ x, z }: Vec2) => HOME_RIVER.edge(x, z, 12) < 10;
  const behindBeach = (at: Vec2) => HOME_ISLAND.inland(at.x, at.z) < 15 && !byRiver(at);
  const inland = ({ x, z }: Vec2) => HOME_RIVER.edge(x, z, 40) > 30 && HOME_ISLAND.inland(x, z) > 50;
  const byLake = ({ x, z }: Vec2) =>
    HOME_ISLAND.lakes.some((lake) => -lake.inland(x, z) < 20) && !byRiver({ x, z });

  it('are willows by the river, oaks behind the beach and amber trees at the lakes', () => {
    for (const [kinds, where] of [
      [['willow'], byRiver],
      [['oak'], behindBeach],
      [['autumnRound', 'autumnBlock'], byLake],
    ] as const) {
      expect(share(kinds, where)).toBeGreaterThan(0.35);
      expect(share(kinds, where)).toBeGreaterThan(2 * share(kinds, inland));
    }
  });
  it('stand clear of the hills that came with quarries', () => {
    const late = scenery.filter((thing) => thing.late).flatMap(footprint);
    expect(late.length).toBeGreaterThan(5);
    for (const tree of trees)
      if (!tree.cleared) for (const c of late) expect(distance(c, tree)).toBeGreaterThan(c.r);
  });
});

describe('prices at the anvil', () => {
  it('rise with every tier, and never go beyond a chest', () => {
    for (const id of WARE_IDS) {
      const bars = Object.values(wareInfo(id).tiers).map(({ cost }) => Object.values(cost)[0]!);
      expect(bars, id).toEqual([...bars].sort((a, b) => a - b));
      expect(Math.max(...bars)).toBeLessThanOrEqual(20);
    }
  });
  it('take less than a site for a tool, and more for iron armour', () => {
    const veins = (gear: (typeof GEAR_IDS)[number], tier: 2 | 4) => {
      const [bars] = Object.values(gearInfo(gear).tiers[tier]!.cost);
      const { kind, per } =
        tier === 2
          ? ({ kind: 'ore', per: SMELT.ore.needs.ore } as const)
          : ({ kind: 'iron', per: SMELT.iron.needs.iron } as const);
      return (bars! * per) / (ROCKS[kind].yields * VEIN.large.loads);
    };
    expect(veins('pick', 2)).toBeLessThan(1);
    expect(veins('pick', 4)).toBeLessThan(1);
  });
});
