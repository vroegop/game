import {
  SWING,
  DUNGEON_IDS,
  dungeonAt,
  dungeonInfo,
  DUNGEONS,
  ENTRANCE,
  RUBBLE,
  TOOL_POWER,
  XP,
  type DungeonId,
} from '../data';
import { distance, type Vec2 } from '../math';
import type { HomeSim, Offer } from './home';
import { outerAt } from './sea';
import { Scout } from './scout';

export interface DungeonsState {
  /** The rubble is out of the way. */
  open: DungeonId[];
  /** The player stood before it. */
  found: DungeonId[];
  /** On the map, because somebody led the way or wrote it down. */
  marked: DungeonId[];
}
export const newDungeons = (): DungeonsState => ({ open: [], found: [], marked: [] });

const ahead = (id: DungeonId, paces: number): Vec2 => {
  const { x, z } = dungeonAt(id);
  return { x: x + Math.sin(ENTRANCE.turn) * paces, z: z + Math.cos(ENTRANCE.turn) * paces };
};
/** Where the rubble lies, and where somebody stands who comes out. */
export const rubbleAt = (id: DungeonId) => ahead(id, ENTRANCE.door);
export const doorstepOf = (id: DungeonId) => ahead(id, ENTRANCE.door + ENTRANCE.rubble + 0.9);
/** The walls of an entrance, which never move. */
export const entranceWalls = DUNGEON_IDS.map((id) => ({ ...dungeonAt(id), r: ENTRANCE.radius }));

/**
 * The ways down. Each one is full of rubble, and nobody clears it before they beat a captain that is nearly as strong.
 * The player digs with the pickaxe, and a helper who is free comes to help and goes on alone.
 */
export class Dungeons {
  readonly open: Set<DungeonId>;
  readonly found: Set<DungeonId>;
  readonly marked: Set<DungeonId>;
  readonly scout: Scout;
  /** Goes up when a way down opens. */
  version = 0;
  /** Where the player went down last. */
  at: DungeonId | null = null;
  /** The entrance that the hero digs out now. */
  digging: DungeonId | null = null;
  private readonly home: HomeSim;

  constructor(home: HomeSim, state: DungeonsState) {
    this.home = home;
    this.open = new Set(state.open);
    this.found = new Set(state.found);
    this.marked = new Set(state.marked);
    this.scout = new Scout(home, this);
  }
  save(): DungeonsState {
    return { open: [...this.open], found: [...this.found], marked: [...this.marked] };
  }

  /** Everything that belongs on the map. */
  get known(): DungeonId[] {
    return DUNGEON_IDS.filter((id) => this.found.has(id) || this.marked.has(id));
  }
  mark(id: DungeonId): void {
    if (this.marked.has(id) || this.found.has(id)) return;
    this.marked.add(id);
    this.home.events.emit('dungeonMarked', { id });
    this.home.events.emit('changed', undefined);
  }

  // ---------- Who may clear it ----------

  /** How many levels are between this one and the strongest that the player beat. 1 is the next one. */
  private stepsUp(id: DungeonId): number {
    return DUNGEONS[id].difficulty - this.home.player.hunts.deepest;
  }
  /** The next one is always possible, and one further takes longer. Nobody starts with the second. */
  canClear(id: DungeonId): boolean {
    if (DUNGEONS[id].difficulty === 1) return true;
    return this.home.player.hunts.deepest > 0 && this.stepsUp(id) <= 1 + RUBBLE.skips;
  }
  /** Whether a dungeon between was left out, so the rubble takes longer. */
  skips(id: DungeonId): boolean {
    return DUNGEONS[id].difficulty > 1 && this.stepsUp(id) > 1;
  }
  /** What to beat before this one: the easiest that is enough. */
  before(id: DungeonId): DungeonId {
    return DUNGEON_IDS[Math.max(0, DUNGEONS[id].difficulty - 2 - RUBBLE.skips)]!;
  }
  /** Seconds that one helper takes for all of it. */
  timeOf(id: DungeonId): number {
    return RUBBLE.times[DUNGEONS[id].difficulty - 1]! * (this.skips(id) ? RUBBLE.skipping : 1);
  }
  /** From 1, when nobody touched it, to 0. */
  rubbleOf(id: DungeonId): number {
    if (this.open.has(id)) return 0;
    const build = this.home.crew.of(id);
    return build ? build.left / build.time : 1;
  }

