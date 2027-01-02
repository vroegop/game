import * as z from 'zod/mini';
import {
  BEST_RANK,
  BONE_IDS,
  BOOK_PAGE_IDS,
  BOOK_STAGES,
  CURIO_IDS,
  MINERAL_IDS,
  WOOD_IDS,
  type BoneId,
  type BookPageId,
  type CurioId,
  type MineralId,
  CAPTAIN_IDS,
  CLIENT_IDS,
  ENTRY_IDS,
  DUNGEON_IDS,
  GREAT_CAPES,
  CROP_IDS,
  FEED_IDS,
  FIRE_IDS,
  FOLK_IDS,
  HELPER_IDS,
  GOOD_IDS,
  ISLE_IDS,
  BOAT_IDS,
  FISH_IDS,
  FLUX_IDS,
  HEATED,
  LANDMARK_IDS,
  LARGEST_STONE,
  LAYERS,
  MINE_UPGRADES,
  STONE_IDS,
  MEAL_IDS,
  JOB_IDS,
  OUTER_IDS,
  PIECE_IDS,
  QUEST_IDS,
  REGION_IDS,
  WAYSTONE_IDS,
  SKILL_IDS,
  ITEM_IDS,
  SLOT_IDS,
  type ItemId,
  type SlotId,
  UPGRADED_IDS,
  TREE_KINDS,
  type CapeId,
  type CaptainId,
  type DungeonId,
  type EntryId,
  type GreatCapeId,
  type CropId,
  type FeedId,
  type FireId,
  type FishId,
  type GoodId,
  type Goods,
  type HelperId,
  type IsleId,
  type LandmarkId,
  type Loot,
  type MealId,
  type MineUpgradeId,
  type SetStone,
  type StoneId,
  type OuterId,
  type QuestId,
  type RegionId,
  type WaystoneId,
  type Rank,
  WAY_IDS,
  type WayId,
} from '../data';
import { newGame, type GameState } from '../game';
import { CRATES } from '../home/surprises';
import { PRIZE_IDS, type PrizeId } from '../rules/book';
import type { QuestState } from '../rules/quests';
import type { Migrations } from './store';

/**
 * To change the save format: raise SAVE_VERSION, change the schema, and add a migration keyed by
 * the old version. Never edit a migration that has shipped.
 */
export const SAVE_VERSION = 65;

const count = z.int().check(z.nonnegative());
const amount = z.number().check(z.nonnegative());
const place = z.number().check(z.gte(-1100), z.lte(1100));
const good = z.enum(GOOD_IDS as [GoodId, ...GoodId[]]);
const goods = z.partialRecord(good, count) as z.ZodMiniType<Goods>;
const helper = z.enum(HELPER_IDS as [HelperId, ...HelperId[]]);
const way = z.enum(WAY_IDS as [WayId, ...WayId[]]);
const folk = z.enum(FOLK_IDS);
const crop = z.enum(CROP_IDS as [CropId, ...CropId[]]);
const quest = z.enum(QUEST_IDS as [QuestId, ...QuestId[]]);
const treeKind = z.enum(TREE_KINDS);

const CAPE_IDS: readonly CapeId[] = [...SKILL_IDS, ...(Object.keys(GREAT_CAPES) as GreatCapeId[])];
const dungeon = z.enum(DUNGEON_IDS as [DungeonId, ...DungeonId[]]);
const captain = z.enum(CAPTAIN_IDS as [CaptainId, ...CaptainId[]]);
const rank = z.int().check(z.gte(1), z.lte(BEST_RANK)) as unknown as z.ZodMiniType<Rank>;

const stone = z.object({
  id: z.enum(STONE_IDS as [StoneId, ...StoneId[]]),
  size: z.int().check(z.gte(1), z.lte(LARGEST_STONE)),
}) as unknown as z.ZodMiniType<SetStone>;
const item = z.object({
  id: z.enum(ITEM_IDS as [ItemId, ...ItemId[]]),
  stone: z.optional(stone),
  grade: z.optional(z.union([z.literal(1), z.literal(2)])),
  title: z.optional(count),
});

/** Steps of an upgrade of the Deep Mine. */
const upTo = (id: MineUpgradeId) => z.int().check(z.gte(0), z.lte(MINE_UPGRADES[id].costs.length));

export const LOUDEST = 10;
/** As loud as the game was when sound could only be on or off. */
const LOUD = 7;
const loudness = z.int().check(z.gte(0), z.lte(LOUDEST));
const settings = z.object({
  /** How loud, in steps from 0 to LOUDEST. */
  music: loudness,
  sound: loudness,
  haptics: z.boolean(),
  quality: z.enum(['auto', 'high', 'low']),
  /** Whether the small map comes up at sea. */
  seaMap: z.boolean(),
  /** The buttons for the thumb are at the left. */
  leftHand: z.boolean(),
  largeText: z.boolean(),
  /** One message on the phone when something is ready. */
  reminders: z.boolean(),
  /** Which activities show a circle around what the player does. Each has another sign too. */
  circles: z.object({
    work: z.boolean(),
    fishing: z.boolean(),
    hens: z.boolean(),
    hunting: z.boolean(),
    fights: z.boolean(),
  }),
});

const player = z.object({
  stock: z.object({
    pack: goods,
    chest: goods,
    isles: z.partialRecord(z.enum(ISLE_IDS as [IsleId, ...IsleId[]]), goods),
    hold: goods,
    hasChest: z.boolean(),
    upgrades: goods,
    seeds: count,
    gems: count,
    coins: count,
  }),
  items: z.object({
    worn: z.partialRecord(z.enum(SLOT_IDS as [SlotId, ...SlotId[]]), item),
    bag: z.array(item),
    chest: z.array(item),
    hideHelmet: z.boolean(),
    cape: z.nullable(z.enum(CAPE_IDS as [CapeId, ...CapeId[]])),
  }),
  fish: z.partialRecord(z.enum(FISH_IDS as [FishId, ...FishId[]]), z.object({ n: count, best: count })),
  crops: z.partialRecord(crop, z.object({ n: count, perfect: count })),
  xp: z.record(z.enum(SKILL_IDS), amount),
  energy: z.object({
    left: amount,
    nights: count,
    meals: z.array(z.enum(MEAL_IDS as [MealId, ...MealId[]])),
    rests: count,
  }),
  quests: z.object({
    counts: z.record(z.string(), count) as unknown as z.ZodMiniType<QuestState['counts']>,
    done: z.array(quest),
    pinned: quest,
    free: z.optional(z.boolean()),
  }),
  hunts: z.object({
    beaten: z.partialRecord(captain, z.object({ n: count, rank })),
    won: z.partialRecord(dungeon, count),
    camps: z.array(dungeon),
  }),
  book: z.object({
    found: z.array(z.enum(ENTRY_IDS as [EntryId, ...EntryId[]])),
    taken: z.array(z.enum(PRIZE_IDS as [PrizeId, ...PrizeId[]])),
    full: z.array(z.enum(BOOK_PAGE_IDS as [BookPageId, ...BookPageId[]])),
    stage: z.int().check(z.gte(0), z.lte(BOOK_STAGES.length)),
  }),
  finds: z.object({
    curios: z.array(z.enum(CURIO_IDS as [CurioId, ...CurioId[]])),
    minerals: z.partialRecord(z.enum(MINERAL_IDS as [MineralId, ...MineralId[]]), count),
  }),
});

