import { describe, expect, it } from 'vitest';
import {
  BOOST_IDS,
  type BoostId,
  entries,
  ARMOUR_SLOTS,
  GEAR_IDS,
  itemOf,
  gearInfo,
  GOOD_IDS,
  ISLE_IDS,
  PIECE_IDS,
  PIECES,
  pieceInfo,
  QUEST_IDS,
  regionInfo,
  SKILL_IDS,
  SMELT,
  TIER,
  timberOf,
  UNLOCKS,
  unlocksOf,
  WEAPONS,
  WEAPON_IDS,
  type WeaponId,
  type PieceId,
  type SkillId,
  type Tier,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import type { Vec2 } from '../math';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { stateOf, styleOf } from '../rules/houses';
import { xpAfter } from '../rules/skills';
import { offerBoosts } from '../rules/rooms';
import type { Foe } from '../dungeon/foe';
import { middleOf } from '../dungeon/plan';
import { DungeonRun } from '../dungeon/dungeon';
import { homeLayout, isleFire, isleLayout } from './layout';
import { PLAYER, type Piece } from './pieces';
import { yieldOf, type Rock, type Tree } from './plants';
import { outerAt } from './sea';
import { wearing } from '../rules/items';
import { hammer } from './testPilot';

const DT = 1 / 60;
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
const standing = (off: Vec2 = { x: 0, z: 0 }): Piece[] =>
  HOUSE.map(([id, x, z, turn]) => ({
    id,
    ...snap(PIECES[id].kind, x + off.x, z + off.z, turn),
    ...(id === 'bed' ? { owner: PLAYER } : {}),
  }));

/** The XP of someone who just got to a level. */
function xpFor(level: number): number {
  let xp = 0;
  for (let l = 1; l < level; l++) xp += xpAfter(l);
  return xp;
}
const skilled = (state: GameState, levels: Partial<Record<SkillId, number>>) => {
  for (const id of SKILL_IDS) state.player.xp[id] = xpFor(levels[id] ?? 1);
};

function start(change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  const { trees, rocks } = homeLayout();
  state.home.felled = trees.map((_, i) => i);
  state.home.mined = rocks.map((_, i) => i);
  state.player.items = wearing({ axe: 4, pick: 4, sword: 4, suit: 4 });
  state.player.quests.done = QUEST_IDS.filter((id) => id !== 'gold');
  state.player.quests.pinned = 'gold';
  state.player.stock.hasChest = true;
  state.home.pieces = standing();
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(1), events);
  const { home, player } = game;
  home.playing = true;
  const run = (seconds: number, done?: () => boolean) => {
    for (let t = 0; t < seconds && !done?.(); t += DT) game.step(DT);
  };
  const count = <K extends keyof GameEvents>(type: K) => {
    const seen: GameEvents[K][] = [];
    events.on(type, (e) => void seen.push(e));
    return seen;
  };
  const at = (id: PieceId, x: number, z: number, turn = 0) => snap(PIECES[id].kind, x, z, turn);
  return { game, home, player, run, count, at };
}

