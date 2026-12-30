import { HELPER, HELPER_NAMES } from '../data';
import { distance, type Vec2 } from '../math';
import { helperRate, helpersRest } from '../rules/helpers';
import { findPath, type Ground } from '../rules/path';
import { Body } from '../sim/body';
import type { HomeSim } from './home';
import { lieDown } from './night';
import { CAMP } from './island';
import type { Tree } from './plants';

/** Nobody carries branches further than this. */
const FAR = 32;

type Task = 'rest' | 'toTree' | 'gather' | 'toChest' | 'toBed' | 'asleep';

/** Someone who lives with the player and brings in fallen branches. */
export class Helper {
  readonly body: Body;
  readonly name: string;
  /** For the renderer: a branch in the hand on the way back. */
  carrying = false;
  private readonly home: HomeSim;
  private task: Task = 'rest';
  private wait: number;
  private goal: Vec2 = CAMP;
  private tree: Tree | null = null;
  private path: Vec2[] | null = null;
  /** The ground the path was made for. Building or felling something makes a new one. */
  private ground: Ground | null = null;

  /** Their number among the owners of beds. */
  readonly owner: number;
  private near: { key: string; trees: Tree[] } = { key: '', trees: [] };
  private lost = false;

  constructor(home: HomeSim, index: number) {
    this.home = home;
    this.owner = index + 1;
    this.name = HELPER_NAMES[index] ?? HELPER_NAMES[0];
    this.wait = 1 + index;
    this.body = new Body(home.freeSpot(this.bed));
  }

  /** Where they live. Without a bed they camp by the fire. */
  get bed(): Vec2 {
    return this.home.pieces.bedOf(this.owner) ?? CAMP;
  }
  /** Where they put the wood down: the chest, or their own house when that is far away. */
  private get store(): Vec2 {
    const chest = this.home.pieces.nearest('chest', this.bed);
    return chest && distance(chest, this.bed) < FAR ? chest : this.bed;
  }
  /** The trees they gather beneath. */
  get trees(): readonly Tree[] {
    const { plants } = this.home;
    const { x, z } = this.bed;
    const key = `${plants.version},${x},${z}`;
    if (key !== this.near.key) this.near = { key, trees: this.home.treesNear({ x, z }) };
    return this.near.trees;
  }

  /** Goes to bed, at once or on foot. */
  sleep(atOnce: boolean): void {
    const { body } = this;
    if (this.task === 'asleep') return;
    this.carrying = false;
    body.stop();
    if (!atOnce) return this.start('toBed');
    const bed = this.home.pieces.bedOf(this.owner);
    this.task = 'asleep';
    if (bed) {
      lieDown(body, bed);
    } else body.perform('sitDown', { onDone: () => body.move('sit') });
  }
  wake(): void {
    const { body, home } = this;
    if (this.task !== 'asleep' && this.task !== 'toBed') return;
    body.stop();
    if (body.lift) body.place(home.freeSpot(this.bed));
    body.lift = 0;
    body.move('idle');
    this.start('rest');
    this.wait = home.rng.range(0.5, 2.5);
  }
  get asleep(): boolean {
    return this.task === 'asleep';
  }

  /** Says hello to the player before starting to work. */
  greet(hero: Vec2): void {
    this.body.look(hero);
    this.body.yaw = this.body.heading;
    this.body.perform('wave');
    this.wait = 2.5;
  }

  step(dt: number): void {
    const { body } = this;
    body.begin();
    this.wait -= dt;
    const tired = this.home.helpersSleep;
    if (tired && !body.busy && this.task !== 'toBed') this.sleep(false);
    if (!tired && (this.task === 'asleep' || this.task === 'toBed')) this.wake();
    if (this.task === 'asleep') return body.step(dt);
    if (!body.busy && this.wait <= 0) this.work(dt);
    else if (!body.busy) body.move('idle');
    body.step(dt);
  }

  private work(dt: number): void {
    const { home, body } = this;
    switch (this.task) {
      case 'rest':
        body.move('idle');
        if (helpersRest(home.player.stock)) this.wait = 3;
        else this.chooseTree();
        return;
      case 'toTree':
        if (this.walk(this.goal, 0.5, dt)) this.gather();
        return;
      case 'toChest':
        if (this.walk(this.store, 1.7, dt)) this.deliver();
        return;
      case 'toBed':
        if (this.walk(this.bed, 1.4, dt)) this.sleep(true);
        return;
      case 'gather':
      case 'asleep':
        return;
    }
  }

  private chooseTree(): void {
    const { home } = this;
    const { rng } = home;
    if (!this.trees.length) {
      this.wait = 6;
      if (!this.lost) home.events.emit('helperLost', { helper: this });
      this.lost = true;
      return;
    }
    this.lost = false;
    this.tree = rng.pick(this.trees);
    const { x, z } = this.tree;
    const angle = rng.range(0, Math.PI * 2);
    this.goal = home.freeSpot({ x: x + Math.cos(angle) * 1.4, z: z + Math.sin(angle) * 1.4 });
    this.start('toTree');
  }

  private gather(): void {
    const { body } = this;
    this.task = 'gather';
    if (this.tree) body.look(this.tree);
    body.move('idle');
    const again = () =>
      body.perform('pickUp', {
        onDone: () => {
          this.carrying = true;
          this.start('toChest');
        },
      });
    body.perform('pickUp', { onDone: again });
  }

  private deliver(): void {
    const { home, body } = this;
    this.carrying = false;
    this.task = 'rest';
    this.wait = home.rng.range(2, 5);
    body.move('idle');
    body.perform('use', { speed: 1.3 });
    const logs = home.collectLogs();
    if (logs) home.events.emit('helperBrought', { helper: this, logs });
  }

  private start(task: Task): void {
    this.task = task;
    this.path = null;
  }

  /** Follows a path and says when it has arrived. */
  private walk(to: Vec2, near: number, dt: number): boolean {
    const { home, body } = this;
    const at = body.position;
    if (distance(to, at) < near) return true;
    const ground = home.ground;
    if (!this.path || this.ground !== ground) {
      this.ground = ground;
      const spot = home.freeSpot(to);
      this.path = findPath(ground, at, spot);
      if (!this.path) {
        // Walled in completely. Better a small wonder than a helper who is lost for good.
        const from = { ...at };
        body.place(spot);
        home.events.emit('helperFreed', { from, to: spot });
        return true;
      }
    }
    for (let left = HELPER.speed * dt; left > 0 && this.path.length;) {
      const next = this.path[0]!;
      const d = distance(next, at);
      if (d > left) {
        body.look(next);
        at.x += ((next.x - at.x) / d) * left;
        at.z += ((next.z - at.z) / d) * left;
        break;
      }
      at.x = next.x;
      at.z = next.z;
      left -= d;
      this.path.shift();
    }
    body.move('walk', HELPER.speed / 2);
    return !this.path.length;
  }
}

/** Logs that helpers bring in some time. */
export const logsGathered = (helpers: number, levels: number, seconds: number) =>
  seconds * helpers * helperRate(levels);