const loot = z.object({
  goods: z.optional(goods),
  seeds: z.optional(count),
  gems: z.optional(count),
  plan: z.optional(z.enum(PIECE_IDS)),
  map: z.optional(z.literal(true)),
}) as unknown as z.ZodMiniType<Loot>;
const workQueue = z.object({
  queue: z.array(z.enum(JOB_IDS)),
  left: amount,
  twin: z.optional(z.object({ left: amount })),
  with: z.optional(z.array(z.array(z.enum(HEATED)))),
  out: z.array(good),
  overdue: z.optional(z.boolean()),
});
const veins = z.record(z.string(), count) as unknown as z.ZodMiniType<Record<string, number>>;
const outer = z.object({
  round: count,
  known: z.boolean(),
  felled: z.array(count),
  mined: z.array(count),
  veins,
});
const home = z.object({
  felled: z.array(count),
  mined: z.array(count),
  veins,
  planted: z.array(
    z.object({ x: place, z: place, kind: treeKind, size: amount, turn: z.number(), left: amount }),
  ),
  outer: z.partialRecord(z.enum(OUTER_IDS as [OuterId, ...OuterId[]]), outer),
  dungeons: z.object({ open: z.array(dungeon), found: z.array(dungeon), marked: z.array(dungeon) }),
  dock: goods,
  boat: z.nullable(
    z.object({
      id: z.enum(BOAT_IDS),
      x: place,
      z: place,
      heading: z.number(),
      level: count,
      damaged: z.boolean(),
    }),
  ),
  harbor: count,
  hero: z.nullable(z.object({ x: place, z: place, aboard: z.boolean() })),
  surprises: z.object({
    next: z.nullable(z.enum(['storm', 'trader', 'none'])),
    last: z.nullable(z.enum(['storm', 'trader'])),
    since: amount,
    day: count,
    calm: count,
    wreck: z.nullable(
      z.object({
        x: place,
        z: place,
        turn: z.number(),
        crates: z.array(z.int().check(z.gte(0), z.lt(CRATES.length))),
        chest: z.enum(['none', 'closed', 'open']),
      }),
    ),
    trader: z.nullable(
      z.object({
        deals: z.array(z.object({ give: goods, get: loot, left: count })),
        wares: z.nullable(z.array(z.object({ get: loot, coins: count, left: count }))),
        order: z.nullable(z.object({ give: goods, gems: count, index: count })),
        gift: z.nullable(loot),
        market: z.object({ bought: goods, wanted: z.array(z.enum(GOOD_IDS as [GoodId, ...GoodId[]])) }),
      }),
    ),
    treasure: z.nullable(z.object({ x: place, z: place })),
    plans: z.array(z.enum(PIECE_IDS)),
  }),
  village: z.object({ known: z.boolean() }),
  pieces: z.array(
    z.object({
      id: z.enum(PIECE_IDS),
      key: z.string(),
      x: place,
      z: place,
      turn: count,
      owner: z.optional(count),
      soil: z.optional(
        z.object({
          tilled: z.boolean(),
          crop: z.nullable(crop),
          left: amount,
          wet: z.boolean(),
          seeds: z.boolean(),
          perfect: z.boolean(),
        }),
      ),
      pot: z.optional(z.object({ n: count, left: amount })),
      furnace: z.optional(workQueue),
      loom: z.optional(workQueue),
      barn: z.optional(
        z.object({
          feed: count,
          treat: count,
          pen: z.optional(z.object({ squares: z.array(z.tuple([place, place])), gate: z.string() })),
          hatch: z.optional(z.boolean()),
          animals: z.array(
            z.object({
              name: z.string(),
              coat: count,
              pets: count,
              petted: z.boolean(),
              left: amount,
              ready: count,
              age: count,
              born: z.boolean(),
              mother: z.boolean(),
              carries: count,
              rests: count,
              warm: count,
              tookOver: z.boolean(),
              happy: z.boolean(),
            }),
          ),
          care: z.optional(
            z.object({
              by: z.nullable(z.union([helper, folk])),
              not: z.array(z.enum(FEED_IDS as [FeedId, ...FeedId[]])),
              brought: goods,
              used: goods,
            }),
          ),
        }),
      ),
      suit: z.optional(z.array(item)),
    }),
  ),
  plan: z.nullable(z.object({ x: place, z: place, turn: count })),
  loose: z.array(z.object({ what: z.enum([...GOOD_IDS, 'seed']), x: place, z: place })),
  helpers: z.array(
    z.object({
      id: helper,
      errand: z.nullable(z.object({ way, goods, left: amount })),
      tired: z.boolean(),
      choices: z.array(z.object({ way, goods })),
    }),
  ),
  promised: z.array(helper),
  works: z.object({
    levels: z.record(z.enum(UPGRADED_IDS), count),
    furnaces: count,
    mill: workQueue,
    fluxes: z.array(z.enum(FLUX_IDS)),
  }),
  fields: z.object({ crop, can: count, forSeeds: z.boolean() }),
  herds: z.object({ gone: z.array(count), milked: z.array(count) }),
  catching: z.object({
    hens: z.array(count),
    sheep: z.array(z.object({ x: z.number(), z: z.number(), gone: count })),
  }),
  deer: z.object({ gone: z.array(count), white: z.boolean() }),
  wild: z.object({ plants: z.array(z.object({ crop, x: place, z: place })), first: z.array(crop) }),
  fish: z.array(count),
  map: z.object({
    seen: z.string().check(z.regex(/^[0-9a-f]*$/)),
    found: z.array(z.enum(LANDMARK_IDS as [LandmarkId, ...LandmarkId[]])),
    stones: z.array(z.enum(WAYSTONE_IDS as [WaystoneId, ...WaystoneId[]])),
    regions: z.array(z.enum(REGION_IDS as [RegionId, ...RegionId[]])),
  }),
  quickMoves: z.object({ moves: count, left: amount }),
  autoWork: z.boolean(),
  knownPieces: z.nullable(z.array(z.enum(PIECE_IDS))),
  needsCamps: z.optional(z.boolean()),
  hearths: z.array(z.object({ x: place, z: place, wood: amount })),
  repairs: z.partialRecord(
    z.enum(LANDMARK_IDS as [LandmarkId, ...LandmarkId[]]),
    z.object({ step: count, left: goods, blows: count }),
  ),
  builds: z.array(
    z.object({
      id: z.enum([...LANDMARK_IDS, ...DUNGEON_IDS]),
      by: z.nullable(helper),
      time: amount,
      left: amount,
      meanwhile: z.nullable(quest),
    }),
  ),
  greatFires: z.partialRecord(
    z.enum(FIRE_IDS as [FireId, ...FireId[]]),
    z.object({ x: place, z: place, step: count, left: goods, blows: count }),
  ),
  elders: z.partialRecord(
    z.enum(WOOD_IDS),
    z.object({ spot: z.int().check(z.gte(0), z.lte(1)), left: count, found: z.boolean() }),
  ),
  bones: z.partialRecord(
    z.enum(BONE_IDS as [BoneId, ...BoneId[]]),
    z.object({ spot: z.int().check(z.gte(0), z.lte(1)), blows: count, found: z.boolean() }),
  ),
  kegs: count,
  mine: z.object({
    depth: amount,
    open: z.int().check(z.gte(1), z.lte(LAYERS.length)),
    at: z.int().check(z.gte(0), z.lt(LAYERS.length)),
    crew: z.array(z.union([helper, folk])),
    cart: goods,
    part: amount,
    dug: count,
    levels: z.object({
      picks: upTo('picks'),
      cart: upTo('cart'),
      lamps: upTo('lamps'),
      lift: upTo('lift'),
    }),
    lunch: amount,
    wall: z.nullable(count),
  }),
  orders: z.object({
    open: z.array(
      z.object({
        client: z.enum(CLIENT_IDS),
        needs: z.tuple([count, count]),
        coins: count,
        xp: count,
      }),
    ),
    pleased: z.array(z.enum(CLIENT_IDS)),
  }),
  folk: z.object({
    promised: z.array(folk),
    living: z.array(
      z.object({
        id: folk,
        done: count,
        favor: z.nullable(z.object({ index: count, n: count })),
        last: z.nullable(count),
      }),
    ),
  }),
});

