import { describe, expect, it } from 'vitest';
import {
  cardOf,
  LATER_ON_PAGE,
  MASTERY,
  QUEST_IDS,
  PAGE_IDS,
  PAGE_SIZE,
  PAGES,
  pageOf,
  PIECE_IDS,
  PIECES,
  SHELF_IDS,
  SHELVES,
  shelfOf,
  STYLED,
  type Feat,
  type PieceId,
} from '../data';
import { Game, newGame, type GameState } from '../game';
import { Rng } from '../rng';
import { inRoom, snap } from '../rules/grid';
import { xpAfter } from '../rules/skills';
import { homeLayout } from './layout';
import { PLAYER } from './pieces';

const HOUSE = [
  ['wall', -3, -4, 0],
  ['wall', -1, -4, 0],
  ['wall', -3, 0, 0],
  ['door', -1, 0, 0],
  ['wall', -4, -3, 1],
  ['wall', -4, -1, 1],
  ['wall', 0, -3, 1],
  ['wall', 0, -1, 1],
  ['bed', -3, -3, 0],
] as const;

/** The XP of someone who just got to a level. */
function xpFor(level: number): number {
  let xp = 0;
  for (let l = 1; l < level; l++) xp += xpAfter(l);
  return xp;
}
/** A home after the first night, with a house and a full chest. */
function start(change: (state: GameState) => void = () => {}) {
  const state = newGame();
  const { trees, rocks } = homeLayout();
  state.home.felled = trees.map((_, i) => i);
  state.home.mined = rocks.map((_, i) => i);
  state.player.quests = { counts: {}, done: QUEST_IDS.filter((id) => id !== 'gold'), pinned: 'gold' };
  state.player.stock = { ...state.player.stock, hasChest: true, chest: { wood: 20, stone: 20 } };
  state.home.pieces = HOUSE.map(([id, x, z, turn]) => ({
    id,
    ...snap(PIECES[id].kind, x, z, turn),
    ...(id === 'bed' ? { owner: PLAYER } : {}),
  }));
  change(state);
  const game = new Game(state, new Rng(2));
  game.home.play();
  game.home.openBuilder();
  const { builder } = game.home;
  return { game, home: game.home, player: game.player, builder, menu: builder.menu };
}
const miner = (level: number) => (s: GameState) => void (s.player.xp.mining = xpFor(level));

describe('the pages of the build menu', () => {
  it('have every piece on one card, with styles and kinds of trees as a choice on it', () => {
    const cards: PieceId[] = PAGE_IDS.flatMap((page) => [...PAGES[page].ids]);
    expect(new Set(cards).size).toBe(cards.length);
    expect([...cards].sort()).toEqual(PIECE_IDS.filter((id) => cardOf(id) === id).sort());
    expect(['seedOak', 'seedWillow', 'seedAmberwood'].map((id) => cardOf(id as PieceId))).toEqual(
      Array(3).fill('seed'),
    );
    expect(STYLED.map(cardOf).every((card) => pageOf(card) === 'house')).toBe(true);
  });
  it('fit on the screen, so that nobody has to scroll', () => {
    for (const page of PAGE_IDS) expect(PAGES[page].ids.length, page).toBeLessThanOrEqual(PAGE_SIZE);
  });
  it('each belong to one tab', () => {
    expect(SHELF_IDS.flatMap((shelf) => [...SHELVES[shelf].pages]).sort()).toEqual([...PAGE_IDS].sort());
    expect(shelfOf('decor')).toBe('furniture');
  });
  it('show what is open first, and only a few things that open later, the closest first', () => {
    const { menu } = start((s) => void (s.player.xp.building = xpFor(3)));
    const { open, later } = menu.page('decor');
    expect(open).toEqual(['plant', 'banner']);
    expect(later).toHaveLength(LATER_ON_PAGE);
    expect(later[0]).toBe('trophy');
    expect(menu.page('lights').open).toContain('candles');
  });
});

describe('the banners of masters', () => {
  it('are one card, which opens with whatever skill is mastered first', () => {
    const { menu, player, builder } = start();
    expect(menu.page('glory').open).not.toContain('bannerWoodcutting');
    for (const feat of MASTERY.mining as readonly Feat[])
      if ('deed' in feat) player.reach(feat.deed, feat.of);
      else player.xp.mining = xpFor(feat.level);
    expect(menu.page('glory').open).toContain('bannerWoodcutting');
    builder.pick('bannerWoodcutting');
    expect(builder.id).toBe('bannerMining');
  });
});

