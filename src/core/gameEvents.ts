import type {
  FinishId,
  VillagerId,
  BoatId,
  BookPageId,
  CapeId,
  CaptainId,
  BoneId,
  CurioId,
  GeodeId,
  MineralId,
  PotId,
  TreeFindId,
  WoodId,
  EntryId,
  GearId,
  CropId,
  DungeonId,
  ItemId,
  FireId,
  FolkId,
  HelperId,
  BaitId,
  FishId,
  GoodId,
  Goods,
  IsletId,
  JobId,
  LandmarkId,
  LivestockId,
  KeeperId,
  WaystoneId,
  LooseId,
  MealId,
  MinerId,
  MineUpgradeId,
  SetStone,
  StoneId,
  Needs,
  OuterId,
  PartId,
  QuarryId,
  Rank,
  WeaponId,
  SpellId,
  RegionId,
  SiteId,
  RepairMove,
  SkillId,
  SurpriseId,
  Loot,
  Tier,
  WayId,
} from './data';
import type { SailSetting } from './home/boat';
import type { Bed } from './home/fields';
import type { Neighbor } from './home/folk';
import type { Helper } from './home/helpers';
import type { KeeperWhy } from './home/keepers';
import type { WhyStays } from './home/livestock';
import type { Delivery } from './home/orders';
import type { Piece } from './home/pieces';
import type { Rock, Tree } from './home/plants';
import type { Stranger } from './home/strangers';
import type { Company } from './home/prey';
import type { Noticed, SoundId, WhyNoHunt } from './home/stalk';
import type { Station } from './home/works';
import type { BellSign, FittingId } from './dungeon/plan';
import type { Vec2 } from './math';
import type { PrizeId } from './rules/book';
import type { Room } from './rules/grid';
import type { Copy } from './rules/items';
import type { RoomState } from './rules/houses';
import type { Quest } from './rules/quests';
import type { Stroke } from './dungeon/bells';
import type { Foe, Warning } from './dungeon/foe';

export type HintId =
  | 'needs-axe'
  | 'needs-pickaxe'
  | 'needs-better-pickaxe'
  | 'needs-better-axe'
  | 'needs-level'
  | 'empty-can'
  | 'no-seeds';

/**
 * Everything the simulation reports. Rendering, sound, vibration, messages and saving hang on these,
 * so the rules never have to know about them. Payloads are for reading only.
 */
export interface GameEvents {
  /** Something the HUD shows or the save holds may be different. */
  changed: undefined;

  // The player
  /** `before` is the level that it was. */
  levelUp: { skill: SkillId; level: number; before: number };
  /** One or more feats for the mastery of a skill are done. Three stars give its cape, and five make a master. */
  starWon: { skill: SkillId; stars: number; before: number };
  capeWorn: { cape: CapeId | null };
  /** Something new stands in the collection book. */
  collected: { ids: EntryId[] };
  pageFull: { page: BookPageId };
  /** Another quarter of the whole book is full. */
  bookGrew: { stage: number };
  prizeTaken: { id: PrizeId; gems: number };
  /** The pinned quest came a step closer. */
  questCounted: undefined;
  /** `pinned` when it was the one on the screen. */
  questDone: { quest: Quest; pinned: boolean };
  /** Another quest is pinned now. */
  questNext: undefined;
  /** A chapter is done, and this one begins. After the last one it is null: from now on the player chooses. */
  chapterBegan: { chapter: number | null };
  /** The first steps ever: the coach mark can go. */
  walked: undefined;