const saveSchema = z.object({ settings, player, home });

export type Settings = z.infer<typeof settings>;
export type Quality = Settings['quality'];
export type CircleId = keyof Settings['circles'];
export interface SaveData extends GameState {
  settings: Settings;
}

/** A save with settings only gets a new game. */
export const parseSave = (data: unknown): SaveData =>
  saveSchema.parse(hasGame(data) ? data : { ...newGame(), ...(data as object) });

export const defaultSave = (): SaveData => ({
  settings: {
    music: LOUD,
    sound: LOUD,
    haptics: true,
    quality: 'auto',
    seaMap: true,
    leftHand: false,
    largeText: false,
    reminders: false,
    circles: { work: false, fishing: false, hens: false, hunting: false, fights: false },
  },
  ...newGame(),
});

export const migrations: Migrations = {
  // Version 1 was the campfire demo. Its settings still make sense; the game itself is new.
  1: (data) => ({ settings: (data as { settings: Settings }).settings }),
  2: forGames((save) => {
    const { stock } = (save as unknown as SaveV2).player;
    storagePerGood(stock);
    return save;
  }),
  3: forGames((save) => {
    riverIsland(save as unknown as SaveV3);
    return save;
  }),
  4: forGames((save) => {
    houseForTwo(save as unknown as SaveV4);
    return save;
  }),
  5: forGames((save) => {
    firstMorning(save as unknown as SaveV5);
    return save;
  }),
  6: forGames((save) => {
    goalsToQuests(save as unknown as SaveV6);
    return save;
  }),
  7: forGames((save) => {
    riverAndKitchen(save as unknown as SaveV7);
    return save;
  }),
  8: forGames((save) => {
    largeIsland(save as unknown as SaveV8);
    return save;
  }),
  9: forGames((save) => {
    Object.assign(save.home, { dock: { wood: 40, stone: 20, bar: 6 }, raft: false, islets: {} });
    return save;
  }),
  10: forGames((save) => {
    helpersWithDuties(save as unknown as SaveV10);
    return save;
  }),
  11: forGames((save) => {
    ruins(save as unknown as SaveV11);
    return save;
  }),
  12: forGames((save) => {
    oneWorld(save as unknown as SaveV12);
    return save;
  }),
  13: forGames((save) => {
    strangers(save as unknown as SaveV13);
    return save;
  }),
  // Until version 14 the player could build anywhere.
  14: forGames((save) => {
    Object.assign(save.home, { needsCamps: true });
    return save;
  }),
  15: forGames((save) => {
    shorterDays(save as unknown as SaveV15);
    return save;
  }),
  // Version 17 knows more goods, tools and things to build. What skills open follows from the XP.
  16: (data) => data,
  17: forGames((save) => {
    Object.assign(save.home, { plan: null });
    return save;
  }),
  18: forGames((save) => {
    bronzeAge(save as unknown as SaveV18);
    return save;
  }),
  19: forGames((save) => {
    fishBook(save as unknown as SaveV19);
    return save;
  }),
  // Version 21 also remembers what a furnace makes. Nothing was chosen before.
  20: forGames((save) => {
    Object.assign(save.home, { autoWork: true });
    return save;
  }),
  21: forGames((save) => {
    oldCaptain(save as unknown as SaveV21);
    return save;
  }),
  // Until version 23 every morning was the same.
  22: forGames((save) => {
    const surprises = { next: null, last: null, since: 0, day: 0, wreck: null, trader: null, treasure: null };
    Object.assign(save.home, { surprises: { ...surprises, plans: [] } });
    return save;
  }),
  // Until version 24 a furnace fed itself with one chosen metal.
  23: forGames((save) => {
    for (const { furnace } of (save as unknown as SaveV23).home.pieces) delete furnace?.makes;
    return save;
  }),
  // Version 25 brought the Great Fire. It takes a place where the player built nothing.
  24: forGames((save) => {
    Object.assign(save.home, { greatFire: null, folk: { promised: [], living: [] } });
    return save;
  }),
  // Until version 26 all rods were the same.
  25: forGames((save) => {
    const { player } = save as unknown as { player: { rod: boolean | number } };
    player.rod = player.rod ? 1 : 0;
    return save;
  }),
  26: (data) => {
    (data as { settings: { seaMap?: boolean } }).settings.seaMap = true;
    if (hasGame(data)) heavyPacks(data as unknown as SaveV26);
    return data;
  },
  // Until version 28 nobody worked the land.
  27: forGames((save) => {
    const { player, home } = save as unknown as SaveV27;
    player.gear.hoe = 0;
    player.xp.farming = 0;
    player.crops = {};
    home.fields = { crop: 'carrot', can: 0 };
    return save;
  }),
  // Until version 29 whoever was past the first tools never heard of farming. Now it is their next quest, once.
  28: forGames((save) => {
    const { quests } = (save as unknown as SaveV28).player;
    const next = ['hoe', 'field', 'carrots'].find((id) => !quests.done.includes(id));
    if (next && quests.done.includes('forge')) quests.pinned = next;
    return save;
  }),
  // Until version 30 levels took about half the XP. Everyone keeps the levels they have.
  29: forGames((save) => {
    const { xp } = (save as unknown as SaveV29).player;
    for (const [skill, n] of Object.entries(xp)) xp[skill] = slowerLevels(n);
    return save;
  }),
  // Until version 31 seeds were free. The first ones of every crop grow on Homestead Isle now.
  30: forGames((save) => {
    const { home } = save as unknown as SaveV30;
    home.fields.forSeeds = false;
    home.wild = { plants: [], first: [] };
    for (const { soil } of home.pieces) if (soil) soil.seeds = false;
    return save;
  }),
  // Until version 32 every second surprise was a storm, and nobody counted the nights in between.
  31: forGames((save) => {
    Object.assign((save as { home: { surprises: object } }).home.surprises, { calm: 0 });
    return save;
  }),
  // Until version 33 the build menu did not mark what is new.
  32: forGames((save) => {
    Object.assign(save.home, { knownPieces: null });
    return save;
  }),
  // Until version 34 campfires burned by themselves. They start with wood for a few days.
  33: forGames((save) => {
    Object.assign(save.home, { hearths: [] });
    return save;
  }),
  // Until version 35 every furnace had the price of the first. Whoever has more of them keeps their places.
  34: forGames((save) => {
    keepFurnaces(save as unknown as SaveV34);
    return save;
  }),
  35: forGames((save) => {
    levelsForMetals(save as unknown as SaveV35);
    goldToSteel(save as unknown as SaveV35);
    return save;
  }),
  // Until version 37 landmarks and the gate were finished with the last piece of material.
  36: forGames((save) => {
    Object.assign(save.home, { builds: [] });
    return save;
  }),
  // Until version 38 the islands were an eighth as large. Everything the player has stands where it stood.
  37: forGames((save) => {
    const { home } = save as unknown as SaveV37;
    home.quickMoves = { moves: 0, left: 0 };
    home.map.stones = [];
    home.map.seen = onLargestMap(home.map.seen);
    return save;
  }),
  // Until version 39 the trader came to the dock for a day. Now their stall is in the village.
  38: forGames((save) => {
    const { home } = save as unknown as SaveV38;
    home.village = { known: false };
    home.surprises.trader = null;
    if (home.surprises.next === 'trader') home.surprises.next = 'none';
    return save;
  }),
  // Until version 40 rocks lay everywhere and gave something once. Now they lie together in mining sites.
  39: forGames((save) => {
    miningSites(save as unknown as SaveV39);
    return save;
  }),
  // Until version 41 every quest was open from the first morning on. Whoever chose for themselves goes on like that.
  40: forGames((save) => {
    const { player, home } = save as unknown as SaveV40;
    player.quests.free = player.quests.done.includes('forge');
    // The hearth takes half of what it did.
    const { greatFire: fire } = home;
    if (fire?.step === 1) for (const good in fire.left) fire.left[good] = Math.ceil(fire.left[good]! / 2);
    return save;
  }),
  // Until version 42 a bar took seconds. What was in a furnace is done, instead of taking minutes now.
  41: forGames((save) => {
    for (const { furnace } of (save as unknown as SaveV41).home.pieces)
      if (furnace?.queue.length) furnace.overdue = true;
    return save;
  }),
  // Until version 43 there was only one kind of anvil.
  42: forGames((save) => {
    (save as unknown as SaveV42).home.works.levels.anvil = 0;
    return save;
  }),
  43: forGames((save) => {
    toolsToItems(save as unknown as SaveV43);
    return save;
  }),
  // Until version 45 a mining site had a few veins of ten loads. Now it has one large one of thirty.
  44: forGames((save) => {
    largeVeins(save as unknown as SaveV44);
    return save;
  }),
  // Until version 46 there were no cows.
  45: forGames((save) => {
    (save.home as { herds?: object }).herds = { gone: [], milked: [] };
    return save;
  }),
  // Until version 47 there was one skill for every fight. Whoever was good in one is as good with a sword.
  46: forGames((save) => {
    const { xp } = (save as unknown as SaveV46).player;
    Object.assign(xp, { swords: xp.combat, archery: 0, crafting: 0 });
    return save;
  }),
  // Until version 48 nobody could cast a spell, or weave.
  47: forGames((save) => {
    const { player, home } = save as unknown as SaveV47;
    player.xp.magic = 0;
    home.works.levels.loom = 0;
    return save;
  }),
  // Until version 49 nobody knew how deep the lost mine goes.
  48: forGames((save) => {
    (save.home as { mine?: object }).mine = {
      depth: 0,
      open: 1,
      at: 0,
      crew: [],
      cart: {},
      part: 0.75,
      dug: 0,
      levels: { picks: 0, cart: 0, lamps: 0, lift: 0 },
      lunch: 0,
      wall: null,
    };
    return save;
  }),
  // Until version 50 there was one Great Fire.
  49: forGames((save) => {
    const home = save.home as unknown as { greatFire?: object | null; greatFires?: object };
    home.greatFires = home.greatFire ? { home: home.greatFire } : {};
    delete home.greatFire;
    return save;
  }),
  // Until version 51 no animals lived with the player. Who has none needs nothing new.
  50: forGames((save) => save),
  // Until version 52 sound and music were on or off.
  51: (data) => {
    const { settings } = data as { settings: Record<string, unknown> };
    for (const key of ['sound', 'music'])
      if (typeof settings[key] === 'boolean') settings[key] = settings[key] ? LOUD : 0;
    Object.assign(settings, { leftHand: false, largeText: false, reminders: false });
    return data;
  },
  // Until version 53 nobody counted short rests.
  52: forGames((save) => {
    Object.assign((save as SaveV52).player.energy, { rests: 0 });
    return save;
  }),
  // Until version 54 nobody looked after the animals. Who has no keeper needs nothing new.
  53: forGames((save) => save),
  // Until version 55 there were no capes and no collection book. What the player has is written down when the game opens.
  54: forGames((save) => {
    gloryOf(save as unknown as SaveV54);
    return save;
  }),
  // Until version 56 there were no deer.
  55: forGames((save) => {
    const { player, home } = save as SaveV55;
    Object.assign(player.xp, { hunting: 0 });
    Object.assign(home, { deer: { gone: [], white: false } });
    return save;
  }),
  // Until version 57 animals grew up in minutes and lived forever. Their pens are laid out when the game opens.
  56: forGames((save) => {
    agingAnimals(save as unknown as SaveV56);
    return save;
  }),
  // Until version 58 traders bought only gear. Everything costs about four times as many coins now.
  57: forGames((save) => {
    dearerCoins(save as unknown as SaveV57);
    return save;
  }),
  // Until version 59 helpers gathered by themselves. Now they fetch what the player chooses.
  58: forGames((save) => {
    errandsInstead(save as unknown as SaveV58);
    return save;
  }),
  // Until version 60 the skeletons came in waves, beyond a gate beside the first camp.
  59: forGames((save) => {
    intoDungeons(save as unknown as SaveV59);
    return save;
  }),
  // Until version 61 every activity but fishing had its circle, and nobody could choose.
  60: (data) => {
    Object.assign((data as { settings: object }).settings, {
      circles: { work: false, fishing: false, hens: false, hunting: false, fights: false },
    });
    return data;
  },
  // Until version 62 trees and rocks gave only wood and ore, and the book had 244 places.
  61: forGames((save) => {
    richerWoods(save as unknown as SaveV61);
    return save;
  }),
  // Until version 63 every copy of an item was plain. A copy without a grade still is, so nothing has to change.
  62: (data) => data,
  // Until version 64 nothing went into a furnace with the ore, and nobody ordered anything.
  63: forGames((save) => {
    const { home } = save as unknown as SaveV63;
    Object.assign(home.works, { fluxes: [] });
    Object.assign(home, { orders: { open: [], pleased: [] } });
    return save;
  }),
  // Until version 65 every trip began at the stairs, because no dungeon had a campfire.
  64: forGames((save) => {
    (save as unknown as { player: { hunts: { camps?: string[] } } }).player.hunts.camps = [];
    return save;
  }),
};

