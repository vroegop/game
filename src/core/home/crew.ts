import {
  BUILDER,
  buildTime,
  dungeonInfo,
  ENTRANCE,
  isDungeon,
  LANDMARK_IDS,
  LANDMARKS,
  QUEST_IDS,
  questInfo,
  repairInfo,
  type DungeonId,
  type HelperId,
  type LandmarkId,
  type QuestId,
  type SiteId,
} from '../data';
import { distance, type Vec2 } from '../math';
import { doorstepOf, rubbleAt } from './dungeons';
import type { Helper } from './helpers';
import type { HomeSim } from './home';
import { LANDMARK_SPOTS } from './layout';

/** Something that has all its material, and that a helper builds. */
export interface BuildState {
  id: SiteId;
  /** Who builds it. Null while everybody is busy, or nobody lives with the player yet. */
  by: HelperId | null;
  /** Seconds that it takes, and that are left. */
  time: number;
  left: number;
  /** The player followed the quest of this, and follows this one until it is built. */
  meanwhile: QuestId | null;
}

/** The quest of a ruin. Rubble has none of its own, because the player digs there too. */
const questOf = (id: SiteId): QuestId | null =>
  isDungeon(id) ? null : QUEST_IDS.find((q) => questInfo(q).deed === `mend:${id}`)!;

/**
 * Helpers rebuild what the player brought the material for. Every time takes longer than the one before, so there is
 * something to come back to. They go on while the game is closed, and what waits is taken up in turn. Whoever is free
 * also helps the player to clear the way into a dungeon, until a ruin needs them.
 */
export class Crew {
  /** In the order in which the material was complete. */
  readonly list: BuildState[];
  private readonly home: HomeSim;

  constructor(home: HomeSim, list: readonly BuildState[]) {
    this.home = home;
    this.list = list.map((build) => ({ ...build }));
    const { quests } = home.player;
    for (const { id } of this.list) {
      const quest = questOf(id);
      if (quest) quests.wait(quest);
    }
  }
  save(): BuildState[] {
    return this.list.map((build) => ({ ...build }));
  }

  of(id: SiteId): BuildState | null {
    return this.list.find((build) => build.id === id) ?? null;
  }
  /** What a helper builds now. */
  jobOf({ id }: { id: HelperId }): BuildState | null {
    return this.list.find((build) => build.by === id) ?? null;
  }
  /** How often helpers have built something. */
  get done(): number {
    const { repairs } = this.home;
    const built = (id: LandmarkId) =>
      repairInfo(id)
        .steps.slice(0, repairs.stepOf(id))
        .filter((step) => 'bring' in step).length;
    return LANDMARK_IDS.reduce((sum, id) => sum + built(id), 0);
  }
  /** How long the next one takes. */
  get nextTime(): number {
    return buildTime(this.done + this.list.filter(({ id }) => !isDungeon(id)).length);
  }
  /** Seconds until it stands, for as long as nothing changes how fast helpers work. */
  timeLeft({ left }: BuildState): number {
    return left / this.pace;
  }
  partOf({ left, time }: BuildState): number {
    return 1 - left / time;
  }
  private get pace(): number {
    return this.home.player.perk('helpers');
  }

  // ---------- Building ----------