  /** What to clear next: the easiest that is open to the player and not clear yet. */
  get next(): DungeonId | null {
    return DUNGEON_IDS.find((id) => !this.open.has(id) && this.canClear(id)) ?? null;
  }
  /** The easiest that the player did not beat yet. */
  get goal(): DungeonId {
    const { hunts } = this.home.player;
    return DUNGEON_IDS.find((id) => !hunts.isWon(id)) ?? DUNGEON_IDS.at(-1)!;
  }

  // ---------- At an entrance ----------

  get near(): DungeonId | null {
    const { position } = this.home.hero;
    return DUNGEON_IDS.find((id) => distance(rubbleAt(id), position) < ENTRANCE.reach) ?? null;
  }
  /** Rubble that lies in the way. */
  get obstacles() {
    return DUNGEON_IDS.filter((id) => !this.open.has(id)).map((id) => ({
      ...rubbleAt(id),
      r: ENTRANCE.rubble,
    }));
  }
  covers(at: Vec2): boolean {
    return DUNGEON_IDS.some((id) => distance(ahead(id, 1.5), at) < ENTRANCE.clear);
  }

  step(dt: number): void {
    const { hero, events, player } = this.home;
    for (const id of DUNGEON_IDS) {
      if (this.found.has(id) || distance(dungeonAt(id), hero.position) > ENTRANCE.found) continue;
      this.found.add(id);
      events.emit('dungeonFound', { id });
      player.reach('dungeonsfound', this.found.size);
    }
    this.scout.step(dt);
  }

  get offer(): Offer | null {
    const id = this.near;
    if (!id || this.digging) return null;
    const { events, player, hero } = this.home;
    if (this.open.has(id)) {
      const run = () => events.emit('entranceOpened', { id });
      return { id: 'enter', label: 'Go down', ready: true, run };
    }
    const no = (label: string): Offer => ({ id: 'rubble', label, ready: false, run: () => undefined });
    if (!player.gear.pick) return no('You need a pickaxe');
    if (!this.canClear(id)) return no(`Beat difficulty ${DUNGEONS[this.before(id)].difficulty} first`);
    return { id: 'rubble', label: 'Clear the rubble', ready: !hero.busy, run: () => this.dig(id) };
  }
  /** Blow after blow, until the way is free or the player walks away. */
  private dig(id: DungeonId): void {
    const { hero, events, player, crew } = this.home;
    if (this.open.has(id)) return this.stop();
    this.digging = id;
    if (!crew.of(id)) crew.begin(id);
    const at = rubbleAt(id);
    this.home.holdFor('mine');
    hero.look(at);
    hero.perform('mine', {
      speed: player.speed('mining') * SWING.mine,
      onImpact: () => {
        const build = crew.of(id);
        if (!build) return;
        const before = Math.ceil((build.left / build.time) * 10);
        build.left -= RUBBLE.blow + TOOL_POWER[player.gear.pick];
        player.gain('mining', XP.rubble);
        events.emit('rubbleBlow', { id, at, left: Math.max(0, build.left / build.time) });
        // Good stone lies in between.
        if (Math.ceil((build.left / build.time) * 10) < before) this.home.scatter('stone', 1, hero.position);
        if (build.left <= 0) crew.finishByHand(id);
      },
      onDone: () => {
        if (this.digging === id && !this.open.has(id)) return this.dig(id);
        this.stop();
      },
    });
  }
  stop(): void {
    this.digging = null;
  }
  /** The last stone is gone. */
  clear(id: DungeonId): void {
    this.open.add(id);
    this.found.add(id);
    this.version += 1;
    const { events, player } = this.home;
    events.emit('dungeonCleared', { id });
    player.reach('cleared', this.open.size);
  }

  /** The next trip goes down here. */
  goDown(id: DungeonId): void {
    this.at = id;
  }
  /** The player comes back up. The first time, what lay in the chest says where the next ones are. */
  comeUp(id: DungeonId): void {
    const { hunts } = this.home.player;
    if (!hunts.isWon(id)) return;
    for (const other of DUNGEON_IDS) if (this.canClear(other)) this.mark(other);
  }
  /** Whether it lies on the island where the hero is. */
  isHere(id: DungeonId): boolean {
    return (dungeonInfo(id).isle ?? null) === outerAt(this.home.hero.position);
  }
}