interface SaveV58 {
  player: { stock: { chest: Record<string, number>; hasChest: boolean } };
  home: {
    helpers: { id: string; ready?: Record<string, number>; duties?: string[] }[];
    brought?: unknown;
  };
}
/** What they gathered and did not bring in yet goes in the chest. */
function errandsInstead({ player: { stock }, home }: SaveV58): void {
  for (const { ready } of home.helpers)
    for (const [good, n] of Object.entries(ready ?? {}))
      if (stock.hasChest && n >= 1) stock.chest[good] = (stock.chest[good] ?? 0) + Math.floor(n);
  Object.assign(home, {
    helpers: home.helpers.map(({ id }) => ({ id, errand: null, tired: false, choices: [] })),
  });
  delete home.brought;
}

interface SaveV63 {
  home: { works: object };
}
interface SaveV61 {
  player: {
    book: { found: string[]; taken: string[]; full?: string[]; stage?: number };
    finds?: object;
    quests: { counts: Record<string, number> };
  };
  home: {
    elders?: object;
    bones?: object;
    kegs?: number;
    pieces: { pot?: { fish?: number; n?: number; left: number } }[];
  };
}
/** Places on each page of the book, before there was more to find. */
const PAGES_V61: Record<string, number> = {
  fish: 26,
  crops: 7,
  meals: 22,
  animals: 15,
  materials: 22,
  stones: 7,
  gear: 26,
  home: 54,
  trophies: 9,
  places: 41,
  friends: 11,
  fires: 4,
};
/** What was full stays full, although there is more to find now. */
function richerWoods({ player, home }: SaveV61): void {
  const { found, taken } = player.book;
  const on = (page: string) => found.filter((id) => id.startsWith(`${page}:`)).length;
  player.book.full = Object.entries(PAGES_V61)
    .filter(([page, n]) => taken.includes(`page:${page}`) || on(page) >= n)
    .map(([page]) => page);
  const all = Object.values(PAGES_V61).reduce((sum, n) => sum + n, 0);
  player.book.stage = [0.25, 0.5, 0.75, 1].filter(
    (part, i) => found.length >= Math.ceil(part * all) || taken.includes(`book:${i}`),
  ).length;
  player.finds = { curios: [], minerals: {} };
  home.elders = {};
  home.bones = {};
  home.kegs = 0;
  for (const { pot } of home.pieces) {
    if (!pot) continue;
    pot.n = pot.fish ?? 0;
    delete pot.fish;
  }
}
interface SaveV59 {
  player: {
    quests: { counts: Record<string, number>; done: string[]; pinned: string };
    hunts: { prey?: string; beaten: Record<string, { rank: number }>; won?: Record<string, number> };
  };
  home: {
    gate?: Record<string, number>;
    builds: { id: string; meanwhile: string | null }[];
    dungeons?: { open: string[]; found: string[]; marked: string[] };
  };
}
/** In the order of their difficulty. Each captain in this list ruled every third one, a rank higher each time. */
const DUNGEONS_V60 = ['cellar', 'roots', 'chapel', 'amber', 'iron', 'sand', 'petal', 'ice', 'storm'];
const CAPTAINS_V60 = ['grumm', 'skitter', 'whisper'];
/** A quest about waves, and the one about a dungeon that is about as hard. */
const QUESTS_V60: Record<string, string> = {
  gate: 'rubble',
  wave2: 'dungeon1',
  wave5: 'dungeon2',
  wave10: 'dungeon5',
};
/** Whoever beat a captain keeps its trophy, and the dungeons where it is as strong as that count as beaten. */
function intoDungeons({ player: { quests, hunts }, home }: SaveV59): void {
  const won = DUNGEONS_V60.filter(
    (_, i) => (hunts.beaten[CAPTAINS_V60[i % 3]!]?.rank ?? 0) >= Math.floor(i / 3) + 1,
  );
  const open = new Set(won);
  if (home.gate && !Object.values(home.gate).some((n) => n > 0) && !home.builds.some((b) => b.id === 'gate'))
    open.add('cellar');
  home.dungeons = { open: [...open], found: [...open], marked: [] };
  delete home.gate;
  home.builds = home.builds.filter(({ id }) => id !== 'gate');
  delete hunts.prey;
  hunts.won = Object.fromEntries(won.map((id) => [id, 1]));

  const { counts } = quests;
  const deepest = won.length ? DUNGEONS_V60.indexOf(won.at(-1)!) + 1 : 0;
  const { wave = 0 } = counts;
  delete counts.wave;
  delete counts.gate;
  // A star for wave 16 stays a star.
  const best = wave >= 16 ? Math.max(8, deepest) : deepest;
  if (best) counts.dungeon = best;
  if (won.length) counts.dungeons = counts.delves = won.length;
  if (open.size) counts.cleared = counts.dungeonsfound = open.size;
  // A quest that is done stays done. Only wave 2 needed no captain.
  const now = (id: string) => QUESTS_V60[id] ?? id;
  quests.done = [...new Set(quests.done.filter((id) => id !== 'wave2' || won.length > 0).map(now))];
  quests.pinned = now(quests.pinned);
  for (const build of home.builds) if (build.meanwhile) build.meanwhile = now(build.meanwhile);
}

