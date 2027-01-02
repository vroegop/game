import { FIND_LEVELS, KNACK, SWING, TAP_ROCK } from '../data';
import { distance, distanceToLine, lerp, type Vec2 } from '../math';
import type { HomeSim } from './home';
import type { Rock, Target, Tree } from './plants';

/** How far the hero may be from the edge of what they tap. */
const CLOSE = 1.6;

/**
 * The right moment: a tree that is nearly through shakes, and a piece of a deposit gets a crack. One tap gives more.
 * It waits for nobody, and who does not tap gets what they always got.
 */
export class Knack {
  /** The tree that shakes. */
  tree: Tree | null = null;
  /** The deposit with a piece that has a crack. */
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
    return this.isNewTo(this.tree ? 'cleanfall' : 'glintbreak');
  }
  private isNewTo(deed: 'cleanfall' | 'glintbreak'): boolean {
    return this.home.player.quests.times(deed) < KNACK.lessons;
  }
  /** The hero walked on, or works on something else. */
  leave(): void {
    this.tree = this.rock = null;
    this.striking = false;
  }

  /** A blow landed, and the tree still stands. */
  treeHit(tree: Tree, power: number): void {
    const { player, events } = this.home;
    // Who does not know it yet gets time to read about it.
    const blows = this.isNewTo('cleanfall') ? KNACK.firstBlows : KNACK.blows;
    if (this.tree === tree || this.striking || tree.hits > power * blows) return;
    if (!player.meets(FIND_LEVELS.creak)) return;
    this.tree = tree;
    events.emit('treeShakes', { tree });
  }
  /** Something came out of a deposit, and there is more in it. */
  loadBroke(rock: Rock): void {
    const { player, rng, events } = this.home;
    this.rock = null;
    // The last piece has no neighbour.
    if (rock.loads < KNACK.breaks || !player.meets(FIND_LEVELS.glint) || !rng.chance(KNACK.cracks)) return;
    this.rock = rock;
    events.emit('pieceCracks', { rock });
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
        if (isTree) home.fell(target, true);
        else home.breakLoads(target, KNACK.breaks);
        player.gain(isTree ? 'woodcutting' : 'mining', KNACK.xp);
        player.reach(isTree ? 'cleanfall' : 'glintbreak');
      },
      onDone: () => (this.striking = false),
    });
  }
}