  // Gathering
  treeHit: { tree: Tree; away: Vec2 };
  /** The last blow. The tree starts to fall and lands when `treeDown` comes. */
  treeFalls: { tree: Tree; away: Vec2; clean: boolean };
  treeDown: { tree: Tree; away: Vec2 };
  rockHit: { rock: Rock };
  /** Loads came out of a vein, mostly one, and there is more in it. */
  loadBreaks: { rock: Rock; n: number };
  /** The last load came out. */
  rockBreaks: { rock: Rock };
  /** Nearly through: a tap now fells it cleanly. */
  treeShakes: { tree: Tree };
  /** One piece of a deposit has a crack: a tap breaks it together with the one beside it. */
  pieceCracks: { rock: Rock };
  /** The player tapped one of them in time. */
  knackTapped: { at: Vec2; isTree: boolean };
  /** A keg of powder burns in a deposit, and bursts. */
  kegLit: { at: Vec2; seconds: number };
  kegBursts: { at: Vec2 };
  /** What was hidden in a tree that fell in the direction `away`. `first` for the first one of its kind. */
  treeGave: {
    at: Vec2;
    away: Vec2;
    find: TreeFindId;
    first: boolean;
    coins: number;
    curio: CurioId | null;
  };
  /** A round stone fell out of a deposit, and was opened at an anvil. */
  geodeFell: { at: Vec2; geode: GeodeId; first: boolean };
  geodeOpened: { at: Vec2; geode: GeodeId; mineral: MineralId; isNew: boolean; coins: number };
  /** `found` is how many elder trees the player knows now. */
  elderFound: { elder: WoodId; found: number };
  /** A blow on an elder tree. `part` is how far the next piece of heartwood is loose. */
  elderHit: { elder: WoodId; at: Vec2; part: number };
  heartwoodCut: { elder: WoodId; at: Vec2; left: number; first: boolean };
  /** Bones of a mammoth stick out of the ground. */
  bonesSeen: { bone: BoneId; first: boolean };
  /** `part` is how far they are out of the ground, 0 to 1, in steps. */
  boneDug: { bone: BoneId; at: Vec2; part: number };
  /** They are on their way to the village. `count` is how many stand there now. */
  boneFound: { bone: BoneId; at: Vec2; count: number; gems: number };
  /** Goods start to fly to the hero; `pickedUp` comes when they arrive. */
  gained: { what: LooseId; n: number };
  pickedUp: { what: LooseId };
  /** There is no room for more of this. */
  refused: { good: GoodId; packFull: boolean };
  /** What the hero cannot do yet: the tier of the tool, or the level that something takes. */
  hint: { id: HintId; tier?: Tier; needs?: Needs; good?: GoodId };
  /** Goods fly from one place to another. For the eye only: the stock has already changed. */
  tossed: {
    good: GoodId;
    from: Vec2 & { y: number };
    to: Vec2 & { y: number };
    height: number;
    delay: number;
  };

  // Making things
  toolMade: { gear: GearId; tier: Tier };
  forgeBlow: { at: Vec2 };
  /** Something lies in the coals, and waits for the hammer. */
  metalLaid: {
    item: ItemId;
    metal: Vec2;
    fire: Vec2;
    turn: number;
    look: { wood: WoodId; finish: FinishId } | null;
  };
  /** Something from Torben's book is done. */
  orderDone: Delivery & { at: Vec2 };
  /** `good` when it was gold. `n` of all `blows` were good. */
  hotBlow: { at: Vec2; good: boolean; late: boolean; n: number; blows: number };
  /** The player walked away from hot metal. Nothing was used up. */
  forgingLeft: undefined;
  /** `worn` when the hero put it on or took it in hand at once. */
  forged: { item: ItemId; worn: boolean; copy: Copy };
  /** Something from the gear bag was put on, or taken off. */
  itemWorn: { item: ItemId };
  itemTakenOff: { item: ItemId };
  gearChestOpened: undefined;
  itemSold: { item: ItemId; coins: number };
  goodsSold: { good: GoodId; n: number; coins: number };
  coinsSpent: { n: number };
  /** From one bar and some wood. `left` is for how many more there is enough. */
  arrowsFeathered: { at: Vec2; n: number; left: number };
  arrowsMade: { at: Vec2; n: number; left: number };
  runesMade: { at: Vec2; n: number; left: number };
  needleMade: undefined;
  practised: { at: Vec2; weapon: WeaponId };
  /** From one bar. `left` is how many more there are. */
  nailsMade: { at: Vec2; n: number; left: number };
  anvilOpened: undefined;
  autoWorkSet: { on: boolean };
  /** One more in the queue of a furnace or the mill, and the last one out of it again. */
  jobAdded: { station: Station; job: JobId };
  jobTaken: { station: Station; job: JobId };
  /** A bar or a sack is finished, and one that went to a chest. */
  jobsDone: { station: Station };
  jobStored: { station: Station; good: GoodId };
  /** The queue of a kind of station became longer. `isLargest` after the last upgrade. */
  stationGrown: { station: Station; places: number; isLargest: boolean };
  /** The anvil is better: each bar now has this chance to be saved. */
  anvilGrown: { piece: Piece; saves: number; isBest: boolean };
  /** Sand made more bars than went in. */
  barMore: { station: Station; good: GoodId; n: number };
  barsSaved: { at: Vec2; good: GoodId; n: number };
  gemsSpent: { at: Vec2; n: number };