interface SaveV57 {
  player: { stock: { coins: number } };
  home: { surprises: { trader: { wares: null; market?: object } | null } };
}
/** What the player saved buys as much as before. New prices come with new things on the stall. */
function dearerCoins({ player: { stock }, home }: SaveV57): void {
  stock.coins *= 4;
  const { trader } = home.surprises;
  if (trader) Object.assign(trader, { wares: null, market: { bought: {}, wanted: [] } });
}

interface SaveV56 {
  player: { quests: { counts: Record<string, number> } };
  home: {
    pieces: { id: string; barn?: { treat?: number; animals: Record<string, unknown>[] } }[];
    catching?: object;
  };
}
/** Nights until each kind was grown up in version 57, and the seconds that it took before. */
const GROWN_V57: Record<string, [nights: number, seconds: number]> = {
  henhouse: [4, 1800],
  sheepfold: [8, 3600],
  cowshed: [10, 5400],
};
function agingAnimals({ home, player }: SaveV56): void {
  // Wild hens and sheep are all where they live.
  home.catching = { hens: [], sheep: [] };
  for (const { id, barn } of home.pieces) {
    if (!barn) continue;
    // Who has hens or sheep already does not have to catch the first one.
    const deed = { henhouse: 'catchhen', sheepfold: 'catchsheep' }[id];
    if (deed && barn.animals.length) player.quests.counts[deed] = 1;
    barn.treat = 0;
    const [nights, seconds] = GROWN_V57[id] ?? [4, 1800];
    barn.animals.forEach((animal, i) => {
      const left = Number(animal.grows) / seconds;
      delete animal.grows;
      Object.assign(animal, {
        // Not everybody is as old, or a whole family would leave on one day.
        age: left > 0 ? Math.floor((1 - Math.min(1, left)) * nights) : nights + i * 3,
        mother: i % 2 === 1,
        carries: 0,
        rests: id === 'henhouse' ? 0 : 2,
        warm: 0,
        tookOver: false,
        happy: false,
      });
    });
  }
}
interface SaveV55 {
  player: { xp: object };
  home: object;
}
interface SaveV52 {
  player: { energy: object };
}

interface SaveV47 {
  player: { xp: Record<string, number> };
  home: { works: { levels: Record<string, number> } };
}

interface SaveV46 {
  player: { xp: Record<string, number> };
}

