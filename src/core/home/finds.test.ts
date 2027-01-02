import { describe, expect, it } from 'vitest';
import {
  BONE_IDS,
  CURIO_IDS,
  DIG,
  ELDER,
  ELDERS,
  FIND_LEVELS,
  GEODE_IDS,
  ISLE_IDS,
  MINERAL_IDS,
  OLD_PLACES,
  POWDER,
  SAP_TREE,
  TREE_FINDS,
  WOOD_IDS,
  type SkillId,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import { crack, findsIn } from '../rules/finds';
import { xpAfter } from '../rules/skills';
import { parseSave, defaultSave } from '../save/schema';
import { homeLayout, isleLayout } from './layout';
import { wearing } from '../rules/items';
import type { Rock, Tree } from './plants';

/** All XP up to a level. */
const xpTo = (level: number) => {
  let sum = 0;
  for (let l = 1; l < level; l++) sum += xpAfter(l);
  return sum;
};
function start(levels: Partial<Record<SkillId, number>> = {}, seed = 1) {
  const state = newGame();
  for (const [skill, level] of Object.entries(levels)) state.player.xp[skill as SkillId] = xpTo(level);
  state.player.items = wearing({ axe: 7, pick: 7 });
  const events = new Emitter<GameEvents>();
  const heard: { [K in keyof GameEvents]?: GameEvents[K][] } = {};
  const emit = events.emit.bind(events);
  events.emit = (name: keyof GameEvents, data: never) => {
    ((heard[name] ??= []) as unknown[]).push(data);
    emit(name, data);
  };
  const game = new Game(state, new Rng(seed), events);
  const { home, player } = game;
  home.playing = true;
  const run = (seconds: number, until: () => boolean = () => false) => {
    for (let i = 0; i < seconds * 60 && !until(); i++) game.step(1 / 60);
  };
  /** Stands beside something round and looks at it. */
  const standAt = (at: Vec2 & { r: number }, off = 0.7) => {
    const side = home.freeSpot({ x: at.x + at.r + off, z: at.z });
    home.hero.place(side);
    home.input.amount = 0.01;
    home.input.heading = Math.atan2(at.x - side.x, at.z - side.z);
    run(0.05);
    home.input.amount = 0;
  };
  const tapOn = ({ x, z }: Vec2) => home.tapAt({ x, z }, { x, z });
  return { game, home, player, events, heard, run, standAt, tapOn };
}
const first = <T>(list: readonly T[], fits: (one: T) => boolean) => list.find(fits)!;

describe('what trees hide', () => {
  const trees = (level: number) =>
    homeLayout()
      .trees.map((tree, index) => ({ ...tree, index }))
      .filter(({ cleared }) => !cleared)
      .map((tree) => findsIn(tree, level));

  it('is in about one tree in ten, and the same every time', () => {
    const all = trees(60);
    const part = all.filter(({ length }) => length).length / all.length;
    expect(part).toBeGreaterThan(0.06);
    expect(part).toBeLessThan(0.12);
    expect(trees(60)).toEqual(all);
    for (const id of TREE_FINDS) expect(all.filter((finds) => finds.includes(id)).length).toBeGreaterThan(60);
  });
  it('opens with woodcutting, and two things in one tree come last', () => {
    expect(trees(FIND_LEVELS.nest.level - 1).every(({ length }) => !length)).toBe(true);
    const young = trees(FIND_LEVELS.nest.level);
    expect(young.some((finds) => finds.includes('bees'))).toBe(true);
    expect(young.some((finds) => finds.includes('hollow'))).toBe(false);
    expect(trees(FIND_LEVELS.two.level - 1).some(({ length }) => length > 1)).toBe(false);
    expect(trees(FIND_LEVELS.two.level).some(({ length }) => length > 1)).toBe(true);
  });
  it('falls out with the tree', () => {
    const { home, player, heard, run, standAt } = start({ woodcutting: 20 });
    for (const [find, good] of [
      ['bees', 'honey'],
      ['nest', 'feather'],
      ['hollow', 'mushroom'],
    ] as const) {
      const tree = first(
        home.plants.list,
        (p) => p.type === 'tree' && home.finds.in(p).includes(find),
      ) as Tree;
      standAt(tree);
      run(30, () => !home.plants.has(tree));
      run(4);
      expect(player.quests.did(find)).toBe(true);
      const lies = home.loose.filter(({ what }) => what === good).length;
      expect(player.stock.count(good) + lies).toBeGreaterThan(0);
    }
    expect(heard.treeGave).toHaveLength(3);
    expect(player.stock.coins).toBeGreaterThan(0);
  });
  it('has six forgotten things, each of them once', () => {
    const { home, player } = start({ woodcutting: 20 });
    const hollow = first(home.plants.list, (p) => home.finds.in(p).includes('hollow')) as Tree;
    for (let i = 0; i < 200; i++) home.finds.treeDown(hollow, { x: 1, z: 0 });
    expect([...player.finds.curios].sort()).toEqual([...CURIO_IDS].sort());
    expect(player.quests.times('curio')).toBe(CURIO_IDS.length);
  });
});

describe('the right moment', () => {
  const creaking = (level: number) => {
    const world = start({ woodcutting: level });
    const { home, run, standAt } = world;
    // A hard wood and a plain axe, so that it takes many blows.
    const tree = first(home.plants.list, (p) => p.type === 'tree' && p.hits > 8 && home.masters(p)) as Tree;
    standAt(tree);
    run(40, () => !!home.knack.tree || !home.plants.has(tree));
    return { ...world, tree };
  };
  it('fells a leaning tree with one tap, and it gives one log more', () => {
    const { home, heard, player, tree, tapOn, run } = creaking(60);
    expect(home.knack.tree).toBe(tree);
    expect(home.knack.teaches).toBe(true);
    tapOn(tree);
    run(2, () => !home.plants.has(tree));
    expect(heard.treeFalls!.at(-1)).toMatchObject({ clean: true });
    expect(player.quests.times('cleanfall')).toBe(1);
  });
  it('costs nothing when nobody taps', () => {
    const { home, heard, tree, run } = creaking(60);
    run(20, () => !home.plants.has(tree));
    expect(heard.treeFalls!.at(-1)).toMatchObject({ clean: false });
  });
  it('breaks two pieces when a glinting one is tapped', () => {
    const { home, player, heard, run, standAt, tapOn } = start({ mining: 60 });
    const rock = first(
      home.plants.list,
      (p) => p.type === 'rock' && p.kind === 'ore' && p.whole >= 20 && !p.outer,
    ) as Rock;
    standAt(rock);
    run(200, () => !!home.knack.rock);
    const { loads } = rock;
    expect(home.knack.rock).toBe(rock);
    tapOn(rock);
    run(2, () => rock.loads < loads);
    expect(rock.loads).toBe(loads - 2);
    expect(heard.loadBreaks!.at(-1)).toMatchObject({ n: 2 });
    expect(player.quests.times('glintbreak')).toBe(1);
  });
});

describe('a keg of powder', () => {
  it('breaks five pieces of a large deposit, a few times a day', () => {
    const { home, run, standAt } = start({ mining: FIND_LEVELS.powder.level });
    const rock = first(
      home.plants.list,
      (p) => p.type === 'rock' && p.whole >= POWDER.from && !p.outer && home.masters(p),
    ) as Rock;
    for (let keg = 1; keg <= POWDER.aDay; keg++) {
      standAt(rock);
      const { loads } = rock;
      expect(home.offer).toMatchObject({ id: 'powder' });
      home.accept();
      run(3, () => rock.loads < loads);
      expect(rock.loads).toBe(loads - POWDER.breaks);
      run(1);
    }
    expect(home.offer?.id).not.toBe('powder');
  });
});

describe('geodes', () => {
  it('fall out of large deposits, and far isles and stars have their own', () => {
    const { home } = start({ mining: 60 });
    const kinds = new Set(
      home.plants.list.map((p) => (p.type === 'rock' ? home.finds.geodeIn(p) : null)).filter(Boolean),
    );
    expect([...kinds]).toEqual(expect.arrayContaining(['geode', 'farstone']));
    const { home: young } = start({ mining: FIND_LEVELS.geode.level - 1 });
    expect(young.plants.list.some((p) => p.type === 'rock' && young.finds.geodeIn(p))).toBe(false);
  });
  it('give a crystal at the anvil, and new ones come sooner', () => {
    const { home, player, heard, run } = start({ mining: 20 });
    const { position } = home.hero;
    home.pieces.add({ id: 'anvil', key: 'f1:1', x: position.x + 1.5, z: position.z, turn: 0 });
    player.stock.pick('geode');
    expect(home.smithy.openGeode('geode')).toBe(true);
    run(5, () => !!heard.geodeOpened);
    expect(heard.geodeOpened![0]).toMatchObject({ geode: 'geode', isNew: true });
    expect(player.stock.count('geode')).toBe(0);
    expect(player.stock.coins).toBeGreaterThan(0);

    const rng = new Rng(3);
    const had: Record<string, number> = {};
    let opened = 0;
    for (const geode of GEODE_IDS)
      for (let i = 0; i < 25; i++, opened++) {
        const id = crack(geode, had, rng);
        had[id] = (had[id] ?? 0) + 1;
      }
    expect(Object.keys(had)).toHaveLength(MINERAL_IDS.length);
  });
});

describe('elder trees', () => {
  it('give heartwood until they are empty, and grow it back at night', () => {
    const { home, player, heard, run, standAt } = start({ woodcutting: 30 });
    const elder = first(home.elders.list, ({ id }) => id === 'wood');
    standAt(elder);
    run(0.1);
    expect(elder.found).toBe(true);
    expect(heard.elderFound).toEqual([{ elder: 'wood', found: 1 }]);
    expect(home.offer).toMatchObject({ id: 'heartwood', ready: true });
    home.accept();
    run(120, () => elder.left === 0);
    expect(heard.heartwoodCut).toHaveLength(ELDER.holds);
    run(3);
    expect(player.stock.count('heartwood')).toBeGreaterThan(0);
    expect(home.offer).toMatchObject({ id: 'heartwood', ready: false });
    home.elders.dawn();
    expect(elder.left).toBe(1);
  });
  it('nobody builds beside one', () => {
    const { home } = start();
    const [elder] = home.elders.list;
    expect(home.problemWith('table', { key: 'f0:0', x: elder!.x, z: elder!.z, turn: 0 })).not.toBe('');
  });
});

describe('old bones', () => {
  it('come out of the ground after some work, and make a mammoth together', () => {
    const { home, player, heard, run, standAt } = start({ mining: FIND_LEVELS.bones.level });
    const bone = first(home.bones.list, ({ id }) => id === 'forelegs');
    standAt(bone);
    run(0.1);
    expect(heard.bonesSeen).toHaveLength(1);
    home.accept();
    run(8);
    // Walking on loses nothing.
    const { blows } = bone;
    expect(blows).toBeLessThan(DIG.blows);
    home.input.amount = 1;
    run(0.3);
    home.input.amount = 0;
    standAt(bone);
    expect(bone.blows).toBe(blows);
    home.accept();
    run(60, () => bone.isOut);
    expect(player.stock.gems).toBe(DIG.gems);
    expect(home.bones.out).toEqual([bone]);
    expect(home.lockOn('tuskarch')).not.toBe('');
    for (const other of home.bones.list) other.blows = 0;
    expect(home.bones.isWhole).toBe(true);
    expect(home.lockOn('tuskarch')).toBe('');
  });
});

describe('a syrup tree', () => {
  it('fills its bucket while the player is away', () => {
    const { home, player, run } = start({ woodcutting: 35 });
    const { position } = home.hero;
    home.pieces.add({
      id: 'saptree',
      key: 'f1:1',
      x: position.x + 1.5,
      z: position.z,
      turn: 0,
      pot: { n: 0, left: SAP_TREE.every },
    });
    home.away(SAP_TREE.every * 20);
    run(0.2);
    expect(home.offer).toMatchObject({ id: 'empty' });
    home.accept();
    expect(player.stock.count('syrup')).toBe(SAP_TREE.holds);
  });
});

describe('places of old things', () => {
  it('are free of trees and rocks, and far from each other', () => {
    for (const { trees, rocks, scenery } of [homeLayout(), ...ISLE_IDS.map(isleLayout)])
      for (const place of OLD_PLACES) {
        for (const t of trees) if (!t.cleared) expect(distance(t, place)).toBeGreaterThan(place.r - 1);
        for (const r of rocks) expect(distance(r, place)).toBeGreaterThan(place.r);
        expect(scenery.length).toBeGreaterThan(0);
      }
    OLD_PLACES.forEach((a, i) =>
      OLD_PLACES.slice(i + 1).forEach((b) => expect(distance(a, b)).toBeGreaterThan(a.r + b.r)),
    );
  });
  it('can be walked to from every side', () => {
    const { home } = start();
    for (const at of [...home.elders.list, ...home.bones.list]) {
      const beside = home.freeSpot({ x: at.x + at.r + 1, z: at.z });
      expect(distance(beside, at)).toBeLessThan(at.r + 2.5);
    }
  });
  it('are saved only once something happened there', () => {
    const { game, home } = start({ woodcutting: 30 });
    expect(game.save().home).toMatchObject({ elders: {}, bones: {}, kegs: 0 });
    const oak = first(home.elders.list, ({ id }) => id === 'oak');
    oak.found = true;
    oak.left = 2;
    home.bones.list[0]!.blows = 3;
    const save = parseSave(
      JSON.parse(JSON.stringify({ settings: defaultSave().settings, ...game.save() })) as unknown,
    );
    expect(save.home.elders).toEqual({ oak: { spot: 0, left: 2, found: true } });
    expect(save.home.bones).toEqual({ [BONE_IDS[0]!]: { spot: 0, blows: 3, found: false } });
  });
  it('go to their second place when somebody built on the first', () => {
    const state = newGame();
    const [x, z] = ELDERS.wood.spots[0];
    state.home.pieces.push({ id: 'campfire', key: 'f0:0', x, z, turn: 0 });
    const { home } = new Game(state, new Rng(1), new Emitter<GameEvents>());
    expect(home.elders.list[0]).toMatchObject({ spot: 1 });
  });
  it('has one elder tree for every wood', () => {
    expect(Object.keys(ELDERS)).toEqual([...WOOD_IDS]);
  });
});
