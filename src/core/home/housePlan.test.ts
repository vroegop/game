import { describe, expect, it } from 'vitest';
import { FIRST_PIECES, PIECE_IDS } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { partsOf } from './housePlan';
import { wearing } from '../rules/items';

const DT = 1 / 60;

function start(change: (state: GameState) => void = () => undefined) {
  const state = newGame();
  state.player.quests = { counts: {}, done: ['flint', 'tree', 'pick', 'stone'], pinned: 'room' };
  state.player.items = wearing({ axe: 1, pick: 1 });
  change(state);
  const game = new Game(state, new Rng(1), new Emitter<GameEvents>());
  const { home } = game;
  home.playing = true;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) game.step(DT);
  };
  /** Chooses the first place that the game offers. */
  const plan = () => {
    home.openBuilder();
    home.builder.confirm();
    return home.plan.at!;
  };
  /** Stands beside the walls with this much wood. */
  const bring = (wood: number) => {
    home.player.stock.pack.wood = wood;
    home.hero.place(home.freeSpot({ x: home.plan.at!.x, z: home.plan.at!.z + 3 }));
    run(5);
  };
  return { game, home, run, plan, bring };
}

describe('what build mode shows', () => {
  const shown = ({ builder }: Game['home']) => PIECE_IDS.filter((id) => builder.offers(id));
  it('is a house at first, then what is useful, and furniture after the first night', () => {
    const { home, run } = start((s) => void (s.player.stock.pack = { wood: 60 }));
    expect(shown(home).sort()).toEqual([...FIRST_PIECES].sort());
    for (const part of partsOf(home.plan.findSpot(home.hero.position)!)) home.pieces.add(part);
    const [room] = home.pieces.rooms;
    const [x, z] = room!.squares[0]!;
    expect(home.build('bed', snap('thing', x, z, 0))).toBe(true);
    run(0.1);
    expect(shown(home)).toEqual(expect.arrayContaining(['chest', 'furnace', 'campfire']));
    expect(shown(home)).not.toContain('stool');
    expect(shown(home)).not.toContain('wallStone');
    expect(shown(start((s) => void s.player.quests.done.push('sleep')).home)).toEqual(
      expect.arrayContaining(['chest', 'stool', 'wallStone']),
    );
  });
  it('is a campfire far from every camp, also on the first day', () => {
    const { home } = start();
    home.hero.place(home.freeSpot({ x: 40, z: 0 }));
    home.builder.open(null);
    expect(home.builder.id).toBe('campfire');
    expect(shown(home)).toContain('campfire');
  });
});

describe('a planned house', () => {
  it('has seven walls and a doorway around four squares, whichever way it is turned', () => {
    for (let turn = 0; turn < 4; turn++) {
      const parts = partsOf({ x: 0, z: 0, turn });
      expect(new Set(parts.map((p) => p.key)).size).toBe(8);
      for (const p of parts) {
        expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBe(2);
        expect(p.turn).toBe(p.x % 2 ? 0 : 1);
      }
      expect(parts.filter((p) => p.id === 'door')).toHaveLength(1);
    }
  });

  it('opens on ground where it fits, and takes no wood yet', () => {
    const { home, plan } = start();
    expect(home.guide.wantedPiece()).toBe('house');
    home.openBuilder();
    expect(home.builder).toMatchObject({ id: 'house', problem: '', shortage: '', canPlace: true });
    home.builder.close();
    expect(home.plan.at).toBeNull();
    plan();
    expect(home.builder.active).toBe(false);
    expect(home.plan.woodLeft).toBe(16);
    expect(home.guide.landmark()).toMatchObject({ type: 'plant' });
  });

  it('grows with every load of wood until it stands', () => {
    const { game, home, plan, bring } = start();
    plan();
    bring(10);
    expect(home.pieces.list).toHaveLength(5);
    expect(home.plan.woodLeft).toBe(6);
    expect(home.player.stock.count('wood')).toBe(0);
    bring(8);
    expect(home.pieces.rooms).toHaveLength(1);
    expect(home.plan.at).toBeNull();
    expect(home.player.stock.count('wood')).toBe(2);
    expect(game.player.quests.pinned).toBe('bed');
    expect(home.guide.wantedPiece()).toBe('bed');
  });

  it('takes nothing from a player who is far away', () => {
    const { home, run, plan } = start();
    const { x, z } = plan();
    home.player.stock.pack.wood = 20;
    home.hero.place(home.freeSpot({ x: x + 9, z }));
    run(0.3);
    expect(home.pieces.list).toHaveLength(0);
    expect(home.guide.landmark()).toMatchObject({ type: 'plan' });
  });

  it('can be moved, taken away, and is saved', () => {
    const { game, home, plan } = start();
    const at = plan();
    const { plan: saved } = game.save().home;
    expect(saved).toEqual({ x: at.x, z: at.z, turn: at.turn });
    expect(start((state) => (state.home.plan = saved)).home.plan.at).toEqual(at);

    home.openBuilder();
    home.builder.choose('house');
    expect(home.builder.spot).toEqual(at);
    expect(home.builder.canTakeBack).toBe(true);
    home.builder.takeBack();
    expect(home.plan.at).toBeNull();
  });

  it('keeps other things off its walls', () => {
    const { home, plan } = start();
    const at = plan();
    const parts = partsOf(at);
    const door = parts.find((p) => p.id === 'door')!;
    expect(home.problemWith('wall', door)).toBe('The doorway comes here');
    expect(home.plan.keepsFree('fence', parts[0]!)).toBe('A wall comes here');
    expect(home.problemWith('wall', parts[0]!)).toBe('');
    expect(home.problemWith('seed', snap('seed', at.x, at.z, 0))).toBe('Your house comes here');
  });
});