  // Energy
  /** The player got a step more tired. The last step is exhausted. */
  tired: { stage: number };
  /** The player's house became more or less comfortable. */
  comfortChanged: { comfort: number; up: boolean };
  fellAsleep: undefined;
  satDown: undefined;
  /** A new day. `back` is who of the helpers came back in the night, `washedUp` what lies on the banks, `ore` what the mine sent. */
  morning: {
    day: number;
    back: HelperId[];
    washedUp: number;
    /** A star fell in the Highlands. */
    star: boolean;
    comfort: number;
    tide: IsletId[];
    ore: number;
    /** What came in the night. The first one of a real day is lucky. */
    surprise: { id: SurpriseId; lucky: boolean; chest: boolean; damaged: boolean } | null;
    /** What neighbours had for the player. */
    gifts: { id: FolkId; loot: Loot }[];
    /** Animals that were born at home. */
    born: { who: LivestockId; name: string; rare: boolean }[];
    /** Old ones that fell asleep for good, and who took their place. */
    passed: { who: LivestockId; name: string; heir: string }[];
    /** The storm rained on the fields. */
    watered: boolean;
  };

  // Campfires
  /** A piece of wood flies to a campfire, after `delay` seconds. */
  woodAdded: { at: Vec2; good: GoodId; delay: number };
  /** The player made a new fire where one went out. */
  campfireLit: { at: Vec2 };
  /** In the morning the fire beside the player's bed has wood for this many nights. With 0 it is out. */
  campfireLow: { nights: number };

  // Surprises
  /** Clouds gather for a storm in the night. */
  stormGathers: undefined;
  /** 0 is far away, 1 is close. */
  lightning: { near: number };
  crateHit: { at: Vec2; index: number; breaks: boolean };
  /** Instead of goods, for someone with no room for any. */
  gemsWashed: { at: Vec2; n: number };
  chestOpened: { at: Vec2; loot: Loot };
  traderTalks: undefined;
  traded: { loot: Loot };
  giftTaken: { loot: Loot };
  /** The player knows where a treasure lies. */
  mapFound: { at: Vec2 };
  /** `part` is how far the hole is, 0 to 1. */
  dug: { at: Vec2; part: number };
  treasureFound: { at: Vec2; loot: Loot };

  // The fields
  tilled: { bed: Bed };
  sown: { bed: Bed; crop: CropId };
  /** `first` for the first bed ever, when the player learns what it does. */
  watered: { bed: Bed; first: boolean };
  /** `last` when no other bed with this crop still grows. */
  cropRipe: { bed: Bed; crop: CropId; last: boolean };
  /** `n` pieces of `what` fall on the ground: the crop or its seeds. A perfect one gives twice as many. */
  harvested: { bed: Bed; crop: CropId; what: GoodId; n: number; perfect: boolean; doubled: boolean };
  /** Seeds from a wild crop. `first` when the player never found any. */
  wildPicked: { at: Vec2; crop: CropId; n: number; first: boolean };
  /** Free seeds of a crop that just opened wait on Homestead Isle. */
  wildCame: { crop: CropId; at: Vec2 };
  // Cows
  /** Something to hear from a herd close by. */
  cowMoos: { at: Vec2 };
  /** The first milk in the bucket, and then all of it. */
  cowMilking: { at: Vec2 };
  cowMilked: { at: Vec2; first: boolean };
  cowBumped: { at: Vec2 };
  // Catching: a rope for cows, a chase for hens, and sheep that walk ahead
  ropeThrown: { at: Vec2 };
  cowRoped: { at: Vec2; first: boolean };
  ropeSlips: { at: Vec2 };
  /** `first` until one lives at home. */
  henFlees: { at: Vec2; first: boolean };
  henStumbles: { at: Vec2 };
  /** Close enough to grab: the ring begins. */
  henClose: { at: Vec2 };
  /** Right now it can be caught. */
  henHops: { at: Vec2 };
  henSlips: { at: Vec2 };
  henCaught: { at: Vec2; why: WhyStays | null; first: boolean };
  henDown: { at: Vec2 };
  /** It jumped out of the arms, because the hero caught another one. */
  henEscapes: { at: Vec2 };
  sheepWalk: { at: Vec2; why: WhyStays | null; first: boolean };
  sheepScared: { at: Vec2; first: boolean };
  /** One from the wild lives with the player now. `isCrowded` when there are too many for young ones. */
  animalCaught: { at: Vec2; who: LivestockId; name: string; first: boolean; isCrowded: boolean };
  /** A hen cannot be put down in a pen that is full, or in the pen of others. */
  catchRefused: { why: 'full' | 'others' };
  // Animals at home
  animalCalls: { at: Vec2; who: LivestockId };
  /** `doubled` of the `n` pieces are a present of a good friend. */
  animalGave: {
    at: Vec2;
    who: LivestockId;
    good: GoodId;
    n: number;
    name: string;
    first: boolean;
  };
  /** `hearts` when that made another one, and otherwise 0. */
  animalPetted: { at: Vec2; who: LivestockId; name: string; hearts: number };
  /** The player changed the ground of their animals, or could not. */
  penChanged: { at: Vec2; what: 'added' | 'removed' | 'gate' };
  penRefused: { why: string };
  penDone: undefined;
  /** It moved to the village, which paid coins when it was born here. */
  /** The player took the meat of one in a pen. */
  animalTaken: { at: Vec2; who: LivestockId; name: string };
  animalLeft: { at: Vec2; who: LivestockId; name: string; coins: number };
  /** A crop flies to a trough, after `delay` seconds. */
  troughFilled: { at: Vec2; delay: number };
  cropChosen: undefined;
  /** `wasLow` when there was little left in it. */
  canFilled: { wasLow: boolean };