describe('what skills open', () => {
  // A new material opens every ten levels. Smaller things may come in between.
  it('never lets a skill go ten levels without something', () => {
    for (const skill of SKILL_IDS) {
      // Every level of a weapon hits harder, which is enough.
      if (Object.values(WEAPONS).some((weapon) => weapon.skill === skill)) continue;
      const levels = unlocksOf(skill).map(({ level }) => level);
      expect(levels.length, skill).toBeGreaterThanOrEqual(3);
      expect(levels).toEqual([...levels].sort((a, b) => a - b));
      let before = 1;
      for (const level of levels) {
        expect(level - before, `${skill} up to ${level}`).toBeLessThanOrEqual(10);
        before = level;
      }
    }
  });
  it('never closes what a first home is made of', () => {
    const old = 'wall door floor fence bed chest furnace anvil light stool table barrel rug plant';
    for (const id of old.split(' ') as PieceId[]) {
      expect(pieceInfo(id).needs, id).toBeUndefined();
      const cost = Object.keys(pieceInfo(id).cost);
      expect(
        cost.every((good) => ['wood', 'stone'].includes(good)),
        id,
      ).toBe(true);
    }
    for (const id of GEAR_IDS) expect(gearInfo(id).tiers[TIER.copper]?.level).toBeUndefined();
  });
  it('lists every piece with a level, and one line for each style of house', () => {
    const listed = new Set(UNLOCKS.flatMap((u) => (u.type === 'piece' ? [u.id] : [])));
    for (const id of PIECE_IDS) {
      const { needs, role } = pieceInfo(id);
      if (needs && !role) expect(listed, id).toContain(id);
    }
    expect(listed).toContain('wallIce');
    expect(listed).not.toContain('doorIce');
  });
  it('follows from the XP, so an old save has what its skills earned', () => {
    const novice = start((s) => skilled(s, { mining: 7 }));
    const master = start((s) => skilled(s, { mining: 8 }));
    for (const { player } of [novice, master]) Object.assign(player.stock.chest, { stone: 20, wood: 5 });
    const spot = novice.at('wallStone', -3, 2);
    expect(novice.home.lockOn('wallStone')).toBe('Opens at mining level 8');
    expect(novice.home.build('wallStone', spot)).toBe(false);
    expect(master.home.lockOn('wallStone')).toBe('');
    expect(master.home.build('wallStone', spot)).toBe(true);
  });
  it('shows a locked piece in build mode, and says what opens it', () => {
    const { home, player } = start((s) => skilled(s, {}));
    Object.assign(player.stock.chest, { stone: 20 });
    home.openBuilder();
    home.builder.choose('wallStone');
    expect(home.builder.problem).toBe('Opens at mining level 8');
    home.builder.confirm();
    expect(player.stock.count('stone')).toBe(20);
  });
  it('offers new boosts to better fighters', () => {
    const seen = (level: number, weapons: readonly WeaponId[] = WEAPON_IDS) => {
      const rng = new Rng(4);
      return new Set(Array.from({ length: 80 }, () => offerBoosts(rng, [], level, weapons)).flat());
    };
    expect(seen(1)).not.toContain('guard');
    expect(seen(4)).toContain('guard');
    expect(seen(16).size).toBe(BOOST_IDS.length);
    // Nobody gets twin arrows without a bow.
    for (const id of ['twin', 'surge', 'hands'] as const) expect(seen(16, ['sword'])).not.toContain(id);
    expect(seen(16, ['sword', 'bow'])).toContain('hands');
  });
});

