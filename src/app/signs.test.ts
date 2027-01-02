import { describe, expect, it } from 'vitest';
import { DUNGEON_IDS, DUNGEONS, LANDMARK_IDS, SCOUT, TRADER, VILLAGE, type DungeonId } from '../core/data';
import { Game, newGame, type GameState } from '../core/game';
import { LANDMARK_SPOTS } from '../core/home/layout';
import { Rng } from '../core/rng';
import { buildSign, campSign, dungeonSign } from './overlay';
import { aboutSign, canFollow, stillNeeded } from './signs';

function start(change: (state: GameState) => void = () => undefined): Game {
  const state = newGame();
  change(state);
  const game = new Game(state, new Rng(3));
  game.home.playing = true;
  return game;
}
const grown = ({ player }: GameState) => {
  player.quests.done = ['flint', 'tree', 'pick', 'stone', 'room', 'bed', 'chest', 'sleep', 'smelt', 'forge'];
  player.quests.free = true;
};

describe('a sign that the player taps', () => {
  it('tells about the quest that it shows the way for', () => {
    const game = start();
    const { text, id } = game.player.quests.current;
    for (const sign of ['edge', 'goal'])
      expect(aboutSign(sign, game)).toMatchObject({ name: text, quest: id });
  });

  it('says what a ruin gives, and what it takes', () => {
    const game = start(grown);
    const { home } = game;
    const { x, z } = LANDMARK_SPOTS.lighthouse.fire;
    home.hero.place({ x, z });
    game.step(1 / 60);
    const first = aboutSign('far-lighthouse', game)!;
    expect(first.why).toContain('a clearer map and longer days');
    expect(first.why).toContain('clear the fallen stones');
    expect(first.quest).toBe('mendLighthouse');
    for (const id of LANDMARK_IDS) expect(aboutSign(`far-${id}`, game)?.why).toBeTruthy();
  });

  it('leads to the trader from the sign of the village and from their own', () => {
    const game = start((state) => {
      grown(state);
      state.home.village.known = true;
    });
    const village = aboutSign('far-village', game)!;
    expect(village.name).toBe(VILLAGE.name);
    expect(village.why).toContain(TRADER.name);
    expect(aboutSign('trader', game)?.name).toContain(TRADER.name);
    expect(canFollow(game, village.quest!)).toBe(true);
  });

  it('says how to get into a dungeon, and who Rattle is', () => {
    const game = start(grown);
    const { dungeons } = game.home;
    const why = (id: DungeonId) => aboutSign(dungeonSign(id), game)!.why;
    for (const id of DUNGEON_IDS) expect(aboutSign(dungeonSign(id), game)!.name).toContain(DUNGEONS[id].name);
    expect(why('cellar')).toContain('a helper clears it');
    expect(why('iron')).toContain('Beat a dungeon of difficulty 3 first');
    dungeons.open.add('cellar');
    expect(why('cellar')).toContain('The way down is clear');
    game.player.hunts.conquer('cellar');
    expect(why('cellar')).toContain('Go down again');
    for (const sign of ['scout', 'scout-edge']) expect(aboutSign(sign, game)?.name).toBe(SCOUT.name);
  });

  it('knows camps, and what is no sign or is gone says nothing', () => {
    const game = start();
    const { home } = game;
    for (const camp of home.camps.used) expect(aboutSign(campSign(camp), game)).not.toBeNull();
    for (const name of [
      'grab-ring',
      'cast-ring',
      'hen-mark',
      'bag',
      'minimap-goal',
      'news-edge',
      'far-boat',
      buildSign('mill'),
    ])
      expect(aboutSign(name, game), name).toBeNull();
  });

  it('asks only for what is still missing', () => {
    expect(stillNeeded({ wood: 0, stone: 3 })).toEqual({ stone: 3 });
  });
});