describe('the quick places', () => {
  it('start with what a house needs', () => {
    const { menu, builder } = start((s) => void (s.home.pieces = []));
    expect(menu.quick).toEqual(['house', 'wall', 'door', 'floor']);
    expect(menu.hasMore).toBe(true);
    expect(builder.id).toBe('wall');
  });
  it('hold what was built last, and nothing that is still closed', () => {
    const { menu, home, builder } = start();
    home.build('fence', snap('edge', -5, 0, 0));
    home.build('stool', snap('thing', -1, -1, 0));
    builder.close();
    home.openBuilder();
    expect(menu.quick).toEqual(['wall', 'door', 'fence', 'stool']);
  });
  it('keep their order while the player picks, and take in something new at the end', () => {
    const { menu, builder } = start();
    const [a, b, c] = menu.quick;
    builder.pick(b!);
    expect(menu.quick.slice(0, 3)).toEqual([a, b, c]);
    builder.pick('barrel');
    expect(menu.quick).toEqual([a, b, c, 'barrel']);
    builder.pick('rug');
    expect(menu.quick).toEqual([a, b, c, 'rug']);
  });
});

describe('the style of a house', () => {
  it('stays the same for walls, doorways and floors', () => {
    const { builder } = start(miner(8));
    builder.choose('wallStone');
    builder.pick('door');
    expect(builder.id).toBe('doorStone');
    builder.pick('barrel');
    builder.pick('floor');
    expect(builder.id).toBe('floorStone');
    builder.choose('floor');
    builder.pick('wall');
    expect(builder.id).toBe('wall');
  });
  it('is not taken over from one that is still closed', () => {
    const { builder } = start(miner(4));
    builder.choose('floorStone');
    builder.pick('wall');
    expect(builder.id).toBe('wall');
    builder.choose('wallIce');
    expect(builder.problem).toBe('Opens at mining level 40');
    builder.pick('floor');
    expect(builder.id).toBe('floorStone');
  });
  it('offers what is open and the next one', () => {
    const { menu } = start(miner(8));
    expect(menu.stylesOf('wall')).toEqual(['wall', 'wallOak', 'wallStone']);
    expect(menu.stylesOf('barrel')).toEqual([]);
  });
  it('goes on with what the house was built of last', () => {
    const { builder } = start((s) => {
      miner(8)(s);
      s.home.pieces.push({ id: 'wallStone', ...snap('edge', 3, -4, 0) });
    });
    builder.pick('door');
    expect(builder.id).toBe('doorStone');
  });
});

describe('news in the build menu', () => {
  it('marks what a skill opened until the player looked at that page', () => {
    const { menu, player, game } = start();
    expect(PAGE_IDS.some((page) => menu.hasNews(page))).toBe(false);
    player.gain('mining', xpFor(8));
    expect(menu.isNew('wall')).toBe(true);
    expect(menu.isNew('fence')).toBe(false);
    expect(menu.hasNews('living')).toBe(false);
    menu.seen('living');
    expect(menu.hasNews('house')).toBe(true);
    menu.seen('house');
    expect(menu.hasNews('house')).toBe(false);
    const later = new Game(game.save(), new Rng(1));
    expect(later.home.builder.menu.isNew('wall')).toBe(false);
  });
});

describe('what build mode does with a piece', () => {
  it('starts furniture in the house, until the house has one', () => {
    const { builder, home } = start();
    builder.pick('barrel');
    const [room] = home.pieces.rooms;
    expect(inRoom(room!, builder.spot)).toBe(true);
    expect(builder.problem).toBe('');
    builder.confirm();
    builder.drag(7, 7);
    const { key } = builder.spot;
    builder.pick('barrel');
    expect(builder.spot.key).toBe(key);
  });
  it('builds another one like something that stands there, and leaves the old one alone', () => {
    const { builder, home, player } = start(miner(8));
    home.build('wallStone', snap('edge', 3, -4, 0));
    // With a wall in hand, a tap on another wall would change its style.
    builder.pick('fence');
    builder.tap({ x: 3, z: -4 });
    expect(builder.moving?.id).toBe('wallStone');
    expect(builder.canCopy).toBe(true);
    builder.copy();
    expect(builder.moving).toBeNull();
    expect(builder.id).toBe('wallStone');
    expect(builder.spot).toMatchObject({ x: 5, z: -4, turn: 0 });
    const stone = player.stock.count('stone');
    builder.confirm();
    expect(player.stock.count('stone')).toBe(stone - PIECES.wallStone.cost.stone);
    expect(home.pieces.list.filter(({ id }) => id === 'wallStone')).toHaveLength(2);
  });
  it('knows how many the player can pay for', () => {
    const { menu, player } = start();
    player.stock.seeds = 3;
    expect([menu.enoughFor('wall'), menu.enoughFor('banner'), menu.enoughFor('seed')]).toEqual([10, 0, 3]);
    expect(menu.enoughFor('trophyGrumm')).toBe(Infinity);
  });
});