describe('the materials of the far islands', () => {
  it('lie on islands where saves still count the same trees', () => {
    const sum = (list: readonly { x: number; z: number }[]) =>
      list.reduce((all, { x, z }) => (all * 31 + Math.round(x * 100) * 7 + Math.round(z * 100)) % 1e9, 0);
    // A changed number here means that trees come back or disappear in the saves of players.
    // The islands grew later, and what came with that is at the end of each list.
    const old = { golden: 154, frost: 308, blossom: 277 } as const;
    const first = (id: (typeof ISLE_IDS)[number]) => [id, sum(isleLayout(id).trees.slice(0, old[id]))];
    expect(ISLE_IDS.map(first)).toEqual([
      ['golden', -171036877],
      ['frost', -943096458],
      ['blossom', 275560463],
    ]);
    const kinds = (id: (typeof ISLE_IDS)[number]) => new Set(isleLayout(id).rocks.map((r) => r.kind));
    expect(kinds('golden')).toEqual(new Set(['gold', 'stone', 'iron']));
    expect(kinds('frost')).toEqual(new Set(['crystal', 'stone', 'ore']));
  });
  it('are enough for everything there is to forge, and more', () => {
    const needed: Partial<Record<string, number>> = {};
    for (const id of GEAR_IDS)
      for (const tier of [TIER.steel, TIER.froststeel] as const)
        for (const [good, n] of entries(gearInfo(id).tiers[tier]!.cost))
          needed[good] = (needed[good] ?? 0) + n;
    const { home } = start((s) => void (s.home.mined = []));
    const there = (kind: string) =>
      home.plants.list.reduce(
        (all, p) => all + (p.type === 'rock' && p.kind === kind ? p.whole * yieldOf(p, TIER.iron) : 0),
        0,
      );
    const steel = needed.steelbar! + needed.froststeelbar! * SMELT.froststeel.needs.steelbar;
    expect(there('iron')).toBeGreaterThan(3 * steel * SMELT.steel.needs.iron);
    expect(there('crystal')).toBeGreaterThan(needed.froststeelbar! * SMELT.froststeel.needs.crystal);
    // Gold is for beautiful things.
    expect(needed.goldbar).toBeUndefined();
  });

  /** On the far island beside one of its trees or rocks. */
  const beside = (kind: 'gold' | 'crystal' | 'blossom', change?: (s: GameState) => void) => {
    const world = start(change);
    const { home } = world;
    const plant = home.plants.list.find((p): p is Tree | Rock =>
      kind === 'blossom'
        ? p.type === 'tree' && timberOf(p.kind).gives === kind
        : p.type === 'rock' && p.kind === kind,
    )!;
    home.hero.place({ x: plant.x + plant.r + 0.6, z: plant.z }, -Math.PI / 2);
    home.input.amount = 0.01;
    home.input.heading = -Math.PI / 2;
    world.run(0.05);
    home.input.amount = 0;
    return { ...world, plant };
  };
  it('takes a level, and then the pickaxe or axe of the island before', () => {
    const cases = [
      ['gold', { pick: 3 }, { pick: 4 }, 'needs-better-pickaxe'],
      ['crystal', { pick: 4 }, { pick: 5 }, 'needs-better-pickaxe'],
      ['blossom', { axe: 3 }, { axe: 4 }, 'needs-better-axe'],
    ] as const;
    for (const [kind, before, after, hint] of cases) {
      const skill = kind === 'blossom' ? 'woodcutting' : 'mining';
      const level = { gold: 30, crystal: 40, blossom: 40 }[kind];
      const novice = beside(kind, (s) => {
        skilled(s, { [skill]: level - 1 });
        Object.assign(s.player.items.worn, wearing(after).worn);
      });
      const told = novice.count('hint');
      novice.run(4);
      expect(told[0], kind).toMatchObject({ id: 'needs-level', good: kind, needs: { skill, level } });
      expect(novice.home.plants.has(novice.plant)).toBe(true);

      const poor = beside(kind, (s) => {
        skilled(s, { [skill]: level });
        Object.assign(s.player.items.worn, wearing(before).worn);
      });
      const hints = poor.count('hint');
      poor.run(4);
      expect(hints[0], kind).toMatchObject({ id: hint });
      expect(poor.home.plants.has(poor.plant)).toBe(true);

      const rich = beside(kind, (s) => {
        skilled(s, { [skill]: level });
        Object.assign(s.player.items.worn, wearing(after).worn);
      });
      rich.run(40, () => rich.player.stock.count(kind) > 0);
      expect(rich.player.stock.count(kind), kind).toBeGreaterThan(0);
      expect(rich.player.quests.did(kind)).toBe(true);
    }
  });
  it('never run out: a seed grows into a tree of the island, and the sea brings the rest', () => {
    const { home, player } = start((s) => {
      s.player.quests.counts = { gold: 1 };
      s.player.stock.seeds = 1;
    });
    const fire = isleFire('blossom');
    const seedling = home.plants.plant({ x: fire.x + 3, z: fire.z }, new Rng(1));
    expect(timberOf(seedling.kind).gives).toBe('blossom');
    expect(timberOf(home.plants.plant({ x: 4, z: 4 }, new Rng(1)).kind).gives).toBe('wood');

    home.hero.place(isleFire('golden'));
    expect(home.drops.washAshore('golden')).toBe(regionInfo('golden').tide!.n);
    const lying = home.loose.filter((l) => l.what === 'gold');
    expect(lying.every((l) => outerAt(l) === 'golden')).toBe(true);
    // Someone who never picks it up does not get a beach full of it.
    for (let i = 0; i < 6; i++) home.drops.washAshore('golden');
    expect(home.loose.filter((l) => l.what === 'gold')).toHaveLength(6);
    // And nobody finds what they do not know yet.
    expect(player.quests.did('crystal')).toBe(false);
    expect(home.drops.washAshore('frost')).toBe(0);
  });
  it('washes up in the morning after a night in a bed on the island', () => {
    const fire = isleFire('golden');
    const off = { x: Math.round(fire.x / 2) * 2 + 6, z: Math.round(fire.z / 2) * 2 + 6 };
    const { home, run, count } = start((s) => {
      s.home.pieces = standing(off);
      s.player.quests.counts = { gold: 1, bed: 1 };
    });
    const mornings = count('morning');
    home.hero.place({ x: off.x - 1.5, z: off.z - 2 });
    home.night.sleep();
    run(20, () => mornings.length > 0);
    expect(mornings[0]).toMatchObject({ washedUp: 3 });
  });
});

