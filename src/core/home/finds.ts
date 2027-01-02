import {
  FIND_LEVELS,
  GEODES,
  IN_TREES,
  isIslet,
  MINERALS,
  TREE_FIND,
  type CurioId,
  type GeodeId,
  type GoodId,
  type MineralId,
  type TreeFindId,
} from '../data';
import type { Vec2 } from '../math';
import { crack, findCurio, findsIn, type FindsState } from '../rules/finds';
import { levelOf } from '../rules/skills';
import type { HomeSim } from './home';
import type { Piece } from './pieces';
import type { Plant, Rock, Tree } from './plants';

/** Until the first round stone they come this much more often, so that everybody gets to know them. */
const FIRST_TIMES = 4;

/** What trees and deposits hide: nests, hollow trunks and round stones with crystals. */
export class Finds {
  private readonly home: HomeSim;

  constructor(home: HomeSim) {
    this.home = home;
  }
  private get had(): FindsState {
    return this.home.player.finds;
  }

  /** What can be seen in a tree. */
  in(tree: Plant): readonly TreeFindId[] {
    if (tree.type !== 'tree') return [];
    return findsIn(tree, levelOf(this.home.player.xp.woodcutting).level);
  }
  /** The tree is down, and what it hid lies on the ground. */
  treeDown(tree: Tree, away: Vec2): void {
    for (const id of this.in(tree)) this.open(id, tree, away);
  }
  private open(id: TreeFindId, tree: Tree, away: Vec2): void {
    const { home } = this;
    const { player, rng, events } = home;
    const { honey, feathers, mushrooms, coins } = IN_TREES;
    const drop = (good: GoodId, [from, to]: readonly [number, number]) =>
      home.scatter(good, rng.int(from, to), tree, away);
    const first = !player.quests.did(id);
    let paid = 0;
    let curio: CurioId | null = null;
    if (id === 'bees') drop('honey', honey);
    else if (id === 'nest') drop('feather', feathers);
    else {
      drop('mushroom', mushrooms);
      paid =
        rng.int(coins.from, coins.to) + coins.perLevel * Math.floor(levelOf(player.xp.woodcutting).level);
      player.stock.coins += paid;
      curio = findCurio(this.had.curios, rng);
      if (curio) this.had.curios.push(curio);
    }
    events.emit('treeGave', { at: { x: tree.x, z: tree.z }, away, find: id, first, coins: paid, curio });
    player.gain('woodcutting', TREE_FIND[id].xp);
    player.reach(id);
    if (curio) player.reach('curio', this.had.curios.length);
  }

  /** The kind of round stone that a deposit may hold, or null when the player would not know it. */
  geodeIn(rock: Rock): GeodeId | null {
    const { player } = this.home;
    if (rock.whole < 2) return null;
    const open = (id: GeodeId) => (player.meets(FIND_LEVELS[GEODES[id].opens]) ? id : null);
    if (rock.kind === 'star') return open('starstone');
    return (rock.outer && !isIslet(rock.outer) && open('farstone')) || open('geode');
  }
  /** A piece broke out of a deposit at `at`. */
  loadBroke(rock: Rock, at: Vec2): void {
    const { home } = this;
    const { player, rng, events } = home;
    const id = this.geodeIn(rock);
    if (!id) return;
    const first = !player.quests.did('geode');
    if (!rng.chance(GEODES[id].part * (first ? FIRST_TIMES : 1))) return;
    home.scatter(id, 1, at);
    events.emit('geodeFell', { at, geode: id, first });
    player.reach('geode');
  }
  /** At the anvil. The stone was paid for. */
  crack(geode: GeodeId, anvil: Piece): MineralId {
    const { home, had } = this;
    const { player, events, rng } = home;
    const id = crack(geode, had.minerals, rng);
    const isNew = !had.minerals[id];
    had.minerals[id] = (had.minerals[id] ?? 0) + 1;
    const { coins, xp } = GEODES[geode];
    player.stock.coins += coins;
    events.emit('geodeOpened', { at: { x: anvil.x, z: anvil.z }, geode, mineral: id, isNew, coins });
    player.gain('mining', xp);
    player.reach('opened');
    player.reach('minerals', Object.keys(MINERALS).filter((m) => had.minerals[m as MineralId]).length);
    return id;
  }
}