  // River and kitchen
  rodMade: undefined;
  floatLands: { at: Vec2 };
  /** The float jiggles: in a moment it goes under. */
  fishBites: { at: Vec2 };
  /** The float is pulled under water. Now a pull is perfect. */
  floatSinks: { at: Vec2 };
  /** The player pulled too early, or not in time. */
  fishGone: { at: Vec2; early: boolean; fight: 'slips' | 'lost' | null };
  /** A fish took the bait, on the hook or in a miss. `left` is how many the player still has. */
  baitUsed: { at: Vec2; bait: BaitId; left: number; caught: boolean };
  /** A big fish took a perfect pull, and fights on. */
  fishFights: { at: Vec2; first: boolean };
  /** Fish out of a pot by the water, or syrup out of a bucket. */
  potEmptied: { at: Vec2; pot: PotId; n: number };
  /** `left` is how many are still in this spot. */
  fishCaught: {
    at: Vec2;
    to: Vec2;
    fish: FishId;
    /** In centimeters. */
    size: number;
    /** The first of its kind, or the biggest so far. */
    news: 'new' | 'record' | null;
    left: number;
    /** Perfect catches in a row, with this one. */
    streak: number;
  };
  /** Gems came up instead of a fish. */
  gemsFished: { at: Vec2; to: Vec2; n: number; left: number; streak: number };
  kitchenOpened: undefined;
  cookingStarted: { meal: MealId };
  cooked: { meal: MealId; at: Vec2 };
  /** `left` is how many more meals the player can eat today. */
  ate: { meal: MealId; left: number };

  // The island
  regionEntered: { region: RegionId; isNew: boolean };
  /** `found` is how many the player knows now. */
  landmarkFound: { id: LandmarkId; found: number };
  /** An old stone lights up, and the player can move there from now on. */
  waystoneFound: { id: WaystoneId; found: number };
  /** The player finds the trading village, and later trades make it grow. */
  villageFound: undefined;
  villageGrew: { step: number };
  /** Someone who lives there says something to the player. */
  villagerSpeaks: { id: VillagerId };
  movedQuickly: { from: Vec2; to: Vec2; price: number };
  repairFed: { id: LandmarkId; good: GoodId };
  repairBlow: { id: LandmarkId; at: Vec2; move: RepairMove };
  /** `step` steps are done now. */
  repairStep: { id: LandmarkId; step: number; of: number };
  /** Everything is there, but nobody has time to build, or nobody lives with the player yet. */
  buildWaits: { id: SiteId };
  buildBegan: { id: SiteId; helper: Helper; seconds: number };
  siteBuilt: { id: SiteId; helper: Helper };
  helperBlow: { helper: Helper; site: SiteId; at: Vec2 };
  /** The landmark works again. `count` is how many do. */
  repaired: { id: LandmarkId; count: number };