describe('steel and froststeel gear', () => {
  const smith = (level: number, tier: Tier) =>
    start((s) => {
      skilled(s, { smithing: level, carrying: 30 });
      s.player.items = wearing({ axe: tier, pick: tier, hoe: tier, sword: tier, suit: tier });
      s.player.stock.chest = Object.fromEntries(GOOD_IDS.map((id) => [id, 20]));
      s.home.pieces.push({ id: 'anvil', ...snap('thing', 3, -3, 0) });
    });
  it('opens with smithing, and shows its price before', () => {
    const { home } = smith(29, TIER.iron);
    expect(home.smithy.nextFor('pick')).toMatchObject({
      id: 'pick5',
      locks: [{ skill: 'smithing', level: 30 }],
      isOpen: false,
    });
    expect(home.smithy.forge('pick5')).toBe(false);
    expect(smith(30, TIER.iron).home.smithy.nextFor('pick')).toMatchObject({ isOpen: true });
  });
  it('is forged, counts for its quest, and there is nothing after starmetal', () => {
    for (const [tier, deed] of [
      [TIER.iron, 'forge:steel'],
      [TIER.steel, 'forge:froststeel'],
      [TIER.froststeel, 'forge:embersteel'],
      [TIER.embersteel, 'forge:starmetal'],
    ] as const) {
      const { home, player, run } = smith(65, tier);
      const { hearts } = player;
      const power = player.powerOf('sword');
      const next = (tier + 1) as Tier;
      for (const slot of [...GEAR_IDS, ...ARMOUR_SLOTS]) {
        for (const id of GOOD_IDS) player.stock.chest[id] = 20;
        expect(home.smithy.forge(itemOf(slot, next)!.id), slot).toBe(true);
        hammer(home, run);
        run(3);
      }
      expect(player.items.suit?.id).toBe(`metal${next}`);
      // What was worn before is still there.
      expect(player.items.bag).toHaveLength(9);
      expect(player.hearts).toBeGreaterThan(hearts);
      expect(player.powerOf('sword')).toBeGreaterThan(power);
      expect(player.quests.did(deed)).toBe(true);
      if (tier === TIER.embersteel) expect(home.smithy.nextFor('axe')).toBeNull();
    }
  });
});

