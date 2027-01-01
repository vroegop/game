import { describe, expect, it } from 'vitest';
import {
  CRATERS,
  GEAR_IDS,
  gearInfo,
  GREAT_FIRES,
  HOLD,
  isWood,
  NAILS,
  ORE_IDS,
  PLAIN_AROUND_CAMP,
  PIECE_IDS,
  pieceInfo,
  ROCK_KINDS,
  ROCKS,
  SKILL_IDS,
  SMELT,
  TIER,
  TIMBER,
  timberOf,
  WOOD_IDS,
  QUEST_IDS,
  type QuestId,
  type SkillId,
  type Tier,
  type WoodId,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { newQueue } from '../rules/workQueue';
import { levelOf, xpAfter } from '../rules/skills';
import { CAMP } from './island';
import { homeLayout, isleLayout, regionAt } from './layout';
import type { Target } from './plants';
import { wearing } from '../rules/items';

const DT = 1 / 60;
const xpFor = (level: number) =>
  Array.from({ length: level - 1 }, (_, i) => xpAfter(i + 1)).reduce((a, b) => a + b, 0);
type Levels = Partial<Record<SkillId, number>>;
const skilled = (state: GameState, levels: Levels) => {
  for (const id of SKILL_IDS) state.player.xp[id] = xpFor(levels[id] ?? 1);
};

function start(change: (state: GameState) => void) {
  const state = newGame();
  state.player.stock.hasChest = true;
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(1), events);
  const { home, player } = game;
  home.playing = true;
  const run = (seconds: number, done?: () => boolean) => {
    for (let t = 0; t < seconds && !done?.(); t += DT) game.step(DT);
  };
  const seen = <K extends keyof GameEvents>(type: K) => {
    const list: GameEvents[K][] = [];
    events.on(type, (e) => void list.push(e));
    return list;
  };
  /** Stands beside a tree or rock with nothing else around, and stops there. */
  const besides = (find: (target: Target) => boolean) => {
    const target = home.plants.list.find((p): p is Target => p.type !== 'sapling' && find(p))!;
    for (const p of home.plants.near.around(target, 12)) if (p !== target) home.plants.remove(p);
    home.hero.place({ x: target.x + target.r + 0.6, z: target.z }, -Math.PI / 2);
    home.input.heading = -Math.PI / 2;
    home.input.amount = 0.01;
    run(0.05);
    home.input.amount = 0;
    return target;
  };
  return { home, player, run, seen, besides };
}
const smithy = (
  tier: Tier,
  stock: GameState['player']['stock']['chest'],
  levels: Levels,
  pinned?: QuestId,
  isLit = false,
) =>
  start((s) => {
    if (isLit)
      s.home.greatFires.home = { x: 30, z: 30, step: GREAT_FIRES.home.steps.length, left: {}, blows: 0 };
    if (pinned) Object.assign(s.player.quests, { done: QUEST_IDS.filter((id) => id !== pinned), pinned });
    Object.assign(s.player.items.worn, wearing({ axe: tier, pick: tier }).worn);
    skilled(s, levels);
    s.player.stock.chest = stock;
    s.home.pieces = [
      { id: 'furnace', ...snap('thing', 1, 1, 0), furnace: newQueue() },
      { id: 'anvil', ...snap('thing', -3, 1, 0) },
    ];
  });