  /** Everything is there. Whoever is free comes at once. */
  begin(id: SiteId): void {
    const { player, events } = this.home;
    const quest = questOf(id);
    if (!quest || isDungeon(id)) {
      const time = isDungeon(id) ? this.home.dungeons.timeOf(id) : this.nextTime;
      this.list.push({ id, by: null, time, left: time, meanwhile: null });
      return this.share();
    }
    const time = this.nextTime;
    const wasPinned = player.quests.pinned === quest;
    player.quests.wait(quest);
    // Waiting is no quest, so the next one shows until then. Without a helper, that is to find one.
    if (wasPinned && !this.home.helpers.length) {
      player.quests.pin('meet');
      player.quests.pin('helper');
    }
    const meanwhile = wasPinned && player.quests.pinned !== quest ? player.quests.pinned : null;
    const build: BuildState = { id, by: null, time, left: time, meanwhile };
    this.list.push(build);
    this.share();
    if (!build.by) events.emit('buildWaits', { id });
    if (wasPinned) events.emit('questNext', undefined);
  }
  /** Gives everyone who is free the first thing that waits. Whoever is out for the player takes it when they are back. */
  private share(): void {
    for (const build of this.list) {
      if (build.by) continue;
      const { helpers } = this.home;
      const isIdle = (helper: Helper) => !this.jobOf(helper) && !helper.isOut && !this.home.workOf(helper.id);
      let free = helpers.find(
        isDungeon(build.id) ? isIdle : (helper) => !this.jobOf(helper) && !helper.isOut,
      );
      if (!free && !isDungeon(build.id)) {
        // Only they can build, and the player can dig without them.
        const dug = this.list.find(({ id, by }) => by && isDungeon(id));
        free = dug && helpers.find(({ id }) => id === dug.by);
        if (dug) dug.by = null;
      }
      if (!free) continue;
      build.by = free.id;
      this.home.events.emit('buildBegan', { id: build.id, helper: free, seconds: this.timeLeft(build) });
    }
  }
  /** Lets time pass, a step or a whole night. Returns how long each helper was busy, and what stands now. */
  pass(dt: number): { busy: Map<Helper, number>; built: SiteId[] } {
    const { helpers } = this.home;
    const busy = new Map<Helper, number>();
    const built: SiteId[] = [];
    while (dt > 0 && this.list.length) {
      this.share();
      const going = this.list.filter(({ by }) => by);
      if (!going.length) break;
      const { pace } = this;
      const time = Math.min(dt, ...going.map((build) => build.left / pace));
      dt -= time;
      for (const build of going) {
        const helper = helpers.find(({ id }) => id === build.by)!;
        busy.set(helper, (busy.get(helper) ?? 0) + time);
        build.left -= time * pace;
        if (build.left > 1e-6) continue;
        this.finish(build, helper);
        built.push(build.id);
      }
    }
    return { busy, built };
  }
  /** The player took the last stone away. */
  finishByHand(id: DungeonId): void {
    const build = this.of(id);
    if (!build) return;
    this.list.splice(this.list.indexOf(build), 1);
    this.home.dungeons.clear(id);
    this.share();
  }
  private finish(build: BuildState, helper: Helper): void {
    const { player, events, repairs } = this.home;
    const { id, meanwhile } = build;
    this.list.splice(this.list.indexOf(build), 1);
    const quest = questOf(id);
    if (!quest || isDungeon(id)) {
      if (isDungeon(id)) this.home.dungeons.clear(id);
      return events.emit('siteBuilt', { id, helper });
    }
    player.quests.goOn(quest);
    // Whoever chose something else in the meantime is not called back.
    if (meanwhile === player.quests.pinned) player.pin(quest);
    repairs.built(id);
    events.emit('siteBuilt', { id, helper });
  }

  // ---------- Where it is ----------

  /** The middle of what is built. */
  placeOf(id: SiteId): Vec2 {
    return isDungeon(id) ? rubbleAt(id) : LANDMARK_SPOTS[id];
  }
  /** The side from which people work on it. */
  frontOf(id: SiteId): Vec2 {
    return isDungeon(id) ? doorstepOf(id) : LANDMARK_SPOTS[id].fire;
  }
  /** Where the work is, for someone who comes from there. */
  edgeOf(id: SiteId, from: Vec2 = this.frontOf(id)): Vec2 {
    return isDungeon(id) ? rubbleAt(id) : this.home.repairs.edgeOf(id, from);
  }
  /** Somewhere to stand and build, each time a little further along. */
  standAt(id: SiteId): Vec2 {
    const { rng } = this.home;
    const front = this.frontOf(id);
    const wide = isDungeon(id) ? 0.9 : 3;
    const from = { x: front.x + rng.range(-wide, wide), z: front.z + rng.range(-wide, wide) };
    const edge = this.edgeOf(id, from);
    const k = (isDungeon(id) ? ENTRANCE.rubble + BUILDER.off : BUILDER.off) / (distance(edge, from) || 1);
    return this.home.freeSpot({ x: edge.x + (from.x - edge.x) * k, z: edge.z + (from.z - edge.z) * k });
  }
}

/** For example "the red mill", to go on with inside a sentence. */
export const siteName = (id: SiteId): string =>
  (isDungeon(id) ? dungeonInfo(id).name : LANDMARKS[id].name).replace('The', 'the');