  // The Deep Mine
  /** The player looks down the shaft. */
  mineOpened: undefined;
  minerSent: { id: MinerId; down: boolean };
  /** Somebody looks after a home for animals from now on, or not any more. */
  keeperChosen: { id: KeeperId; who: LivestockId; on: boolean };
  /** A keeper took what an animal had. */
  keeperTook: { at: Vec2; who: LivestockId; good: GoodId; n: number };
  /** And puts it in the chest, for the eye. */
  keeperBrought: { at: Vec2; goods: Goods };
  /** And a crop from the chest lands in a trough. */
  keeperFed: { at: Vec2; delay: number };
  /** Grain for the hens, or a brush for the others. Only for the eye. */
  keeperFusses: { at: Vec2; who: LivestockId };
  /** A hunt: how it starts and ends, and what the hunter and the animals notice. */
  huntStarts: { first: boolean };
  huntRefused: { why: WhyNoHunt };
  huntEnds: { why: 'left' | 'home' };
  /** Somebody somewhere made a sound. `at` is where the hunter thinks it came from. */
  preyHeard: { at: Vec2; away: number; sound: SoundId; white: boolean };
  twigSnaps: { at: Vec2 };
  /** A foot of the hunter comes down. `loud` is from 0 for the softest step to 1 for the loudest. */
  hunterSteps: { loud: number };
  /** It lifts its head, and it is sure that somebody is there. */
  preyLooks: { at: Vec2; by: Noticed };
  huntNoticed: { by: Noticed; quarry: QuarryId };
  /** Everybody who grazes together runs. */
  preyFlees: { at: Vec2; who: Company['who'] };
  huntDraws: undefined;
  /** The string is pulled and the bow holds still: an arrow would hit now. */
  bowSteady: undefined;
  bowLowered: undefined;
  arrowLoosed: { from: Vec2; to: Vec2; seconds: number; isHit: boolean; quarry: QuarryId };
  arrowMissed: { at: Vec2; from: Vec2 };
  /** `first` for the first one of its kind. */
  preyFell: { at: Vec2; quarry: QuarryId; first: boolean };
  /** Only what it gives is left. */
  preyGone: { at: Vec2; quarry: QuarryId };
  /** It was seen this morning, it bows to who came close, and it is gone. */
  whiteStagSeen: undefined;
  whiteStagBows: { at: Vec2; first: boolean };
  whiteStagLeaves: { at: Vec2 };
  /** There is nowhere for a cow to live. */
  cowStays: { why: WhyStays };
  keeperStuck: { id: KeeperId; who: LivestockId; why: KeeperWhy };
  /** One more piece in the cart. `isFirst` for the very first one. */
  mineDug: { good: GoodId; isFirst: boolean };
  /** For the eye: someone tips a load into the cart. */
  mineTipped: { at: Vec2 };
  mineFull: undefined;
  /** The crew stands before the wall to this layer. */
  mineWall: { layer: number };
  /** In the endless deep the crew found an old chest. */
  mineChest: { depth: number; stone: StoneId };
  mineEmptied: { goods: Goods };
  mineTippedOut: undefined;
  lunchPacked: undefined;
  mineImproved: { id: MineUpgradeId; level: number };
  /** The roof before the wall is held up, and the player can break it. */
  mineProps: undefined;
  wallBlow: { at: Vec2; left: number };
  layerOpened: { layer: number; stone: StoneId; gems: number };
  stoneSet: { item: ItemId; stone: SetStone };

  // The sea
  dockFed: { delivered: number };
  dockBuilt: undefined;
  boatBuilt: { boat: BoatId };
  boatUpgraded: { boat: BoatId; level: number; name: string };
  /** What a storm broke is whole again. */
  boatMended: { at: Vec2 };
  /** The wind starts to blow from another side. */
  windTurns: undefined;
  /** The player steers straight into the wind, for the first time this session. */
  windAgainst: undefined;
  /** More or less sail, or the crew rows backwards. */
  sailSet: { sail: SailSetting; more: boolean };
  helmSet: undefined;
  /** The boat goes in circles with nobody at the helm, for the first time this session. */
  goesRound: undefined;
  /** The player looks at what is on board. */
  holdOpened: undefined;
  harborGrown: { level: number };
  /** It was left on another shore, and lies at the dock again. */
  boatFetched: undefined;
  boarded: undefined;
  landed: { at: Vec2 };
  outerReached: { id: OuterId; isNew: boolean };
  /** The boat is as far out as it can go. */
  seaTooWide: { boat: BoatId };

