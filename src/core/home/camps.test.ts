import { describe, expect, it } from 'vitest';
import { CAMPFIRE, PIECES, type PieceId } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { newHelper } from './helpers';
import { CAMP } from './island';
import { homeLayout } from './layout';
import { PLAYER, type Piece } from './pieces';

type Plan = readonly [PieceId, number, number, number];
const WALLS: readonly Plan[] = [
  ['wall', -3, -4, 0],
  ['wall', -1, -4, 0],
  ['wall', -3, 0, 0],
  ['door', -1, 0, 0],
  ['wall', -4, -3, 1],
  ['wall', -4, -1, 1],
  ['wall', 0, -3, 1],
  ['wall', 0, -1, 1],
];
const HOUSE: readonly Plan[] = [...WALLS, ['bed', -3, -3, 0]];
/** Open ground in the vale, well away from every fire. */
const AWAY = { x: 40, z: 0 };
const spotOf = ([id, x, z, turn]: Plan, off: Vec2 = { x: 0, z: 0 }) =>
  snap(PIECES[id].kind, x + off.x, z + off.z, turn);
const standing = (plans: readonly Plan[], off?: Vec2): Piece[] =>
  plans.map((plan) => ({
    id: plan[0],
    ...spotOf(plan, off),
    ...(plan[0] === 'bed' ? { owner: PLAYER } : {}),
  }));

function start(change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  // Without trees and rocks, only the campfires decide.
  const { trees, rocks } = homeLayout();
  state.home.felled = trees.map((_, i) => i);
  state.home.mined = rocks.map((_, i) => i);
  change(state);
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(1), events);
  const { home } = game;
  home.playing = true;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) game.step(1 / 60);
  };
  const why = (id: PieceId, x: number, z: number) => home.problemWith(id, snap(PIECES[id].kind, x, z, 0));
  const build = (plans: readonly Plan[], off?: Vec2) => {
    for (const plan of plans) {
      Object.assign(game.player.stock.chest, { wood: 20, stone: 20 });
      const at = spotOf(plan, off);
      expect(home.problemWith(plan[0], at), `${plan[0]} at ${at.key}`).toBe('');
      expect(home.build(plan[0], at)).toBe(true);
    }
    run(1.5);
  };
  const seen = <K extends keyof GameEvents>(type: K) => {
    const list: GameEvents[K][] = [];
    events.on(type, (e) => void list.push(e));
    return list;
  };
  return { game, home, run, why, build, seen };
}
const FIRE: Plan = ['campfire', 1, 1, 0];

describe('a campfire', () => {
  it('allows a house first, and everything once the bed of the player is in it', () => {
    const { why, build } = start((s) => (s.player.stock.hasChest = true));
    expect(why('wall', 1, 0)).toBe('');
    expect(why('anvil', 1, 1)).toMatch(/First a house/);
    build(WALLS);
    expect(why('anvil', 1, 1)).toMatch(/First a house/);
    build([['bed', -3, -3, 0]]);
    expect(why('anvil', 1, 1)).toBe('');
    expect(why('anvil', AWAY.x, AWAY.z)).toMatch(/Too far/);
    // Trees grow anywhere.
    expect(why('seed', AWAY.x, AWAY.z)).toBe('');
  });

  it('gets more ground with every item', () => {
    const { game, home, build } = start((s) => (s.player.stock.hasChest = true));
    const before = home.camps.nearest(CAMP).radius;
    expect(before).toBe(CAMPFIRE.radius);
    build(HOUSE);
    expect(home.camps.nearest(CAMP).radius).toBeCloseTo(before + HOUSE.length * CAMPFIRE.perItem);
    game.player.stock.chest.wood = 0;
    expect(home.takePiece(home.pieces.list[0]!)).toBe('');
    expect(home.camps.nearest(CAMP).radius).toBeCloseTo(before + (HOUSE.length - 1) * CAMPFIRE.perItem);
  });

  it('can be built by the player, away from other camps, and starts a camp of its own', () => {
    const { home, why, build, seen } = start((s) => {
      s.player.stock.hasChest = true;
      s.home.pieces = [...standing(HOUSE), { id: 'chest', ...snap('thing', 1, 1, 0) }];
    });
    const opened = seen('campOpened');
    expect(home.camps.used).toHaveLength(1);
    expect(why('campfire', 5, -3)).toMatch(/another campfire/);
    build([FIRE], AWAY);
    const camp = home.camps.at(AWAY)!;
    expect(camp).toMatchObject({ open: false, bed: null, chest: null });
    expect(home.camps.used).toEqual([home.camps.list[0], camp]);
    expect(why('barrel', AWAY.x - 5, AWAY.z + 3)).toMatch(/First a house/);
    build(HOUSE, AWAY);
    expect(opened).toHaveLength(1);
    expect(home.camps.at(AWAY)).toMatchObject({ open: true, bed: { owner: PLAYER } });
    expect(home.pieces.ownBeds).toHaveLength(2);
    expect(home.helpers).toHaveLength(0);
    // One chest for each camp, with the same storage.
    expect(why('chest', 3, 1)).toMatch(/One chest/);
    build([['chest', 3, -1, 0]], AWAY);
    expect(home.takePiece(home.camps.at(AWAY)!.chest!)).toBe('');

    const fire = home.pieces.list.find((p) => p.id === 'campfire')!;
    expect(home.takePiece(fire)).toMatch(/built around/);
    home.hero.place({ x: AWAY.x + 2.5, z: AWAY.z + 1 });
    expect(home.kitchen.atFire).toBe(true);
    expect(home.ownBed).toBe(home.camps.at(AWAY)!.bed);
  });

  it('keeps the first bed for the player, also when beds are moved', () => {
    const { home, build } = start((s) => {
      s.player.stock.hasChest = true;
      s.home.pieces = standing([...HOUSE, ['chest', 1, 1, 0]]);
    });
    build([['bed', 3, -3, 0]]);
    build([FIRE], AWAY);
    const [own, spare] = home.pieces.list.filter((p) => p.id === 'bed');
    expect([own!.owner, spare!.owner]).toEqual([PLAYER, undefined]);
    const there = snap('thing', AWAY.x - 3, AWAY.z - 3, 0);
    expect(home.problemWith('bed', there, spare)).toMatch(/is yours/);
    expect(home.problemWith('bed', there, own)).toBe('');
    build([['bed', -3, -3, 0]], AWAY);
    expect(home.problemWith('bed', snap('thing', AWAY.x - 1, AWAY.z - 1, 0), own)).toMatch(/already have/);
  });

  it('advises a chest with the first bed for a helper, unless there is one', () => {
    const advice = (chest: readonly Plan[]) => {
      const { build, seen } = start((s) => {
        s.player.stock.hasChest = true;
        s.home.pieces = standing([...HOUSE, ...chest]);
      });
      const advised = seen('chestAdvised');
      build([['bed', 3, -3, 0]]);
      build([['bed', 5, -3, 0]]);
      return advised.length;
    };
    expect(advice([])).toBe(1);
    expect(advice([['chest', 1, 1, 0]])).toBe(0);
  });
});