describe('tiers', () => {
  it('ask for more with every wood and every metal', () => {
    const rises = (list: readonly number[]) =>
      list.every((n, i) => !i || n > list[i - 1]! || (n === 1 && list[i - 1] === 1));
    const woods = WOOD_IDS.map((id) => TIMBER[id]);
    expect(rises(woods.map(({ needs }) => needs?.level ?? 1))).toBe(true);
    expect(rises(woods.map(({ xp }) => xp))).toBe(true);
    expect(rises(woods.map(({ hits }) => hits))).toBe(true);
    const metals = ['ore', 'tin', 'iron', 'gold', 'crystal', 'star'] as const;
    expect(rises(metals.map((id) => ROCKS[id].needs?.level ?? 1))).toBe(true);
    expect(
      rises(
        (['ore', 'tin', 'iron', 'steel', 'froststeel', 'embersteel', 'starmetal'] as const).map(
          (id) => SMELT[id].level,
        ),
      ),
    ).toBe(true);
    expect(rises(HOLD.slice(2))).toBe(true);
    for (const id of GEAR_IDS) {
      const tiers = Object.values(gearInfo(id).tiers);
      expect(rises(tiers.map(({ level = 1 }) => level)), id).toBe(true);
    }
  });

  it('never ask for a tool that cannot be made before', () => {
    // Whoever may forge a tool could get what it is made of with the tool before it.
    const woodOf: Partial<Record<Tier, WoodId>> = {
      3: 'oak',
      4: 'willow',
      5: 'amberwood',
      6: 'blossom',
      7: 'frostpine',
      8: 'starwood',
    };
    for (const [tier, wood] of Object.entries(woodOf)) {
      expect(TIMBER[wood].tier, wood).toBeLessThan(Number(tier));
      expect(gearInfo('axe').tiers[Number(tier) as Tier]!.cost).toHaveProperty(wood);
    }
    for (const kind of ROCK_KINDS) expect(ROCKS[kind].tier).toBeLessThan(TIER.starmetal);
  });

  it('build the first camp from plain wood, and use every wood for something', () => {
    const uses = (id: WoodId) => PIECE_IDS.filter((p) => pieceInfo(p).cost[id]).length;
    for (const id of WOOD_IDS) expect(uses(id), id).toBeGreaterThanOrEqual(4);
  });
});

describe('woods', () => {
  const { trees } = homeLayout();
  const giving = (id: WoodId) => trees.filter((tree) => timberOf(tree.kind).gives === id);

  it('grow in places that a player can learn, and plain wood around the camp', () => {
    for (const id of ['oak', 'willow', 'amberwood'] as const)
      expect(giving(id).length, id).toBeGreaterThanOrEqual(60);
    const away = (at: Vec2) => distance(at, CAMP);
    for (const tree of trees)
      if (away(tree) < PLAIN_AROUND_CAMP) expect(timberOf(tree.kind).gives).toBe('wood');
    // An oak is not far from where the game starts.
    expect(Math.min(...giving('oak').map(away))).toBeLessThan(70);
    // Most of the island is still plain wood.
    expect(giving('wood').length).toBeGreaterThan(trees.length / 2);
    expect(isleLayout('blossom').trees.some(({ kind }) => timberOf(kind).gives === 'blossom')).toBe(true);
  });

  it.each(['oak', 'willow', 'amberwood', 'starwood'] as const)(
    '%s takes its level and then its axe',
    (id) => {
      const { tier, needs } = TIMBER[id];
      const beside = (level: number, axe: Tier) => {
        const world = start((s) => {
          skilled(s, { woodcutting: level });
          Object.assign(s.player.items.worn, wearing({ axe, pick: TIER.flint }).worn);
        });
        const hints = world.seen('hint');
        const tree = world.besides((p) => p.type === 'tree' && timberOf(p.kind).gives === id);
        const stands = () => world.home.plants.has(tree);
        world.run(25, () => !stands());
        return { ...world, hints, felled: !stands() };
      };
      const novice = beside(needs!.level - 1, TIER.starmetal);
      expect(novice.felled).toBe(false);
      expect(novice.hints).toEqual([{ id: 'needs-level', needs, good: id }]);
      const poor = beside(needs!.level, (tier - 1) as Tier);
      expect(poor.felled).toBe(false);
      expect(poor.hints).toEqual([{ id: 'needs-better-axe', tier }]);
      const able = beside(needs!.level, tier);
      expect(able.felled).toBe(true);
      able.run(6);
      expect(able.player.stock.count(id)).toBeGreaterThanOrEqual(2);
      expect(able.player.quests.did(id)).toBe(true);
    },
  );

  it('grow from a tree seed with a piece of their wood', () => {
    const { home, player } = start((s) => {
      skilled(s, { woodcutting: 10 });
      s.player.stock.seeds = 2;
      s.player.stock.chest = { oak: 1 };
    });
    const spot = snap('seed', 3, 3, 0);
    for (const p of home.plants.near.around(spot, 6)) home.plants.remove(p);
    expect(home.build('seedAmberwood', spot)).toBe(false);
    expect(home.build('seedOak', spot)).toBe(true);
    expect(home.plants.saplings).toMatchObject([{ kind: 'oak' }]);
    expect([player.stock.seeds, player.stock.count('oak')]).toEqual([1, 0]);
    // The second seed has nothing to grow from.
    expect(home.build('seedOak', snap('seed', 8, 3, 0))).toBe(false);
    expect(player.stock.seeds).toBe(1);
  });
});