  // Building
  ghostMoved: undefined;
  built: { piece: Piece };
  pieceMoved: { piece: Piece };
  pieceTaken: { piece: Piece };
  /** The wall behind a trophy is gone. */
  trophyFell: { piece: Piece };
  storageGrown: { good: GoodId; limit: number };
  roomClosed: { room: Room; state: RoomState };
  /** The player has a house with a bed. */
  playerMovedIn: undefined;
  /** The player has a house with a bed at one more campfire. */
  campOpened: undefined;
  seedPlanted: { at: Vec2 };
  treeGrown: { tree: Tree; from: number };
  /** The player chose where a house comes. */
  housePlanned: { at: Vec2 };

  // The ways down
  /** The player stands before one for the first time. */
  dungeonFound: { id: DungeonId };
  /** It is on the map now, without having been there. */
  dungeonMarked: { id: DungeonId };
  /** Nobody else has time for the rubble, so Rattle starts on it. */
  rattleDigs: { id: DungeonId; seconds: number };
  /** A blow of Rattle in the rubble. */
  rubbleBlow: { id: DungeonId; at: Vec2 };
  /** The way is free. */
  dungeonCleared: { id: DungeonId };
  /** What waits below, before the player goes down. */
  entranceOpened: { id: DungeonId };
  /** A small skeleton climbs up, calls, slips into the rubble, or goes back into the ground. */
  scoutCame: { id: DungeonId; at: Vec2 };
  scoutCalls: { at: Vec2 };
  scoutHome: { id: DungeonId };
  scoutSinks: { at: Vec2 };

  // Helpers
  /** Someone in the world has something to say. */
  strangerTalks: { stranger: Stranger<HelperId> };
  helperMovedIn: { helper: Helper };
  /** The player chose what they fetch, and they set out. */
  helperSent: { helper: Helper; way: WayId };
  /** They are back, and hold what they found for the player. */
  helperBack: { helper: Helper };
  /** The player took it. `over` is what the chest had no room for, which lies on the ground. */
  helperGave: { helper: Helper; goods: Goods; over: Goods };
  /** A helper with no way out was set free on the nearest open spot. */
  helperFreed: { from: Vec2; to: Vec2 };

  // The Great Fires and their villages
  /** The player came across the ruin of one on a far island. */
  fireFound: { fire: FireId };
  fireFed: { fire: FireId; good: GoodId };
  fireBlow: { fire: FireId; at: Vec2; move: RepairMove };
  /** `step` steps are done now. */
  fireStep: { fire: FireId; step: number; of: number };
  /** Everything was brought, but more people have to live here first. */
  fireWaits: { fire: FireId; folk: number };
  /** It burns, and the mist leaves the isle. `lit` is how many do now. */
  fireLit: { fire: FireId; lit: number };
  /** Someone of the old village camps on their isle. */
  folkCame: { id: FolkId };
  folkTalks: { id: FolkId };
  folkMovedIn: { neighbor: Neighbor };
  boardOpened: undefined;
  /** `hearts` is how many the neighbour has for the player now, and `up` when that is one more. */
  favorDone: { id: FolkId; gems: number; hearts: number; up: boolean };