interface SaveV44 {
  home: Mined & { outer: Record<string, Mined> };
}
interface Mined {
  mined: number[];
  veins: Record<string, number>;
}
/** Rocks have other numbers now, so what was mined means nothing. Only the stars and the islets are as they were. */
function largeVeins({ home }: SaveV44): void {
  const stars = 18;
  home.mined = home.mined.filter((i) => i < stars);
  home.veins = Object.fromEntries(Object.entries(home.veins).filter(([i]) => Number(i) < stars));
  for (const id of ['golden', 'frost', 'blossom']) {
    const land = home.outer[id];
    if (land) Object.assign(land, { mined: [], veins: {} });
  }
}
interface SaveV42 {
  home: { works: { levels: Record<string, number> } };
}
interface SaveV43 {
  player: {
    stock: { coins?: number };
    gear?: Record<string, number>;
    rod?: number;
    items?: object;
    quests: { counts: Record<string, number> };
  };
  home: { surprises: { trader: { wares?: null } | null } };
}
/** Until version 44 the player had one tier of every tool, and armour was one thing. It became five pieces. */
function toolsToItems({ player, home }: SaveV43): void {
  const { stock, gear = {}, rod = 0, quests } = player;
  const { armor = 0, ...tools } = gear;
  const worn: Record<string, { id: string }> = {};
  for (const [slot, tier] of Object.entries({ ...tools, rod }))
    if (tier) worn[slot] = { id: `${slot}${tier}` };
  if (armor) {
    for (const slot of ['helmet', 'plate', 'gloves', 'legs', 'boots']) worn[slot] = { id: `${slot}${armor}` };
    quests.counts.armor = 5;
  }
  player.items = { worn, bag: [], chest: [], hideHelmet: false };
  delete player.gear;
  delete player.rod;
  stock.coins = 0;
  if (home.surprises.trader) home.surprises.trader.wares = null;
}
interface SaveV41 {
  home: { pieces: { furnace?: { queue: string[]; overdue?: boolean } }[] };
}
interface SaveV40 {
  player: { quests: { done: string[]; free?: boolean } };
  home: { greatFire: { step: number; left: Record<string, number> } | null };
}
type AnyGame = { player: object; home: object };
function hasGame(data: unknown): data is AnyGame {
  return typeof data === 'object' && data !== null && 'player' in data;
}
/** For changes to the game itself. Saves without one pass through. */
function forGames(change: (save: AnyGame) => unknown): (data: unknown) => unknown {
  return (data) => (hasGame(data) ? change(data) : data);
}

interface SaveV39 {
  home: Land & { outer: Record<string, Land> };
}
interface Land {
  mined: number[];
  veins?: object;
}
/** All rocks lie in new places, so what was mined means nothing. Only the stars and the islets are as they were. */
function miningSites({ home }: SaveV39): void {
  const [first, last] = [359, 376];
  home.mined = home.mined.filter((i) => i >= first && i <= last).map((i) => i - first);
  home.veins = {};
  for (const [id, land] of Object.entries(home.outer)) {
    if (['golden', 'frost', 'blossom'].includes(id)) land.mined = [];
    land.veins = {};
  }
}
interface SaveV38 {
  home: { village?: object; surprises: { next: string | null; trader: object | null } };
}
interface SaveV37 {
  home: { quickMoves?: object; map: { seen: string; stones?: string[] } };
}
/** From 110 by 110 squares to 220 by 220 of the same size, that start further out. */
function onLargestMap(seen: string): string {
  if (!seen) return '';
  const [before, now, right, down] = [110, 220, 39, 45];
  const digits = new Uint8Array(now ** 2 / 4);
  for (let i = 0; i < before ** 2; i++) {
    if (!((parseInt(seen[i >> 2] ?? '0', 16) >> (i & 3)) & 1)) continue;
    const at = (Math.floor(i / before) + down) * now + (i % before) + right;
    digits[at >> 2]! |= 1 << (at & 3);
  }
  return Array.from(digits, (digit) => digit.toString(16)).join('');
}

/** Until version 36 smelting was a part of smithing, and no metal asked for a level or for strength. */
interface SaveV35 {
  player: {
    quests: { counts: Record<string, number>; done: string[]; pinned: string };
    xp: Record<string, number>;
    gear: Record<string, number>;
    stock: Record<'pack' | 'chest' | 'hold', Record<string, number>> & {
      isles: Record<string, Record<string, number>>;
    };
  };
}
/** Everyone is at least as good as what they could make and hold already, so they go on where they were. */
function levelsForMetals({ player: { xp, gear, stock, quests } }: SaveV35): void {
  const xpFor = (level: number) => {
    let sum = 0;
    for (let steps = 0; steps < level - 1; steps++)
      sum += Math.round(50 * 1.2 ** Math.min(steps, 8) * 1.1 ** Math.max(0, steps - 8));
    return sum;
  };
  const atLeast = (skill: string, level: number) => (xp[skill] = Math.max(xp[skill] ?? 0, xpFor(level)));
  const { counts } = quests;
  const best = Math.max(...Object.values(gear));
  const places = [stock.pack, stock.chest, stock.hold, ...Object.values(stock.isles)];
  const had = (good: string, ore: string) => !!counts[ore] || places.some((goods) => goods[good]);
  const smith = xp.smithing ?? 0;
  // The best metal that they could work with: iron took no level at all, gold and crystal did.
  const metals = [
    [6, had('crystal', 'crystal') && smith >= xpFor(16)],
    [5, had('goldbar', 'gold') && smith >= xpFor(9)],
    [4, had('ironbar', 'iron')],
    [3, had('bronzebar', 'tin')],
  ] as const;
  const tier = Math.max(best, metals.find(([, could]) => could)?.[0] ?? 0);
  const melted = had('goldbar', 'gold') ? Math.max(tier, 5) : tier;
  xp.smelting = smith;
  atLeast('smelting', [1, 1, 1, 10, 20, 30, 30][melted]!);
  atLeast('smithing', [1, 1, 1, 13, 25, 35, 45][tier]!);
  atLeast('carrying', [1, 1, 1, 5, 10, 15, 20][tier]!);
}

/** Gold and crystal gear became steel and froststeel. It is as good as before, so only the quests change. */
function goldToSteel({ player: { quests } }: SaveV35): void {
  const { counts } = quests;
  for (const [old, now] of [
    ['forge:gold', 'forge:steel'],
    ['forge:crystal', 'forge:froststeel'],
  ] as const) {
    if (counts[old]) counts[now] = counts[old];
    delete counts[old];
  }
  const names: Record<string, string> = { gilded: 'steel', frosted: 'froststeel' };
  quests.done = quests.done.map((id) => names[id] ?? id);
  quests.pinned = names[quests.pinned] ?? quests.pinned;
}