describe('stars', () => {
  const stars = homeLayout().rocks.filter(({ kind }) => kind === 'star');

  it('lie in craters in the Highlands, with starwood around them', () => {
    expect(stars).toHaveLength(CRATERS.count * CRATERS.stars);
    expect(stars.every(({ x, z }) => regionAt(x, z) === 'highlands')).toBe(true);
    // They come first, so their numbers in saves stay as they are when mining sites change.
    expect(homeLayout().rocks.slice(0, stars.length)).toEqual(stars);
    const trees = homeLayout().trees.slice(2500 - CRATERS.count * CRATERS.trees, 2500);
    expect(trees.every(({ kind }) => timberOf(kind).gives === 'starwood')).toBe(true);
  });

  it('fall again at night, one at a time, for who broke one before', () => {
    const { home, player } = start(() => {});
    const there = () => home.plants.list.filter((p) => p.type === 'rock' && p.kind === 'star');
    for (const star of there().slice(0, 2)) home.plants.remove(star);
    expect(home.starFalls()).toBe(false);
    player.reach('star');
    expect([home.starFalls(), home.starFalls(), home.starFalls()]).toEqual([true, true, false]);
    expect(there()).toHaveLength(stars.length);
  });

  it('make way for what was built there before, and never fall on it', () => {
    const { x, z } = stars[0]!;
    const { home, player } = start(
      (s) => void s.home.pieces.push({ id: 'chest', ...snap('thing', x, z, 0) }),
    );
    const near = () => home.plants.near.around({ x, z }, 1).length;
    expect(near()).toBe(0);
    player.reach('star');
    for (let i = 0; i < 4; i++) home.starFalls();
    expect(near()).toBe(0);
  });
});

describe('strength', () => {
  it('grows from felling, and from bringing goods to where they are used', () => {
    const { player } = start((s) => void (s.player.stock.pack = { wood: 2, oak: 2 }));
    player.labour('mining', 100);
    expect([player.xp.mining, player.xp.carrying]).toEqual([100, 10]);
    expect(player.stock.pay({ wood: 2, oak: 2 })).toBe(true);
    expect(player.xp.carrying).toBe(10 + 2 + 4);
  });
});

describe('levels', () => {
  /** What one of everything on these islands teaches. Large rocks count for as much as they give. */
  it('can be learned from what there is before the next tier', () => {
    const rocks = [homeLayout(), ...(['golden', 'blossom', 'frost'] as const).map(isleLayout)].flatMap(
      (l) => l.rocks,
    );
    const learned = (kinds: readonly string[]) =>
      rocks.reduce((sum, r) => sum + (kinds.includes(r.kind) ? ROCKS[r.kind].xp * r.loads : 0), 0);
    const known = ['stone', 'ore'];
    for (const next of ['tin', 'iron', 'gold', 'crystal', 'star'] as const) {
      expect(learned(known), next).toBeGreaterThan(xpFor(ROCKS[next].needs!.level));
      known.push(next);
    }
  });
});