  // In a dungeon
  /** The doors fall shut, and those who rest here climb up. */
  roomEntered: { room: number; isThrone: boolean };
  /** Everybody fell, and the door to the next room opens. */
  roomCleared: { room: number };
  /** The hero stands in a room without skeletons for the first time. */
  roomFound: { room: number };
  /** All plates of a room are down. Whoever did it before finds a little more. */
  puzzleSolved: { room: number; isNew: boolean };
  /** Nobody found it for a while, so Rattle shows where to push from, and where to. */
  puzzleHint: { from: Vec2; to: Vec2 };
  /** A heavy cask: a blow rolls it, it hits a wall, breaks, falls into a channel, or holds a plate down. */
  caskRolls: { at: Vec2 };
  /** Somebody pushed it a pace further. */
  caskPushed: { at: Vec2 };
  caskBumps: { at: Vec2 };
  caskBroken: { at: Vec2 };
  caskLost: { at: Vec2 };
  plateTaken: { at: Vec2 };
  /** A cracked wall, with a room behind it. */
  wallBroken: { at: Vec2 };
  /** A cask as large as a house, around the hammer of Grumm. */
  tunBroken: { at: Vec2 };
  /** A light jumped to the hero, into a flower, or back to where it came from. */
  lightMoved: { at: Vec2; to: 'hero' | 'flower' | 'back' };
  /** A bud opened beside the hero, or its light went out. */
  budOpened: { at: Vec2 };
  budClosed: { at: Vec2 };
  /** A captain landed in the light of a bud, and sees nothing for a while. */
  foeDazzled: { foe: Foe };
  /** Somebody struck a bell: one of a song, one that moves water, or one that stops everybody. */
  bellRung: { at: Vec2; room: number; stroke: Stroke; sign: BellSign | null; sung: number };
  /** A blow would ring a bell or turn a lens now, or not any more. */
  atHand: { what: 'bell' | 'lens' | null };
  /** Somebody turned a lens, in a puzzle or in the middle of a fight. */
  lensTurned: { at: Vec2; isFight: boolean };
  /** Light fell on a lock, or left it. */
  lockLit: { at: Vec2; isLit: boolean };
  /** Nothing is left of the amber between two parts of a room, or in front of a door. */
  amberMelted: { at: Vec2; isDoor: boolean };
  /** Light burns somebody, takes a large shield away, or the coat of Grumm, which comes back after a while. */
  foeBurns: { foe: Foe };
  shieldMelted: { foe: Foe };
  coatMelted: { foe: Foe };
  coatHardens: { foe: Foe };
  /** The hero sits down at a fire below the ground, and has all hearts back. */
  campFound: { at: Vec2; isNew: boolean };
  /** Skeletons go faster with every beat. */
  drumBeat: { foe: Foe };
  /** Whisper made copies of itself, one of them is gone, or a bell took them all. */
  copiesMade: { foe: Foe };
  copyFades: { at: Vec2 };
  copiesGone: { foe: Foe };
  /** A captain sees stars. */
  foeDizzy: { foe: Foe };
  /** A barrel or a crate. */
  crateBroken: { at: Vec2; id: FittingId };
  coinPicked: undefined;
  /** The captain fell, and what its chest holds is the player's. */
  dungeonBeaten: { id: DungeonId; isFirst: boolean };
  hoardOpened: { at: Vec2; gems: number; coins: number; isFirst: boolean };
  boostsOffered: { room: number };
  boostTaken: undefined;
  swung: { perfect: boolean };
  bowDrawn: { perfect: boolean };
  /** The hero raises the staff. */
  casting: { perfect: boolean; spell: SpellId };
  /** An arrow or a spell of the hero left. */
  shot: { perfect: boolean; spell: SpellId | null };
  /** A spell hit somebody, and reaches this far around. */
  spellBurst: { at: Vec2; spell: SpellId; radius: number };
  /** Lightning goes on to the next one. */
  spellJumped: { from: Vec2; to: Vec2 };
  /** For the next room. */
  spellChosen: { spell: SpellId };
  /** The hero has another weapon in hand. */
  weaponDrawn: { weapon: WeaponId };
  /** No arrows or runes are left, so this weapon is of no use. */
  quiverEmpty: { weapon: WeaponId };
  /** After a fight: arrows that are still good. */
  arrowsFound: { n: number };
  /** `weak` when it was hit by what it is weak to, and `blocked` when its shield took a part of it. */
  struck: { foe: Foe; damage: number; perfect: boolean; weak: boolean; blocked: boolean };
  perfectStrike: { combo: number };
  shockwave: undefined;
  foeRises: { foe: Foe };
  foeWarns: { foe: Foe };
  /** A blow of a foe falls, on the hero or on empty ground. */
  foeStrikes: { foe: Foe; blow: Warning };
  /** An arrow hit a tree or a stone. */
  arrowStops: { at: Vec2 };
  /** A captain jumps, and one vanishes and comes back somewhere else. */
  foeLeaps: { foe: Foe };
  foeBlinks: { foe: Foe; from: Vec2 };
  foeFalls: { foe: Foe };
  gemPicked: undefined;
  partPicked: { part: PartId };
  /** A captain fell that was stronger than all of its kind before. */
  trophyWon: { captain: CaptainId; rank: Rank };
  heroHurt: undefined;
  /** The shield took the blow. */
  blowGuarded: undefined;
  heartGained: undefined;
  tripEnded: { safe: boolean };
}