describe('build mode', () => {
  it('knows for every place whether the piece fits', () => {
    const { home } = start((s) => (s.home.pieces = standing(HOUSE)));
    home.openBuilder();
    const { builder } = home;
    builder.choose('barrel');
    expect(builder.footing(3, 1)).toBe('free');
    expect(builder.footing(-3, -3)).toBe('taken');
    expect(builder.footing(41, 1)).toBe('outside');
    expect(builder.footing(-5, 5)).toBe('blocked');
    builder.choose('fence');
    expect(builder.footing(-3, 0)).toBe('taken');
    expect(builder.footing(3, 0)).toBe('free');
    expect(builder.footing(-5, 6)).toBe('blocked');
    // Whatever it says is what the button says.
    for (let x = -24; x < 24; x++)
      for (let z = -24; z < 24; z++) {
        if ((x % 2 !== 0) === (z % 2 !== 0)) continue;
        const problem = home.problemWith('fence', snap('edge', x, z, z % 2 ? 1 : 0));
        expect(builder.footing(x, z) === 'free', `${x},${z}`).toBe(!problem);
      }
  });

  it('starts with a campfire in the wild, and with walls beside a new one', () => {
    const { home, build } = start((s) => {
      s.home.pieces = standing(HOUSE);
      s.player.stock.hasChest = true;
    });
    home.hero.place(AWAY);
    home.openBuilder();
    expect(home.builder.id).toBe('campfire');
    home.builder.close();
    build([FIRE], AWAY);
    home.openBuilder();
    expect(home.builder.id).toBe('wall');
  });
});

describe('opening the game again', () => {
  it('keeps what could not be placed in its room any more', () => {
    const { home, game } = start((s) => {
      s.home.pieces = [...standing(HOUSE), { id: 'stool', ...snap(PIECES.stool.kind, -1, -1, 0) }];
    });
    const before = home.pieces.list.length;
    // As when the wall between two bedrooms is taken down.
    const second = { id: 'bed', ...snap(PIECES.bed.kind, -1, -3, 0) } as const;
    expect(home.problemOnSite('bed', second)).toBe('One bed for each house');
    home.pieces.add({ ...second });
    const again = new Game(game.save(), new Rng(1), new Emitter<GameEvents>()).home.pieces.list;
    expect(again).toHaveLength(before + 1);
  });
  it('gives the player a free bed right after their own was taken down', () => {
    const { home } = start((s) => {
      const spare = standing(HOUSE, { x: 0, z: 8 });
      for (const piece of spare) delete piece.owner;
      s.home.pieces = [...standing(HOUSE), ...spare];
    });
    const [first, other] = home.pieces.ownBeds;
    expect(other).toBeUndefined();
    expect(home.takePiece(first!)).toBe('');
    expect(home.pieces.ownBeds).toHaveLength(1);
  });
});

describe('a home from before campfires', () => {
  /** A house far from every fire, one for a helper beside it, and a chest at the old camp. */
  const old = (s: GameState) => {
    s.player.stock.hasChest = true;
    s.home.needsCamps = true;
    s.home.helpers = [newHelper('fern')];
    const theirs = standing(HOUSE, { x: AWAY.x + 8, z: AWAY.z });
    for (const p of theirs) if (p.id === 'bed') p.owner = 1;
    s.home.pieces = [
      ...standing(HOUSE, AWAY),
      ...theirs,
      { id: 'chest', ...snap('thing', 1, 1, 0) },
      { id: 'anvil', ...snap('thing', AWAY.x, AWAY.z - 30, 0) },
    ];
  };
  it('keeps everything, and gets a campfire and a chest where they are missing', () => {
    const { game, home, why } = start(old);
    const before = HOUSE.length * 2 + 2;
    expect(home.pieces.list).toHaveLength(before + 2);
    const fire = home.pieces.list.find((p) => p.id === 'campfire')!;
    expect(distance(fire, AWAY)).toBeLessThan(CAMPFIRE.radius);
    expect(home.camps.at(AWAY)!.open).toBe(true);
    expect(why('barrel', AWAY.x - 7, AWAY.z - 1)).toBe('');
    expect(home.helpers[0]!.whyNot('wood')).not.toBe('noChest');
    expect(home.pieces.list.some((p) => p.id === 'anvil')).toBe(true);
    expect(game.save().home.needsCamps).toBeUndefined();
  });
});
