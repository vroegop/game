import { describe, expect, it } from 'vitest';
import { BOOK_PAGE_IDS, BOOK_STAGES, bookPage, ENTRY_IDS, entriesOf, stageSize, type EntryId } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { prizeGems } from '../rules/book';
import { snap } from '../rules/grid';
import { wearing } from '../rules/items';

function start(change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  change(state);
  const events = new Emitter<GameEvents>();
  const heard: (keyof GameEvents)[] = [];
  const news: EntryId[] = [];
  events.on('collected', ({ ids }) => news.push(...ids));
  for (const type of ['pageFull', 'bookGrew'] as const) events.on(type, () => heard.push(type));
  const game = new Game(state, new Rng(4), events);
  game.home.collector.catchUp();
  return { game, home: game.home, player: game.player, book: game.player.book, news, heard };
}

describe('The collection book', () => {
  it('has every entry once, and four prizes for more and more of it', () => {
    expect(new Set(ENTRY_IDS).size).toBe(ENTRY_IDS.length);
    const sizes = BOOK_STAGES.map((_, i) => stageSize(i));
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(sizes.at(-1)).toBe(ENTRY_IDS.length);
    for (const page of BOOK_PAGE_IDS) expect(bookPage(page).ids.length, page).toBeGreaterThan(3);
  });

  it('writes down what an older game has without a word', () => {
    const { book, news } = start(({ player }) => {
      player.fish = { carp: { n: 3, best: 40 } };
      player.stock.chest = { wood: 12 };
      player.items = wearing({ axe: 2 });
      player.quests.counts = { 'forge:starmetal': 1 };
    });
    expect(book.has('fish:carp')).toBe(true);
    expect(book.has('materials:wood')).toBe(true);
    // Whoever forged with it has had it, also when nothing is left.
    expect(book.has('materials:starbar')).toBe(true);
    expect(book.has('materials:ironbar')).toBe(false);
    expect([news, [...book.fresh]]).toEqual([[], []]);
  });

  it('leads to the page that is closest to full, and to what is missing there', () => {
    const { book } = start();
    const [first, ...others] = entriesOf('stones');
    book.add(others);
    expect(book.next).toEqual({ page: 'stones', entry: first, left: 1 });
    book.add(ENTRY_IDS);
    expect(book.next).toBeNull();
  });

  it('tells what is new once, marks it until the page was seen, and never forgets it', () => {
    const { home, player, book, news } = start();
    player.stock.keep('jade', 1);
    const stool = { id: 'stool', ...snap('thing', 5, 5, 0) } as const;
    home.pieces.add(stool);
    home.collector.look();
    home.collector.look();
    expect(news).toEqual(expect.arrayContaining(['stones:jade', 'home:stool']));
    expect(new Set(news).size).toBe(news.length);
    expect(book.fresh.has('stones:jade')).toBe(true);
    book.looked('stones');
    expect([book.fresh.has('stones:jade'), book.fresh.has('home:stool')]).toEqual([false, true]);
    home.pieces.remove(stool);
    player.stock.use('jade');
    home.collector.look();
    expect([book.has('stones:jade'), book.has('home:stool')]).toEqual([true, true]);
  });

  it('gives gems and a place on the cabinet for a full page', () => {
    const { home, player, book, heard } = start(({ player }) => {
      const all = entriesOf('stones');
      player.book.found = all.filter((id) => id !== 'stones:jade');
    });
    expect(!home.lockOn('showcase')).toBe(false);
    player.stock.keep('jade', 1);
    home.collector.look();
    expect(heard).toEqual(['pageFull']);
    expect(book.fullPages).toEqual(['stones']);
    expect(!home.lockOn('showcase')).toBe(true);
    const { gems } = player.stock;
    expect([player.takePrize('page:stones'), player.takePrize('page:stones')]).toEqual([true, false]);
    expect(player.stock.gems).toBe(gems + prizeGems('page:stones'));
  });

  it('makes the statue better with every quarter, and gives the cape of the collector for all of it', () => {
    const { home, player, book, heard } = start(({ player }) => {
      player.book.found = ENTRY_IDS.slice(-stageSize(0) + 1);
    });
    expect([book.stage, !home.lockOn('statue')]).toEqual([0, false]);
    player.stock.keep('wood', 1);
    player.fish.carp = { n: 1, best: 20 };
    home.collector.look();
    expect([book.stage, !home.lockOn('statue'), heard.includes('bookGrew')]).toEqual([1, true, true]);
    expect(player.hasCape('collector')).toBe(false);
    book.add(ENTRY_IDS);
    player.countGlory();
    expect([book.stage, book.isComplete, player.hasCape('collector')]).toEqual([4, true, true]);
    expect(player.quests.times('collected')).toBe(ENTRY_IDS.length);
  });

  it('keeps all of it in the save', () => {
    const { game, player, book } = start();
    book.add(['fish:pike']);
    player.reach('tree', 300);
    const again = new Game(game.save(), new Rng(1), new Emitter<GameEvents>());
    expect(again.player.book.has('fish:pike')).toBe(true);
    expect(again.player.mastery.stars('woodcutting')).toBe(1);
  });
});