describe('metals', () => {
  // One test for each, because the long wait for the last metals together took CI too long.
  it.each(ORE_IDS)('melt %s only for who knows how', (ore) => {
    const { level, needs, gives } = SMELT[ore];
    for (const isAble of level > 1 ? [false, true] : [true]) {
      const { home, run, player } = smithy(
        TIER.copper,
        { ...needs },
        { smelting: isAble ? level : level - 1 },
        undefined,
        true,
      );
      home.hero.place({ x: 1, z: 2.8 });
      run(1);
      expect(home.works.add(ore), ore).toBe(isAble);
      const before = player.xp.smelting;
      // Nothing lies in the furnace of who may not, so a minute shows enough.
      run(isAble ? SMELT[ore].time + 1 : 60, () => player.stock.count(gives) > 0);
      expect(player.stock.count(gives)).toBe(isAble ? 1 : 0);
      expect(player.xp.smelting > before).toBe(isAble);
    }
  });

  it('are forged with skill, and held with strength', () => {
    const stock = { bronzebar: 9, oak: 9 };
    const locks = (levels: Levels) => smithy(TIER.copper, stock, levels).home.smithy.nextFor('pick')!;
    expect(locks({}).locks.map(({ skill }) => skill)).toEqual(['smithing', 'carrying']);
    expect(locks({ smithing: 10 })).toMatchObject({
      locks: [{ skill: 'carrying', level: 5 }],
      isOpen: false,
    });
    expect(locks({ carrying: 5 })).toMatchObject({
      locks: [{ skill: 'smithing', level: 10 }],
      isOpen: false,
    });
    expect(locks({ carrying: 5, smithing: 10 })).toMatchObject({ locks: [], isOpen: true });
    const { home } = smithy(TIER.copper, stock, { smithing: 10 });
    home.hero.place({ x: -3, z: 2.6 });
    expect(home.smithy.forge('pick3')).toBe(false);
  });

  it('can be made into nails, bar after bar, until the player walks on', () => {
    const { home, player, run, seen } = smithy(TIER.copper, { bar: 3, ironbar: 1 }, {});
    const made = seen('nailsMade');
    home.hero.place({ x: -3, z: 2.6 });
    expect(home.smithy.forgeNails('ironbar')).toBe(false);
    expect(home.smithy.forgeNails('bar')).toBe(true);
    run(20, () => made.length === 2);
    // Half a bar is no loss.
    home.input.amount = 1;
    home.input.heading = Math.PI;
    run(0.5);
    home.input.amount = 0;
    run(4);
    expect(player.stock.count('nails')).toBe(2 * NAILS.bar.gives);
    expect(player.stock.count('bar')).toBe(1);
    expect(player.xp.smithing).toBe(2 * NAILS.bar.xp);
    expect(player.quests.times('nails')).toBe(2 * NAILS.bar.gives);
  });

  it('need embers of the Great Fire for embersteel', () => {
    const stock = { ...SMELT.embersteel.needs };
    const works = (isLit: boolean) => {
      const { home, run } = smithy(TIER.froststeel, stock, { smelting: 50 }, undefined, isLit);
      home.hero.place({ x: 1, z: 2.8 });
      run(0.5);
      return home.works;
    };
    const cold = works(false);
    expect([cold.needsEmbers('embersteel'), cold.add('embersteel')]).toEqual([true, false]);
    expect(works(true).add('embersteel')).toBe(true);
  });

  it('stay open for who used them before levels asked for anything', () => {
    const veteran = start((s) => {
      s.player.quests.counts = { iron: 3 };
      Object.assign(s.player.items.worn, wearing({ axe: TIER.bronze, pick: TIER.bronze }).worn);
    });
    expect(veteran.home.masters(veteran.besides((p) => p.type === 'rock' && p.kind === 'iron'))).toBe(true);
    expect(veteran.home.masters(veteran.besides((p) => p.type === 'rock' && p.kind === 'gold'))).toBe(false);
  });
});

describe('the guide', () => {
  const step = (levels: Levels, stock: GameState['player']['stock']['chest'], pinned: 'oak' | 'bronze') => {
    return smithy(TIER.copper, stock, levels, pinned).home.guide.next();
  };
  it('says which skill is missing, and shows where to learn it', () => {
    const oak = step({}, {}, 'oak');
    expect(oak.step).toEqual({ do: 'train', skill: 'woodcutting', level: 10 });
    expect(oak.landmark).toMatchObject({ type: 'plant', plant: { type: 'tree' } });
    const oaks = step({ woodcutting: 10 }, {}, 'oak').landmark!;
    expect(oaks.type === 'plant' && oaks.plant.type === 'tree' && oaks.plant.kind).toBe('oak');
    expect(step({}, { bar: 2 }, 'bronze').step).toEqual({ do: 'train', skill: 'smithing', level: 10 });
    expect(step({ smithing: 10 }, {}, 'bronze')).toMatchObject({
      step: { do: 'train', skill: 'carrying', level: 5 },
    });
  });
});

it('knows its own woods', () => {
  expect(WOOD_IDS.every(isWood)).toBe(true);
  expect(isWood('stone')).toBe(false);
  expect(levelOf(xpFor(7)).level).toBe(7);
});