interface SaveV34 {
  player: { quests: { counts: Record<string, number> } };
  home: { pieces: { furnace?: object }[]; works?: object };
}
function keepFurnaces({ player, home }: SaveV34): void {
  const furnaces = home.pieces.filter(({ furnace }) => furnace).length;
  if (furnaces > 1) player.quests.counts.secondfurnace = 1;
  home.works = {
    levels: { furnace: 0, mill: 0 },
    furnaces: Math.max(1, furnaces),
    mill: { queue: [], left: 0, out: [] },
  };
}
interface SaveV30 {
  home: { fields: { forSeeds?: boolean }; wild?: object; pieces: { soil?: { seeds?: boolean } }[] };
}
interface SaveV29 {
  player: { xp: Record<string, number> };
}
/** The XP for the same level, just as far along the next one. */
function slowerLevels(xp: number): number {
  const before = (steps: number) => Math.round(50 * 1.1 ** steps);
  const now = (steps: number) => Math.round(50 * 1.2 ** Math.min(steps, 8) * 1.1 ** Math.max(0, steps - 8));
  let steps = 0;
  let sum = 0;
  while (xp >= before(steps)) {
    xp -= before(steps);
    sum += now(steps);
    steps += 1;
  }
  return sum + Math.floor((xp / before(steps)) * now(steps));
}

interface SaveV28 {
  player: { quests: { done: string[]; pinned: string } };
}
interface SaveV27 {
  player: { gear: Record<string, number>; xp: Record<string, number>; crops?: object };
  home: { fields?: object };
}
/** Until version 27 a backpack held a full stock of everything, and boats carried only the player. */
interface SaveV26 {
  player: {
    stock: { pack: Record<string, number>; chest: Record<string, number>; hasChest: boolean };
    xp: Record<string, number>;
  };
  home: { boat: object | null };
}
/** Whoever has a chest finds everything in it, also when that is more than it holds. */
function heavyPacks({ player: { stock, xp }, home }: SaveV26): void {
  if (stock.hasChest) {
    for (const [good, n] of Object.entries(stock.pack)) stock.chest[good] = (stock.chest[good] ?? 0) + n;
    stock.pack = {};
  }
  Object.assign(stock, { isles: {}, hold: {} });
  xp.carrying = 0;
  if (home.boat) Object.assign(home.boat, { level: 0, damaged: false });
  Object.assign(home, { harbor: 0 });
}

interface SaveV23 {
  home: { pieces: { furnace?: { makes?: string } }[] };
}

/** Until version 2, one limit was shared by all goods: 10, 30, 60, 120 or 240. */
interface SaveV2 {
  player: {
    stock: {
      pack: Partial<Record<string, number>>;
      chest: Partial<Record<string, number>>;
      chestLevel?: number;
      hasChest?: boolean;
      upgrades?: Record<string, number>;
    };
  };
}
/** Every bought chest level becomes an upgrade for all goods, and nothing the player owns gets lost. */
function storagePerGood(stock: SaveV2['player']['stock']): void {
  const { chestLevel = 0, pack, chest } = stock;
  delete stock.chestLevel;
  stock.hasChest = chestLevel > 0;
  stock.upgrades = {};
  if (!chestLevel) return;
  for (const good of ['wood', 'stone', 'ore', 'bar', 'iron', 'ironbar']) {
    const owned = (pack[good] ?? 0) + (chest[good] ?? 0);
    let upgrades = chestLevel - 1;
    while (20 * 2 ** upgrades < owned) upgrades += 1;
    if (upgrades) stock.upgrades[good] = upgrades;
  }
}

/** Until version 3 the first tools were made of sticks, and the island had no river. */
interface SaveV3 {
  player: {
    stock: { pack: Record<string, number>; chest: Record<string, number>; hasChest: boolean };
    gear: { axe: number; pick: number };
    best: number;
    goals: { index: number; count: number; early: Record<string, number> };
  };
  home: { felled: number[]; mined: number[]; loose: { what: string }[] };
}
const GOALS_V3 =
  'axe tree chest pick stone gate wave furnace bar anvil forge room helper plant wave iron armor wave'.split(
    ' ',
  );
/** Wild trees and rocks stand elsewhere now, so the old lists of what is gone mean nothing. */
function riverIsland({ player, home }: SaveV3): void {
  const { stock, gear, goals } = player;
  delete stock.pack.stick;
  delete stock.chest.stick;
  home.loose = home.loose.filter((l) => l.what !== 'stick');
  home.felled = [];
  home.mined = [];
  // The house now comes before the gate. What was done already counts when its goal comes up.
  const past = goals.index;
  if (past > 12) return;
  for (const id of GOALS_V3.slice(0, past)) goals.early[id] = id === 'bar' ? 3 : 1;
  goals.early.wave = player.best;
  if (stock.hasChest) goals.early.chest = 1;
  const now = !gear.axe ? 'flint' : !past ? 'tree' : !gear.pick ? 'pick' : past < 5 ? 'stone' : 'room';
  goals.index = ['flint', 'tree', 'pick', 'stone', 'chest', 'room'].indexOf(now);
  goals.count = goals.early[now] ?? 0;
}

/** Until version 4 the first bed brought a helper. Now it is the player's own, and a helper needs a second house. */
interface SaveV4 {
  player: { goals: { index: number; count: number; early: Record<string, number> } };
  home: { helpers: number };
}
function houseForTwo({ player: { goals }, home }: SaveV4): void {
  if (home.helpers) Object.assign(goals.early, { bed: 1, helper: 1 });
  if (goals.index === 6) goals.count = home.helpers ? 1 : 0;
  // The goal of a second house comes before the furnace.
  if (goals.index >= 9) goals.index += 1;
}

/** Until version 5 the day was a clock. Everyone wakes up fresh. */
interface SaveV5 {
  player: { clock?: number; energy?: object; goals: { index: number; early: Record<string, number> } };
  home: { brought?: number };
}
function firstMorning({ player, home }: SaveV5): void {
  delete player.clock;
  player.energy = { left: 600, nights: 0 };
  home.brought = 0;
  // Sleeping is a goal of its own, right after the bed.
  if (player.goals.index >= 7) player.goals.index += 1;
}

/** Until version 6 there was one list of goals in a fixed order. */
interface SaveV6 {
  player: {
    best?: number;
    goals?: { index: number; count: number; early: Record<string, number> };
    quests?: { counts: Record<string, number>; done: string[]; pinned: string };
  };
  home: { helpers: number };
}
/** The quest, the deed that it counts and how often. The furnace and the anvil are part of other quests now. */
const GOALS_V6: readonly (readonly [quest: string, deed: string, n: number])[] = [
  ['flint', 'flint', 1],
  ['tree', 'tree', 1],
  ['pick', 'pick', 1],
  ['stone', 'stone', 1],
  ['chest', 'chest', 1],
  ['room', 'room', 1],
  ['bed', 'bed', 1],
  ['sleep', 'sleep', 1],
  ['gate', 'gate', 1],
  ['wave2', 'wave', 2],
  ['helper', 'helper', 1],
  ['', 'furnace', 1],
  ['smelt', 'bar', 3],
  ['', 'anvil', 1],
  ['forge', 'forge', 1],
  ['', 'plant', 1],
  ['wave5', 'wave', 5],
  ['iron', 'iron', 1],
  ['armor', 'armor', 1],
  ['wave10', 'wave', 10],
];
function goalsToQuests({ player, home }: SaveV6): void {
  const { goals, best = 0 } = player;
  const { index, count, early } = goals ?? { index: 0, count: 0, early: {} };
  delete player.goals;
  delete player.best;
  const counts: Record<string, number> = { ...early };
  const atLeast = (deed: string, n: number) => {
    if (n) counts[deed] = Math.max(counts[deed] ?? 0, n);
  };
  const past = GOALS_V6.slice(0, index);
  for (const [, deed, n] of past) atLeast(deed, n);
  const now = GOALS_V6[index];
  if (now) atLeast(now[1], count);
  atLeast('wave', best);
  atLeast('helper', home.helpers);
  if (counts.plant) atLeast('seed', 1);
  delete counts.furnace;
  delete counts.anvil;
  const done = past.map(([quest]) => quest).filter(Boolean);
  player.quests = { counts, done, pinned: now?.[0] || 'beyond' };
}