describe('house styles', () => {
  const builder = () =>
    start((s) => {
      skilled(s, { mining: 40 });
      s.player.stock.chest = { stone: 20, wood: 5, crystal: 20 };
    });
  it('take the place of an old wall, give its wood back, and leave the house a house', () => {
    const { home, player, count } = builder();
    const rooms = home.pieces.rooms.length;
    const closed = count('roomClosed');
    const { length } = home.pieces.list;
    expect(home.build('wallStone', snap('edge', -3, -4, 0))).toBe(true);
    expect(home.pieces.list).toHaveLength(length);
    expect(home.pieces.at('e-3,-4')!.id).toBe('wallStone');
    expect([player.stock.count('stone'), player.stock.count('wood')]).toEqual([17, 7]);
    expect(home.build('doorIce', snap('edge', -1, 0, 0))).toBe(true);
    expect(home.pieces.rooms).toHaveLength(rooms);
    expect(stateOf(home.pieces.rooms[0]!, home.pieces.list)).toBe('house');
    expect(home.isHoused).toBe(true);
    expect(closed).toHaveLength(0);
    // A wall never takes the place of a doorway, and nothing changes into itself.
    expect(home.problemWith('wallStone', snap('edge', -1, 0, 0))).toBe('Already built here');
    expect(home.problemWith('wallStone', snap('edge', -3, -4, 0))).toBe('Already built here');
  });
  it('give the house their roof once most walls have them', () => {
    const { home } = builder();
    const roof = () => styleOf(home.pieces.rooms[0]!, home.pieces.list);
    expect(roof()).toBe('timber');
    const walls = home.pieces.list.filter((p) => p.id === 'wall');
    walls.slice(0, 4).forEach((p) => home.build('wallStone', { ...p }));
    expect(roof()).toBe('timber');
    home.build('wallStone', { ...walls[4]! });
    expect(roof()).toBe('stone');
  });
  it('lay what has no room on the ground', () => {
    const { home, player } = builder();
    player.stock.chest.wood = 20;
    expect(player.stock.isFull('wood')).toBe(true);
    home.build('wallStone', snap('edge', -3, -4, 0));
    expect(home.loose.filter((l) => l.what === 'wood')).toHaveLength(2);
  });
  it('go round the house by themselves, one tap at a time', () => {
    const { home, player } = builder();
    player.stock.upgrades.stone = 2;
    player.stock.chest.stone = 60;
    home.openBuilder();
    home.builder.choose('wallStone');
    // A tap on a wall aims at it instead of picking it up.
    home.builder.tap({ x: -3, z: -4 });
    expect(home.builder.moving).toBeNull();
    for (let i = 0; i < 7; i++) {
      expect(home.builder.problem, `wall ${i}`).toBe('');
      home.builder.confirm();
    }
    const left = home.pieces.list.filter((p) => p.id === 'wall');
    expect(left).toHaveLength(0);
    expect(home.pieces.list.filter((p) => p.id === 'wallStone')).toHaveLength(7);
  });
  it('do not disappear under something that is moved', () => {
    const { home } = builder();
    home.build('wallStone', snap('edge', 3, -4, 0));
    const moving = home.pieces.at('e3,-4')!;
    expect(home.problemWith('wallStone', snap('edge', -3, -4, 0), moving)).toBe('Already built here');
  });
});

describe('what better fighters choose', () => {
  type Inside = {
    hurt(): void;
    kill(foe: Foe, weapon: 'sword' | 'bow'): void;
    land(foe: Foe, perfect: boolean): void;
  };
  const trip = (...boosts: BoostId[]) => {
    const { game, player } = start();
    const events = new Emitter<GameEvents>();
    const wild = new DungeonRun({ player, events, rng: new Rng(3) }, 'cellar');
    wild.boosts.push(...boosts);
    for (const room of [0, 1]) wild.done.add(room);
    const enough = () => wild.foes.some((f) => f.ready);
    // The stairs and the first puzzle are empty, and the first foes wait behind the door after them.
    for (let t = 0; t < 20 && !enough(); t += DT) {
      wild.hero.place(middleOf(wild.plan.rooms[2]!));
      wild.step(DT);
    }
    return { game, wild, inside: wild as unknown as Inside, foe: wild.foes.find((f) => f.ready)! };
  };
  it('a shield takes the first blow in a room, and only that one', () => {
    const { wild, inside } = trip('guard');
    const { hearts } = wild;
    inside.hurt();
    expect(wild.hearts).toBe(hearts);
    wild.safe = 0;
    inside.hurt();
    expect(wild.hearts).toBe(hearts - 1);
  });
  it('fury makes perfect hits in a row harder, up to a limit', () => {
    const damage = (combo: number, ...boosts: BoostId[]) => {
      const { wild, inside, foe } = trip(...boosts);
      foe.health = 1000;
      wild.combo = combo;
      inside.land(foe, true);
      return 1000 - foe.health;
    };
    const plain = damage(0);
    expect(damage(3)).toBeCloseTo(plain);
    expect(damage(1, 'fury')).toBeCloseTo(plain * 1.4);
    expect(damage(50, 'fury')).toBeCloseTo(plain * 2);
  });
  it('the tenth foe gives a heart back, and a cold blade slows foes', () => {
    const { wild, inside, foe } = trip('thief', 'frost');
    foe.health = 1000;
    inside.land(foe, false);
    expect(foe.cold).toBe(true);
    wild.hearts = 2;
    wild.kills = 9;
    inside.kill(foe, 'sword');
    expect(wild.hearts).toBe(3);
  });
});
