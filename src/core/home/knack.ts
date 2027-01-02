import { FIND_LEVELS, KNACK, SWING, TAP_ROCK } from '../data';
import { distance, distanceToLine, lerp, type Vec2 } from '../math';
import type { HomeSim } from './home';
import type { Rock, Target, Tree } from './plants';

/** How far the hero may be from the edge of what they tap. */
const CLOSE = 1.6;

/**
 * The right moment: a tree that is nearly through creaks and leans, and a piece of a deposit glints. One tap gives more.
 * It waits for nobody, and who does not tap gets what they always got.
 */
export class Knack {
  /** The tree that creaks. */
  tree: Tree | null = null;
  /** The deposit with a piece that glints. */
  rock: Rock | null = null;
  /** The hero swings for the tap. */
  private striking = false;
  private readonly home: HomeSim;

  constructor(home: HomeSim) {
    this.home = home;
  }

  get target(): Target | null {
    return this.tree ?? this.rock;
  }
  /** Whether somebody still has to learn that one can tap it. */
  get teaches(): boolean {
    const { quests } = this.home.player;
    return quests.times(this.tree ? 'cleanfall' : 'glintbreak') < KNACK.lessons;
  }
  /** The hero walked on, or works on something else. */
  leave(): void {
    this.tree = this.rock = null;
    this.striking = false;
  }

  /** A blow landed, and the tree still stands. */
  treeHit(tree: Tree, power: number): void {
    const { player, events } = this.home;
    if (this.tree === tree || this.striking || tree.hits > power * KNACK.blows) return;
    if (!player.meets(FIND_LEVELS.creak)) return;
    this.tree = tree;
    events.emit('treeCreaks', { tree });
  }
  /** Something came out of a deposit, and there is more in it. */
  loadBroke(rock: Rock): void {
    const { player, rng, events } = this.home;
    this.rock = null;
    // The last piece has no neighbour.
    if (rock.loads < KNACK.breaks || !player.meets(FIND_LEVELS.glint) || !rng.chance(KNACK.glints)) return;
    this.rock = rock;
    events.emit('pieceGlints', { rock });
  }

  /** `foot` and `top` as in `HomeSim.tapAt`. Returns whether the tap was for this. */
  tap(foot: Vec2, top: Vec2): boolean {
    const { target, home } = this;
    if (!target || this.striking || !home.plants.has(target)) return false;
    if (distance(target, home.hero.position) - target.r > CLOSE) return false;
    const height = target.type === 'tree' ? 1 : TAP_ROCK;
    const end = { x: lerp(foot.x, top.x, height), z: lerp(foot.z, top.z, height) };
    if (distanceToLine(target, foot, end) - target.r > KNACK.slack) return false;
    this.strike(target);
    return true;
  }
  /** One strong blow that ends it. */
  private strike(target: Target): void {
    const { home } = this;
    const { hero, player, events } = home;
    const isTree = target.type === 'tree';
    const move = isTree ? 'chop' : 'mine';
    this.striking = true;
    home.takeTool(isTree ? 'axe' : 'pick');
    hero.stop();
    hero.look(target);
    events.emit('knackTapped', { at: { x: target.x, z: target.z }, isTree });
    hero.perform(move, {
      speed: player.speed(isTree ? 'woodcutting' : 'mining') * SWING[move] * KNACK.swing,
      onImpact: () => {
        this.leave();
        if (!home.plants.has(target)) return;
        if (isTree) home.fell(target as Tree, true);
        else home.breakLoads(target as Rock, KNACK.breaks);
        player.gain(isTree ? 'woodcutting' : 'mining', KNACK.xp);
        player.reach(isTree ? 'cleanfall' : 'glintbreak');
      },
      onDone: () => (this.striking = false),
    });
  }
}