/** Until version 7 there were no fish. */
interface SaveV7 {
  player: { rod?: boolean; xp: Record<string, number>; energy: { meals?: number } };
  home: { fish?: number[] };
}
function riverAndKitchen({ player, home }: SaveV7): void {
  player.rod = false;
  Object.assign(player.xp, { fishing: 0, cooking: 0 });
  player.energy.meals = 0;
  home.fish = [5, 5, 5];
}

/** Until version 8 the island was small. The home stays where it is, and wild trees and rocks stand elsewhere. */
interface SaveV8 {
  home: { felled: number[]; mined: number[]; map?: object };
}
function largeIsland({ home }: SaveV8): void {
  home.felled = [];
  home.mined = [];
  home.map = { seen: '', found: [], regions: [] };
}

/** Until version 10 helpers brought only wood, and there was just a number of them. */
interface SaveV10 {
  home: { helpers: unknown; logsWaiting?: number; brought: unknown };
}
function helpersWithDuties({ home }: SaveV10): void {
  const { helpers, logsWaiting, brought } = home;
  home.helpers = Array.from({ length: helpers as number }, (_, i) => ({
    duties: ['wood', 'stone', 'ore', 'iron'],
    ready: i ? {} : { wood: logsWaiting },
  }));
  home.brought = brought ? { wood: brought } : {};
  delete home.logsWaiting;
}

/** Until version 11 landmarks only had to be found. Those that were found can be repaired right away. */
interface SaveV11 {
  player: { quests: { counts: Record<string, number> } };
  home: { map: { found: string[] }; repairs?: object };
}
function ruins({ player, home }: SaveV11): void {
  home.repairs = {};
  for (const id of home.map.found) player.quests.counts[`found:${id}`] = 1;
}

/** Until version 12 the map showed one island and four islets, and the only boat was a raft. */
interface SaveV12 {
  home: {
    raft?: boolean;
    islets?: object;
    boat?: object | null;
    hero?: null;
    outer?: object;
    map: { seen: string };
  };
}
function oneWorld({ home }: SaveV12): void {
  home.boat = home.raft ? { id: 'raft', x: -40.52, z: 29.85, heading: -0.274 } : null;
  home.hero = null;
  home.outer = home.islets ?? {};
  delete home.raft;
  delete home.islets;
  home.map.seen = onLargerMap(home.map.seen);
}
/** Until version 15 a day took ten minutes, and meals were only counted. Everyone wakes up fresh. */
interface SaveV15 {
  player: { energy: object };
}
function shorterDays({ player }: SaveV15): void {
  Object.assign(player.energy, { left: 240, meals: [] });
}
/** The old map had 50 by 50 squares. The new one has 110 by 110 of the same size, and starts further out. */
function onLargerMap(seen: string): string {
  if (!seen) return '';
  const [before, now, right, down] = [50, 110, 30, 26];
  const digits = new Uint8Array(now ** 2 / 4);
  for (let i = 0; i < before ** 2; i++) {
    if (!((parseInt(seen[i >> 2] ?? '0', 16) >> (i & 3)) & 1)) continue;
    const at = (Math.floor(i / before) + down) * now + (i % before) + right;
    digits[at >> 2]! |= 1 << (at & 3);
  }
  return Array.from(digits, (digit) => digit.toString(16)).join('');
}

/** Until version 18 iron came right after copper. Now bronze is in between, and everyone keeps their tools. */
interface SaveV18 {
  player: {
    gear: Record<string, number>;
    quests: { counts: Record<string, number>; done: string[]; pinned: string };
  };
}
function bronzeAge({ player: { gear, quests } }: SaveV18): void {
  for (const [id, tier] of Object.entries(gear)) if (tier >= 3) gear[id] = tier + 1;
  // Whoever breaks iron already has nothing to learn from bronze.
  if (gear.pick! >= 4) {
    quests.counts['forge:bronze'] = 1;
    quests.done.push('bronze');
  } else if (quests.pinned === 'iron') quests.pinned = 'bronze';
}

/** Until version 21 every captain was the same, and beating one was only counted as a wave. */
interface SaveV21 {
  player: { quests: { counts: Record<string, number> }; hunts?: unknown };
}
/** The captain of before is Grumm now. Whoever beat it has its trophy, as good as the best wave. */
function oldCaptain({ player }: SaveV21): void {
  const { counts } = player.quests;
  const n = Math.floor((counts.wave ?? 0) / 5);
  const rank = Math.min(3, n);
  player.hunts = { prey: 'grumm', beaten: n ? { grumm: { n, rank } } : {} };
  if (n) counts.captains = 1;
  if (rank === 3) counts.golden = 1;
}

/** Until version 13 a second house brought a helper by itself. Now the player meets them first. */
interface SaveV13 {
  player: { quests: { counts: Record<string, number>; done: string[]; pinned: string } };
  home: { helpers: { id?: string }[]; promised?: string[] };
}
/** Helpers stay. Whoever had none yet can go and find Fern. */
function strangers({ player: { quests }, home }: SaveV13): void {
  home.helpers.forEach((helper, i) => (helper.id = ['fern', 'bram'][i]!));
  home.promised = [];
  quests.done = quests.done.filter((id) => id !== 'helper' && id !== 'helper2');
  if (home.helpers.length) {
    quests.counts.meet = 1;
    quests.done.push('meet', 'helper');
  } else delete quests.counts.helper;
  if (quests.pinned === 'helper' || quests.pinned === 'helper2') quests.pinned = 'meet';
}

/** Until version 19 a rod took only wood, and all fish were the same. Whoever has a rod keeps it. */
interface SaveV19 {
  player: {
    rod: boolean;
    fish?: object;
    quests: { counts: Record<string, number>; done: string[]; pinned: string };
  };
}
function fishBook({ player }: SaveV19): void {
  const { rod, quests } = player;
  player.fish = {};
  if (rod) {
    quests.counts.string = 1;
    if (quests.done.includes('sleep')) quests.done.push('string');
  } else if (quests.pinned === 'fish') quests.pinned = 'string';
}

/** Until version 55 some things were not counted. Feats start with what is certain from what was. */
interface SaveV54 {
  player: { items: object; book?: object; quests: { counts: Record<string, number> } };
}
function gloryOf({ player }: SaveV54): void {
  Object.assign(player.items, { cape: null });
  player.book = { found: [], taken: [] };
  const { counts } = player.quests;
  const sum = (...deeds: string[]) => deeds.reduce((n, deed) => n + (counts[deed] ?? 0), 0);
  const known = {
    load: sum('stone', 'tin', 'iron', 'gold', 'crystal', 'star'),
    bars: sum('bar'),
    cooked: sum('eat'),
  };
  for (const [deed, n] of Object.entries(known)) if (n) counts[deed] = n;
}
