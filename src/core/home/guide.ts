import {
  SCOUT,
  CELL,
  entries,
  FOLK_IDS,
  folkInfo,
  folkOf,
  farQuest,
  isFarQuest,
  isLight,
  wallOf,
  FIRE,
  FLINT_PICK_COST,
  FURNITURE,
  HOUSE_PIECES,
  LANDMARK_IDS,
  BAR_IDS,
  boatInfo,
  ISLE_IDS,
  isIslet,
  isPart,
  PART_IDS,
  STONE_IDS,
  PARTS,
  TROPHIES,
  pieceInfo,
  regionInfo,
  repairInfo,
  roleOf,
  total,
  waystoneAt,
  timberOf,
  TIMBER,
  NAILS,
  NAIL_BAR_IDS,
  isWood,
  ORE_IDS,
  type BookPageId,
  type Needs,
  type CaptainId,
  type DungeonId,
  dungeonInfo,
  dungeonOf,
  type SiteId,
  type SkillId,
  type WareId,
  suitInfo,
  ARROW_WOOD,
  ARROWS,
  FEATHERED,
  QUARRIES,
  NEEDLE,
  RUNES,
  WEAVING,
  type SuitId,
  type WoodId,
  ROCKS,
  ROD_COST,
  SMELT,
  SMELT_ORDER,
  FIND_LEVELS,
  GEODE_IDS,
  TREE_FIND,
  type BoneId,
  type TreeFindId,
  TIER,
  CROPS,
  MILLING,
  mealInfo,
  type BarId,
  type OreId,
  type CropId,
  type FireId,
  type FarQuestId,
  type FireQuest,
  type FolkId,
  type GoodId,
  type Goods,
  type IsleId,
  type LandmarkId,
  type LivestockId,
  livestockInfo,
  type LooseId,
  type OuterId,
  type MealId,
  type PartId,
  type PieceId,
  type PieceRole,
  type QuestId,
  type RockKind,
  type StationId,
} from '../data';
import { FIELD } from './builder';
import type { Camp } from './camps';
import { HOME_QUESTS, type Neighbor } from './folk';
import { rubbleAt } from './dungeons';
import type { HomeSim } from './home';
import type { Craft } from './smithy';
import { distance, type Vec2 } from '../math';
import { stateOf } from '../rules/houses';
import { isBarn, whoIn } from './livestock';
import { inRoom, type Room } from '../rules/grid';
import type { LandId } from '../rules/stock';
import { comingFrom } from '../rules/workQueue';
import { HOME_RIVER } from './island';
import { LANDMARK_SPOTS } from './layout';
import type { Loose } from './loose';
import type { PersonId } from './strangers';
import { VILLAGE_GATE } from './villageLayout';
import { landAt, outerAt } from './sea';
import type { Piece } from './pieces';
import type { Plant, Rock, Tree } from './plants';

/** Something in the world that the arrow can point at. */
export type Landmark =
  | { type: 'plant'; plant: Tree | Rock }
  | { type: 'loose'; loose: Loose }
  | { type: 'piece'; piece: Piece }
  | { type: 'plan'; at: Vec2 }
  | { type: 'dungeon'; id: DungeonId; at: Vec2 }
  | { type: 'dock'; at: Vec2 }
  | { type: 'boat'; at: Vec2 }
  | { type: 'islet'; at: Vec2 }
  | { type: 'water'; at: Vec2 }
  | { type: 'fire'; at: Vec2 }
  | { type: 'person'; id: PersonId; at: Vec2 }
  | { type: 'place'; id: LandmarkId; at: Vec2 }
  | { type: 'waystone'; at: Vec2 }
  | { type: 'greatfire' | 'board'; fire: FireId; at: Vec2 }
  | { type: 'wreck' | 'trader' | 'village' | 'treasure'; at: Vec2 }
  /** The house that something belongs in. */
  | { type: 'home'; at: Vec2 }
  /** A wild crop, for its seeds. */
  | { type: 'wild'; crop: CropId; at: Vec2 }
  /** Animals in the wild. */
  | { type: 'herd'; who: LivestockId; at: Vec2 }
  | { type: 'pen'; at: Vec2 }
  /** An old tree, and bones in the ground. */
  | { type: 'elder'; id: WoodId; at: Vec2 }
  | { type: 'bones'; id: BoneId; at: Vec2 }
  /** Where deer may be. */
  | { type: 'hunt'; at: Vec2 }
  /** Where something can be built. */
  | { type: 'camp'; at: Vec2 };

/** What to do next for the pinned quest, in a few words beside it. */
export type Step =
  | { do: 'get'; goods: Goods }
  | { do: 'build'; piece: PieceId }
  /** The player has what it takes, but nothing can be built where they are. */
  | { do: 'goHome' }
  /** The same, for what each campfire has one of. */
  | { do: 'goCamp' }
  | { do: 'bring'; to: 'furnace' | 'house' | 'dock' | LandmarkId | FireSite }
  /** Something to do with the button at a ruin. */
  | { do: 'work'; at: LandmarkId | FireSite; label: string }
  /** An isle across the sea needs this, and it is here: bring it on board. */
  | { do: 'load'; goods: Goods; isle: IsleId }
  /** It is in the chests of another land. */
  | { do: 'fetch'; goods: Goods; from: LandId }
  | { do: 'sail'; isle: LandId }
  /** In the menu of the furnace, which is open. */
  | { do: 'smelt'; bar: BarId }
  | { do: 'wait'; at: StationId }
  /** The first bars take minutes, and there is a whole isle to see. */
  | { do: 'explore' }
  /** In the same menu: a longer queue. */
  | { do: 'enlarge' }
  /** At the anvil: a better one. */
  | { do: 'improve' }
  /** A helper builds there. Without a name everybody is busy somewhere else. */
  | { do: 'building'; at: SiteId; by: string | null }
  /** Everything is there, and nobody to build with it. */
  | { do: 'findHelper'; name: string }
  /** Somebody can fetch something, or has other work first. */
  | { do: 'ask' | 'askLater'; name: string }
  /** The player's campfire is out, and it is time to sleep. */
  | { do: 'light' }
  /** The backpack is full. */
  | { do: 'stow'; in: 'chest' | 'boat' }
  /** It takes more than the storage can hold. */
  | { do: 'grow'; good: GoodId }
  /** A piece is not open yet, and this says what opens it. */
  | { do: 'open'; piece: PieceId; lock: string }
  /** A house for this neighbour has to stand somewhere special. */
  | { do: 'nearWater' }
  /** This many more neighbours have to live here first. */
  | { do: 'welcome'; folk: number }
  | { do: 'forge' }
  /** Choose this in the menu of the field. */
  | { do: 'sow'; crop: CropId }
  /** Choose to plant the crop itself, for more seeds. */
  | { do: 'replant'; crop: CropId }
  /** Look for a wild one. */
  | { do: 'wild'; crop: CropId }
  | { do: 'farm' }
  /** The watering can is empty. */
  | { do: 'fill' }
  /** Everything is watered, and time does the rest. */
  | { do: 'ripen' }
  /** Nobody waits for anything until the next morning. */
  | { do: 'morning' }
  /** The farming level that a crop takes. */
  | { do: 'learn'; crop: CropId }
  /** At the mill, and in its menu. */
  | { do: 'grind'; isOpen: boolean }
  | { do: 'cook'; meal: MealId }
  | { do: 'eat' }
  /** No more meals fit in this day. */
  | { do: 'full' }
  /** A skill has to be better first. */
  | { do: 'train'; skill: SkillId; level: number }
  /** The feat of a skill that is closest, and places in the book that are still empty. */
  | { do: 'feat'; skill: SkillId; text: string; count: number; of: number }
  | { do: 'book'; page: BookPageId; left: number }
  | { do: 'nails' }
  /** At the mine: send someone down, get a part of the way further, or break the wall. */
  | { do: 'crew' | 'deeper' | 'props' | 'breakwall' }
  /** In the cart lies a stone. */
  | { do: 'emptycart' }
  /** A tap at the right moment, on a tree or on a deposit. */
  | { do: 'creak' | 'glint' }
  /** A tree that hides something. */
  | { do: 'hiding'; find: TreeFindId }
  /** Beside an elder tree, or beside old bones. */
  | { do: 'heartwood' | 'dig' }
  /** A large deposit, which may hold a round stone. */
  | { do: 'geode' }
  | { do: 'opengeode' }
  /** At the tree with the bucket: take it, or wait. */
  | { do: 'syrup'; ready: boolean }
  | { do: 'setstone' }
  | { do: 'arrows' | 'feathers' }
  | { do: 'runes' }
  | { do: 'needle' }
  /** At the loom, and in its menu. */
  | { do: 'weave'; isOpen: boolean }
  /** At home with the animals: fill their trough, take what they have, or come back later. */
  | { do: 'feed' | 'tend' | 'letgrow'; who: LivestockId }
  /** At any home for animals: somebody should look after it. */
  | { do: 'keeper'; who: LivestockId }
  /** With an animal in the wild, and on the way to its pen. */
  | { do: 'catch' | 'bringin'; who: LivestockId }
  /** Far from home, or already there: the button for a hunt. */
  | { do: 'goHunt' | 'hunt' }
  /** A way down: somewhere out there, full of rubble, or open. */
  | { do: 'seek' | 'clear' | 'descend'; dungeon: DungeonId }
  /** Somebody digs it out, and the player does not have to stay. */
  | { do: 'digs'; dungeon: DungeonId; by: string };

/** A Great Fire as a place to go to. */
export type FireSite = `fire:${FireId}`;

/** From this close the button says what to do. */
const BESIDE = 6;
/** What cannot go on with a full backpack. */
const FILLS_PACK: readonly Step['do'][] = ['get', 'farm', 'train'];
/** Paces that a longer way to a better tree has to be worth. */
const PRACTICE_WAY = 45;
const PRACTICE_REACH = 130;
/** From this close an animal is to be caught, and not to be looked for. */
const CATCH_FROM = 9;
/** From this close the player goes to the furnace with less than everything. */
const AT_FURNACE = 6;

export function placeOf(landmark: Landmark): Vec2 {
  switch (landmark.type) {
    case 'plant':
      return landmark.plant;
    case 'loose':
      return landmark.loose;
    case 'piece':
      return landmark.piece;
    case 'plan':
    case 'wild':
    case 'pen':
    case 'elder':
    case 'bones':
    case 'herd':
    case 'hunt':
    case 'water':
    case 'fire':
    case 'person':
    case 'dock':
    case 'boat':
    case 'islet':
    case 'place':
    case 'waystone':
    case 'dungeon':
    case 'wreck':
    case 'trader':
    case 'village':
    case 'treasure':
    case 'greatfire':
    case 'board':
    case 'home':
    case 'camp':
      return landmark.at;
  }
}

/** The island where each of these comes from. */
const ABROAD: Partial<Record<GoodId, IsleId>> = Object.fromEntries(
  ISLE_IDS.flatMap((id) => {
    const { tide } = regionInfo(id);
    return tide ? [[tide.good, id]] : [];
  }),
);
const LANDS: readonly LandId[] = ['home', ...ISLE_IDS];
/** These lead over the sea by themselves, or are only an aim. */
const NEEDS_NO_BOAT: readonly Landmark['type'][] = ['boat', 'islet', 'dock'];
const isBar = (good: GoodId): good is BarId => (BAR_IDS as readonly GoodId[]).includes(good);
const isCrop = (good: GoodId): good is CropId => good in CROPS;
const isRock = (good: GoodId): good is RockKind => good in ROCKS;

/** What the player can only find on the ground. */
const ONLY_LOOSE: readonly LooseId[] = ['flint', 'string', 'seed'];

/** Only a hunt brings these. Wool comes sooner from the sheep at home. */
const HUNTED: readonly GoodId[] = Object.values(QUARRIES)
  .flatMap(({ gives }) => Object.keys(gives) as GoodId[])
  .filter((good) => good !== 'wool');

/** Works out where to go next for the pinned quest. */
export class Guide {
  private readonly home: HomeSim;
  /** Set on the way to the landmark, so that the words and the arrow always agree. */
  private step: Step | null = null;
  private readonly finds = new Map<LandId, Set<GoodId>>();
  constructor(home: HomeSim) {
    this.home = home;
  }

  /** Where to go, and what to do. Also for a quest that the player only looks at in the list. */
  next(id: QuestId = this.home.player.quests.pinned): { landmark: Landmark | null; step: Step | null } {
    this.step = null;
    const landmark = isFarQuest(id) ? this.findFar(farQuest(id)) : this.find(id);
    const way = this.overSea(landmark);
    const first = (id === this.home.player.quests.pinned && this.toPen()) || this.toColdFire(id);
    return first ?? this.toEmptyPack() ?? { landmark: way, step: this.step };
  }
  /** Nobody can walk to what is on another land, so the arrow leads to the boat. */
  private overSea(landmark: Landmark | null): Landmark | null {
    const { boat, hero } = this.home;
    if (!landmark || !boat.built || boat.aboard || NEEDS_NO_BOAT.includes(landmark.type)) return landmark;
    if (this.home.sameLand(placeOf(landmark), hero.position)) return landmark;
    return { type: 'boat', at: boat.body.position };
  }
  /** With an animal from the wild on the way, its pen goes before everything else. */
  private toPen(): { landmark: Landmark; step: Step } | null {
    const { livestock, catching, hero, pens } = this.home;
    const who = catching.brings;
    const home = who && livestock.homeFor(who, hero.position);
    if (!home) return null;
    return { landmark: { type: 'pen', at: pens.of(home)?.gate ?? home }, step: { do: 'bringin', who } };
  }
  /** Without a fire nobody can sleep, so in the evening it goes before everything else. */
  private toColdFire(id: QuestId): { landmark: Landmark | null; step: Step } | null {
    const { hearths, player, boat, hero } = this.home;
    const { energy, stock, quests } = player;
    const { own } = hearths;
    const isEvening = energy.slows && energy.stage > 0;
    const isTime = id === 'sleep' || (id === quests.pinned && isEvening);
    if (!isTime || own?.wood !== 0 || boat.aboard || !this.home.sameLand(own, hero.position)) return null;
    if (stock.has(FIRE.light)) return { landmark: { type: 'camp', at: own }, step: { do: 'light' } };
    const goods = stock.missing(FIRE.light);
    return { landmark: this.lying('wood') ?? this.tree(), step: { do: 'get', goods } };
  }
  /** With a full backpack, the way to where it can be emptied goes first. */
  private toEmptyPack(): { landmark: Landmark; step: Step } | null {
    const { home, step } = this;
    const { boat, player } = home;
    const { stock } = player;
    if (!step || !FILLS_PACK.includes(step.do) || !stock.packFull || boat.aboard) return null;
    const chest = stock.hasChest ? this.piece('chest') : null;
    if (chest) return { landmark: chest, step: { do: 'stow', in: 'chest' } };
    if (!stock.byBoat || !stock.holdFree) return null;
    return { landmark: { type: 'boat', at: boat.body.position }, step: { do: 'stow', in: 'boat' } };
  }
  landmark(): Landmark | null {
    return this.next().landmark;
  }

  /** The piece that the pinned quest asks for, to put first in the build menu. */
  wantedPiece(): PieceId | null {
    const { pieces, player } = this.home;
    const { pinned } = player.quests;
    if (isFarQuest(pinned)) {
      const { isle, quest } = farQuest(pinned);
      if (this.neighborQuest) return this.wantedByNeighbor(this.neighborQuest).piece;
      return quest === 'settle' ? this.wantedToSettle(isle) : null;
    }
    const missing = (id: PieceId) => (pieces.has(id) ? null : id);
    switch (pinned) {
      case 'chest':
        return 'chest';
      case 'smelt':
        return missing('furnace');
      case 'secondfurnace':
        return this.home.lockOn('furnace') ? null : this.nextForFurnace;
      case 'forge':
        return missing('anvil');
      case 'furnish':
        return this.wantedFurniture();
      case 'bed':
        return 'bed';
      case 'room':
      case 'helper':
        return this.wantedForHouse();
      case 'homePoppy':
      case 'homeTorben':
      case 'homeWren':
        return this.wantedByNeighbor(this.neighborQuest!).piece;
      case 'field':
        return 'field';
      case 'plant':
        return 'seed';
      case 'hang':
        return this.wantedTrophy;
      case 'rare':
        return this.wantedRare;
      default:
        return null;
    }
  }

  /** What a house that nobody lives in yet needs. Null while a planned house only waits for wood. */
  private wantedForHouse(): PieceId | null {
    const { pieces } = this.home;
    const empty = pieces.rooms.some((room) => stateOf(room, pieces.list) === 'empty');
    return empty ? 'bed' : this.wantedForWalls();
  }
  /** What the next part of a house is. */
  private wantedForWalls(): PieceId | null {
    const { pieces, helpers, plan, folk } = this.home;
    if (plan.at) return null;
    if (!this.hasLooseWalls) return 'house';
    const lived = pieces.ownBeds.length + helpers.length + folk.living.length;
    const count = (role: PieceRole) => pieces.list.filter((p) => roleOf(p.id) === role).length;
    return count('wall') >= 7 * lived + 5 && count('door') <= lived ? 'door' : 'wall';
  }

  /** The neighbour whose home the pinned quest is about. */
  private get neighborQuest(): FolkId | undefined {
    const { pinned } = this.home.player.quests;
    return FOLK_IDS.find((id) => HOME_QUESTS[id] === pinned);
  }
  /** The next thing for the home of a neighbour, and the room where it belongs. */
  private wantedByNeighbor(id: FolkId): { piece: PieceId | null; room: Room | null } {
    const { folk } = this.home;
    const room = folk.homeFor(id);
    if (!room) return { piece: this.wantedForWalls(), room };
    const next = folk.wishesOf(id).find(({ granted }) => !granted);
    if (!next?.wish) return { piece: next ? 'bed' : null, room };
    const { wish } = next;
    if ('has' in wish) return { piece: wish.has, room };
    return { piece: 'style' in wish ? wallOf(wish.style) : null, room };
  }
  /** The room where the wanted piece belongs, for build mode to start in. */
  get wantedRoom(): Room | null {
    const id = this.neighborQuest;
    return id ? this.wantedByNeighbor(id).room : null;
  }
  private toNeighborHome(id: FolkId): Landmark | null {
    const { folk, plan } = this.home;
    const camper = folk.camper(id);
    if (camper && !camper.promised) return { type: 'person', id, at: camper.body.position };
    const { piece, room } = this.wantedByNeighbor(id);
    const { isle } = folkInfo(id);
    const over = this.toIsleWith(isle, this.costOf(piece));
    if (over) return over;
    if (!room) {
      const byWater = folkInfo(id).wishes.some((wish) => 'near' in wish);
      if (!byWater || plan.at || this.hasLooseWalls) return this.toHouse(piece);
      const way = this.toBuild('house');
      if (!way) this.step = { do: 'nearWater' };
      return way;
    }
    if (!piece) return null;
    const lock = this.home.lockOn(piece);
    if (lock) {
      this.step = { do: 'open', piece, lock };
      return null;
    }
    const way = this.toBuild(piece);
    if (way) return way;
    const [x, z] = room.squares[0]!;
    return { type: 'home', at: { x, z } };
  }

  /** Whether the player began a house by hand. */
  private get hasLooseWalls(): boolean {
    const { pieces } = this.home;
    const closed = (p: Piece) => {
      const [dx, dz] = p.turn % 2 ? [CELL / 2, 0] : [0, CELL / 2];
      const sides = [-1, 1].map((k) => ({ x: p.x + dx * k, z: p.z + dz * k }));
      return pieces.rooms.some((room) => sides.some((at) => inRoom(room, at)));
    };
    return pieces.walls.some((p) => roleOf(p.id) && !closed(p));
  }
  /** On to the next house: get as much wood as fits in the backpack, and bring it. */
  private toHouse(next = this.wantedForHouse()): Landmark | null {
    const { plan, player, hero } = this.home;
    const { stock } = player;
    if (!plan.at) return this.toBuild(next);
    const wood = stock.count('wood');
    const canGoOn = wood >= pieceInfo('wall').cost.wood!;
    if (wood >= plan.woodLeft || (canGoOn && (plan.isNear(hero.position) || !stock.room('wood')))) {
      this.step = { do: 'bring', to: 'house' };
      return { type: 'plan', at: plan.at };
    }
    this.step = { do: 'get', goods: { wood: Math.min(plan.woodLeft, stock.limit('wood')) - wood } };
    return this.lying('wood') ?? this.tree();
  }

  /** Furniture that the player's house does not have yet, the cheapest first. */
  private wantedFurniture(): PieceId | null {
    const has = this.home.night.furniture;
    return FURNITURE.find((id) => !has.includes(id) && !this.home.lockOn(id)) ?? null;
  }
  /** A trophy that was won and does not hang anywhere yet. */
  private get wantedTrophy(): PieceId | null {
    const { player, pieces } = this.home;
    return TROPHIES.find((id) => player.hunts.rankOf(pieceInfo(id).wonFrom!) && !pieces.has(id)) ?? null;
  }
  /** What the player has the most parts for. */
  private get wantedRare(): PieceId {
    const { stock } = this.home.player;
    const share = (part: PartId) => stock.count(part) / pieceInfo(PARTS[part].builds).cost[part]!;
    const best = PART_IDS.reduce((a, b) => (share(b) > share(a) ? b : a));
    return PARTS[best].builds;
  }
  /** What a piece still needs, and then the way to a camp where it can stand. */
  private toBuild(id: PieceId | null): Landmark | null {
    if (!id) return null;
    // A house gets its place first, and the wood comes later.
    const source = id === 'house' ? null : this.sourceOf(this.home.saleOf(id).cost);
    if (source) return source;
    this.step = { do: 'build', piece: id };
    const { camps, hero } = this.home;
    const { position } = hero;
    const isClose = id === 'house' && distance(camps.nearest(position), position) < FIELD;
    if (isClose || camps.allows(id, position)) return null;
    const [camp] = camps.used
      .filter(({ open }) => open || HOUSE_PIECES.includes(id))
      // Rather one that the player can walk to.
      .filter((camp, _, all) => {
        const isHere = (at: Vec2) => this.home.sameLand(at, position);
        return isHere(camp) || !all.some(isHere);
      })
      .sort((a, b) => distance(a, position) - distance(b, position));
    if (!camp) return null;
    this.step = { do: 'goHome' };
    return { type: 'camp', at: camp };
  }

  private find(id: Exclude<QuestId, FarQuestId>): Landmark | null {
    const { player, kitchen } = this.home;
    const { stock, gear } = player;
    switch (id) {
      case 'flint':
        return this.lying('flint');
      case 'pick':
        return this.sourceOf(FLINT_PICK_COST);
      case 'tree':
        return this.tree();
      case 'chest':
        return this.toBuild('chest');
      case 'stone':
        return this.rock('stone');
      case 'rubble':
        return this.toDungeon(this.home.dungeons.next ?? 'cellar');
      case 'dungeon1':
        return this.toDungeon('cellar');
      case 'dungeon2':
      case 'feared':
      case 'dungeon5':
      case 'hunt':
      case 'golden':
      case 'dungeons':
      case 'beyond':
        return this.toDungeon(this.home.dungeons.goal);
      case 'smelt': {
        const { count, of } = player.quests.quest(id);
        const furnace = this.smelting('bar', of - count);
        return this.step?.do === 'wait' ? this.whileMelting(furnace) : furnace;
      }
      case 'forge':
        return this.piece('anvil') ? this.toWare('axe') : this.toBuild('anvil');
      case 'hoe':
        return this.toWare('hoe');
      case 'field':
        return this.toBuild('field');
      case 'wild': {
        const at = this.home.wild.nearest('carrot');
        this.step = { do: 'wild', crop: 'carrot' };
        return at && { type: 'wild', crop: 'carrot', at };
      }
      case 'cleanfall':
        return this.toKnack('tree');
      case 'glints':
        return this.toKnack('rock');
      case 'honey':
        return this.toHiding('bees');
      case 'hollow':
      case 'curios':
        return this.toHiding('hollow');
      case 'heartwood':
        return this.toElder();
      case 'elders':
        return this.toElder(true);
      case 'geode':
      case 'crystals':
        return this.toGeode();
      case 'bones':
      case 'mammoth':
        return this.toBones();
      case 'milk':
        return this.cow();
      case 'henhouse':
        return this.toHomeFor('henhouse');
      case 'catchhen':
        return this.toCatch('hen');
      case 'eggs':
      case 'young':
      case 'bond':
        return this.toAnimals('hen');
      case 'keeper':
        return this.toKeeper();
      case 'sheep':
        return this.toAnimals('sheep');
      case 'homecow':
        return this.toCatch('cow');
      case 'carrots':
      case 'farmer':
      case 'perfect':
        return this.toField();
      case 'soup':
        return this.toMeal('carrotsoup');
      case 'bread':
        return this.toMeal('bread');
      case 'pumpkin':
        return this.toField('pumpkin');
      case 'legends':
        return null;
      case 'page':
      case 'bookquarter':
      case 'bookhalf':
      case 'bookmost':
      case 'bookfull':
        return this.toBook();
      case 'cape':
      case 'master':
      case 'master5':
      case 'masterall':
        return this.toFeat();
      case 'string':
        return this.lying('string');
      case 'fish':
        return this.fish();
      case 'meal':
        if (kitchen.dishes.length) return null;
        return kitchen.hasFood ? { type: 'fire', at: kitchen.fire } : this.fish();
      case 'chef':
        return kitchen.hasFood ? { type: 'fire', at: kitchen.fire } : this.fish();
      case 'landmarks': {
        const place = this.home.explorer.missing[0];
        return place ? { type: 'place', id: place, at: LANDMARK_SPOTS[place] } : null;
      }
      case 'stones': {
        const [stone] = this.home.explorer.asleep;
        return stone ? { type: 'waystone', at: waystoneAt(stone) } : null;
      }
      case 'embers':
      case 'hearth':
      case 'bowl':
      case 'pillars':
      case 'pyre':
      case 'light':
        return this.toGreatFire();
      case 'meetPoppy':
        return this.camp('poppy');
      case 'meetTorben':
        return this.camp('torben');
      case 'meetWren':
        return this.camp('wren');
      case 'homePoppy':
        return this.toNeighborHome('poppy');
      case 'homeTorben':
        return this.toNeighborHome('torben');
      case 'homeWren':
        return this.toNeighborHome('wren');
      case 'favor':
      case 'favors':
      case 'friend':
      case 'friends':
      case 'allfriends':
        return this.toFavor();
      case 'fourfires': {
        const next = this.home.greatFires.list.find((fire) => !fire.isLit && fire.isFound);
        return next ? this.toGreatFire(next.id) : null;
      }
      case 'mendLighthouse':
        return this.ruin('lighthouse');
      case 'mendMill':
        return this.ruin('mill');
      case 'mendOak':
        return this.ruin('oak');
      case 'mendMine':
        return this.ruin('mine');
      case 'mendWreck':
        return this.ruin('wreck');
      case 'miners':
        this.step = { do: 'crew' };
        return { type: 'place', id: 'mine', at: LANDMARK_SPOTS.mine };
      case 'setstone':
        return this.toStone();
      case 'layer2':
      case 'layer4':
      case 'layer7':
        return this.toLayer();
      case 'restored': {
        const place = LANDMARK_IDS.find((l) => !this.home.repairs.isDone(l));
        return place ? this.ruin(place) : null;
      }
      case 'dock':
        return this.toSite(this.home.dock.left, 'dock', { type: 'dock', at: this.home.dock });
      case 'sail':
      case 'islets':
        return this.atSea() ?? { type: 'islet', at: this.home.boat.destination(isIslet) };
      case 'sailboat':
        return this.sourceOf(boatInfo('sailboat').cost) ?? { type: 'dock', at: this.home.dock };
      case 'outfit':
        return this.sourceOf(this.home.boat.nextUpgrade?.cost ?? {}) ?? { type: 'dock', at: this.home.dock };
      case 'harbor':
        return this.sourceOf(this.home.harbor.next?.cost ?? {}) ?? { type: 'dock', at: this.home.dock };
      case 'brig':
        return this.sourceOf(boatInfo('brig').cost) ?? { type: 'dock', at: this.home.dock };
      case 'isles':
        return this.atSea() ?? { type: 'islet', at: this.home.boat.destination((id) => !isIslet(id)) };
      case 'seafish':
        return this.home.player.rod ? this.atSea() : this.fish();
      case 'furnish':
        return this.toBuild(this.wantedFurniture());
      case 'upgrade':
        return this.piece('chest');
      case 'room':
        return this.toHouse();
      case 'bed':
        return this.toBuild('bed');
      case 'sleep':
        return this.toBed();
      case 'meet': {
        const stranger = this.home.strangers.list[0];
        return stranger ? { type: 'person', id: stranger.id, at: stranger.body.position } : null;
      }
      case 'helper':
        return this.toHouse();
      case 'errand': {
        const { helpers } = this.home;
        const helper = helpers.find((one) => one.isFree) ?? helpers[0];
        if (!helper) return this.toHouse();
        this.step = { do: helper.isFree ? 'ask' : 'askLater', name: helper.name };
        return { type: 'person', id: helper.id, at: helper.body.position };
      }
      case 'plant':
        if (stock.seeds) return this.toBuild('seed');
        return this.lying('seed') ?? this.tree();
      case 'largerfurnace':
        return this.enlarging();
      case 'secondfurnace':
        return this.home.works.isLargest('furnace') ? this.toNextFurnace() : this.enlarging();
      case 'betteranvil': {
        const next = this.home.works.nextAnvil;
        const way = next && (this.sourceOf(next.cost) ?? this.piece('anvil'));
        if (this.step?.do !== 'get') this.step = { do: 'improve' };
        return way ?? this.toBuild('anvil');
      }
      case 'bronze':
        return gear.pick < TIER.bronze ? this.toWare('pick') : this.toWare('axe');
      case 'iron':
        return this.mine('iron');
      case 'armor':
        return this.toSuit('metal4');
      case 'leather':
        return this.toSuit('leather2');
      case 'bow':
        return this.toWare('bow');
      case 'arrows':
        return this.toArrows();
      case 'feathers':
        return this.toFeathers();
      case 'deerhunt':
      case 'henhunt':
      case 'deer':
      case 'stag':
      case 'hunter':
        return this.toHunt();
      case 'whitestag':
        return this.home.deer.white.deer[0]!.stands ? this.toHunt() : null;
      case 'staff':
        return this.toWare('staff');
      case 'runes':
        return this.toRunes();
      case 'cloth':
        return this.toLoom(1);
      case 'robe':
        return this.home.smithy.hasNeedle ? this.toSuit('cloth4') : this.toNeedle();
      case 'order':
      case 'pleased':
        if (!this.home.orders.isOpen) return this.toNeighborHome('torben');
        if (this.home.orders.open.length) return this.piece('anvil') ?? this.toBuild('anvil');
        // The book is empty until the morning.
        this.step = { do: 'morning' };
        return this.piece('bed');
      case 'jewel':
        return this.toCraft(this.home.smithy.craftOf('minerring'));
      case 'sell':
        return { type: 'trader', at: this.home.surprises.trader.body.position };
      case 'stand':
        if (!this.piece('gearchest')) return this.toBuild('gearchest');
        return player.items.suits.length || player.items.suit
          ? this.piece('gearchest')
          : this.toSuit('metal4');
      case 'blossom':
        return this.timber('blossom');
      case 'oak':
      case 'willow':
      case 'amberwood':
      case 'frostpine':
      case 'starwood':
        return this.timber(id);
      case 'nails':
        return this.toNails();
      case 'gold':
        return this.mine('gold');
      case 'steel':
        return this.toWare('pick');
      case 'crystal':
        return this.mine('crystal');
      case 'froststeel':
      case 'embersteel':
      case 'starmetal':
        return this.toWare('pick');
      case 'star':
        return this.mine('star');
      case 'beach': {
        const { surprises } = this.home;
        return surprises.wreck && surprises.hasSalvage ? { type: 'wreck', at: surprises.wreck } : null;
      }
      case 'village':
        return { type: 'village', at: VILLAGE_GATE };
      case 'trade':
      case 'cove':
        return { type: 'trader', at: this.home.surprises.trader.body.position };
      case 'dig': {
        const { at } = this.home.surprises.treasure;
        return at && { type: 'treasure', at };
      }
      case 'restyle':
        return this.toBuild('wallStone');
      case 'hang':
        return this.toBuild(this.wantedTrophy);
      case 'rare':
        return this.toBuild(this.wantedRare);
    }
  }

  /** What a site still needs, and then the site. It takes goods bit by bit, so a full load is enough to go. */
  private toSite(
    left: Goods,
    to: 'dock' | LandmarkId | FireSite,
    landmark: Landmark,
    isNear = false,
  ): Landmark {
    const { stock } = this.home.player;
    const load = Object.fromEntries(entries(left).map(([good, n]) => [good, Math.min(n, stock.limit(good))]));
    const canGive = entries(left).some(([good, n]) => n > 0 && stock.count(good));
    const source = isNear && canGive ? null : this.sourceOf(load);
    if (source) return source;
    this.step = { do: 'bring', to };
    return landmark;
  }
  /** On to the next tier of something at the anvil: the levels first, then what it is made of. */
  private toWare(ware: WareId): Landmark | null {
    return this.toCraft(this.home.smithy.nextFor(ware));
  }
  private toCraft(craft: Craft | null): Landmark | null {
    if (!craft) return null;
    const [lock] = craft.locks;
    return lock ? this.train(lock) : this.toForge(craft.cost);
  }
  /** The part of a suit that is still missing, the one that opens first. */
  private toSuit(suit: SuitId): Landmark | null {
    const { items } = this.home.player;
    const missing = suitInfo(suit)
      .items.filter((id) => !items.hasLike(id))
      .map((id) => this.home.smithy.craftOf(id)!)
      .sort((a, b) => a.needs[0]!.level - b.needs[0]!.level);
    return this.toCraft(missing[0] ?? null);
  }
  /** Where a skill gets better with what the player has. */
  private train({ skill, level }: Needs): Landmark | null {
    const landmark = this.practice(skill);
    // Without room for more there is nothing to practise on.
    if (
      this.step?.do !== 'grow' &&
      (skill === 'smithing' || skill === 'crafting' || this.step?.do !== 'nails')
    )
      this.step = { do: 'train', skill, level };
    return landmark;
  }
  /** The page that is closest to full. */
  private toBook(): null {
    const { next } = this.home.player.book;
    if (next) this.step = { do: 'book', page: next.page, left: next.left };
    return null;
  }
  private toFeat(): null {
    const { mastery } = this.home.player;
    const skill = mastery.closest;
    const feat = skill && mastery.nextFeat(skill);
    if (feat) this.step = { do: 'feat', skill, text: feat.text, count: feat.count, of: feat.of };
    return null;
  }
  private practice(skill: SkillId): Landmark | null {
    switch (skill) {
      case 'woodcutting':
        return this.practicePlant('tree');
      case 'mining':
        return this.practicePlant('rock');
      case 'smelting':
        return this.smelting(this.practiceBar, 1);
      case 'smithing':
        return this.toNails();
      case 'crafting':
        return this.toArrows();
      case 'carrying':
        return this.practicePlant('rock') ?? this.practicePlant('tree');
      default:
        return null;
    }
  }
  /** The best bar that the player can make nails of, and the anvil. */
  private toNails(): Landmark | null {
    const { player } = this.home;
    const can = NAIL_BAR_IDS.some(
      (bar) => player.stock.count(bar) && player.meets({ skill: 'smithing', level: NAILS[bar].level }),
    );
    if (!can) return this.smelting(this.nailBar, 1);
    if (!this.piece('anvil')) return this.toBuild('anvil');
    this.step = { do: 'nails' };
    return this.piece('anvil');
  }
  /** Arrows and feathers, and the anvil. */
  private toFeathers(): Landmark | null {
    const source = this.sourceOf(FEATHERED.cost);
    if (source) return source;
    if (Object.keys(this.home.player.stock.missing(FEATHERED.cost)).length) return null;
    if (!this.piece('anvil')) return this.toBuild('anvil');
    this.step = { do: 'feathers' };
    return this.piece('anvil');
  }
  /** Wood and a bar, and the anvil. */
  private toArrows(): Landmark | null {
    const { player } = this.home;
    if (player.stock.count('wood') < ARROW_WOOD) return this.sourceOf({ wood: ARROW_WOOD });
    const can = NAIL_BAR_IDS.some(
      (bar) => player.stock.count(bar) && player.meets({ skill: 'crafting', level: ARROWS[bar].level }),
    );
    if (!can) return this.smelting('bar', 1);
    if (!this.piece('anvil')) return this.toBuild('anvil');
    this.step = { do: 'arrows' };
    return this.piece('anvil');
  }
  private toRunes(): Landmark | null {
    const source = this.sourceOf(RUNES.plain.cost);
    if (source) return source;
    if (!this.piece('anvil')) return this.toBuild('anvil');
    this.step = { do: 'runes' };
    return this.piece('anvil');
  }
  private toNeedle(): Landmark | null {
    const { level, cost } = NEEDLE;
    if (!this.home.player.meets({ skill: 'smithing', level }))
      return this.train({ skill: 'smithing', level });
    const source = this.sourceOf(cost);
    if (source) return source;
    if (!this.piece('anvil')) return this.toBuild('anvil');
    this.step = { do: 'needle' };
    return this.piece('anvil');
  }
  /** Cotton, and the loom. */
  private toLoom(cloth: number): Landmark | null {
    const { pieces, player, menu, hero } = this.home;
    const piece = pieces.nearest('loom', hero.position);
    if (!piece) return this.toBuild('loom');
    const isOpen = menu?.piece === piece;
    if (comingFrom(piece.loom!, 'cloth') >= cloth) this.step = { do: 'wait', at: 'loom' };
    else if (!player.stock.has(WEAVING.needs)) return this.toField('cotton');
    else this.step = { do: 'weave', isOpen };
    return { type: 'piece', piece };
  }
  /** Metals that the player can melt and knows the ore of, the best first. */
  private get metals(): OreId[] {
    const { works } = this.home;
    const jobs = works.jobsAt('furnace');
    return SMELT_ORDER.filter((ore) => jobs.includes(ore) && works.knows(ore));
  }
  /** The best bar that there is room for, and rather one that everything is there for. */
  private get practiceBar(): BarId {
    const { stock } = this.home.player;
    const open = this.metals.filter((ore) => stock.room(SMELT[ore].gives));
    return SMELT[open.find((ore) => stock.has(SMELT[ore].needs)) ?? open[0] ?? 'ore'].gives;
  }
  /** The best bar for nails that the player can melt. */
  private get nailBar(): BarId {
    const { player } = this.home;
    const known = this.metals.map((ore) => SMELT[ore].gives);
    const best = [...NAIL_BAR_IDS]
      .reverse()
      .find((bar) => known.includes(bar) && player.meets({ skill: 'smithing', level: NAILS[bar].level }));
    return best ?? 'bar';
  }
  /**
   * The wild tree or rock that teaches most for the way to it. When nothing of it has room, the chest comes first,
   * because the hero leaves standing what cannot be stored. Without gems for that, a tap still fells and breaks.
   */
  private practicePlant(type: 'tree' | 'rock'): Landmark | null {
    const { plants, hero } = this.home;
    // Nobody walks across the whole island to practice.
    return this.bestPractice(type, plants.near.around(hero.position, PRACTICE_REACH)) ?? this.anyPlant(type);
  }
  private bestPractice(type: 'tree' | 'rock', close: readonly Plant[]): Landmark | null {
    const { home } = this;
    const { stock } = home.player;
    const { position } = home.hero;
    let best: Tree | Rock | null = null;
    let most = 0;
    let full: GoodId | null = null;
    const here = this.landHere;
    for (const p of close) {
      if (p.type !== type || p.index === null || p.outer !== here) continue;
      const { gives, xp } = p.type === 'tree' ? timberOf(p.kind) : { gives: p.kind, xp: ROCKS[p.kind].xp };
      const worth = xp / (distance(p, position) + PRACTICE_WAY);
      if (worth <= most || !home.masters(p) || HOME_RIVER.between(position, p)) continue;
      if (!stock.room(gives)) {
        if (stock.canUpgrade(gives)) full ??= gives;
        continue;
      }
      most = worth;
      best = p;
    }
    if (best) return { type: 'plant', plant: best };
    const chest = full && this.piece('chest');
    if (!full || !chest) return null;
    this.step = { do: 'grow', good: full };
    return chest;
  }
  /** The closest wild tree or rock that the player can work on. */
  private anyPlant(type: 'tree' | 'rock'): Landmark | null {
    const { home } = this;
    const { position } = home.hero;
    const here = this.landHere;
    const plant = home.plants.nearest(
      position,
      (p) =>
        p.type === type &&
        p.index !== null &&
        p.outer === here &&
        home.masters(p) &&
        !HOME_RIVER.between(position, p),
    );
    return plant && plant.type !== 'sapling' ? { type: 'plant', plant } : null;
  }
  /** What the anvil needs for something, and then the anvil. */
  private toForge(cost: Goods): Landmark | null {
    const source = this.sourceOf(cost);
    if (source) return source;
    this.step = { do: 'forge' };
    return this.piece('anvil');
  }

  /** What a Great Fire still needs, and then the fire itself. */
  private toGreatFire(id: FireId = 'home'): Landmark {
    const greatFire = this.home.greatFires.of(id);
    const landmark: Landmark = { type: 'greatfire', fire: id, at: greatFire };
    const to: FireSite = `fire:${id}`;
    if (!total(greatFire.left)) {
      const { folkNeeded: folk, now } = greatFire;
      if (folk) this.step = { do: 'welcome', folk };
      else if (now && 'label' in now) this.step = { do: 'work', at: to, label: now.label };
      return landmark;
    }
    const over = this.toIsleWith(id, greatFire.left);
    return over ?? this.toSite(greatFire.left, to, landmark, greatFire.isNear);
  }

  // ---------- The far islands ----------

  private findFar({ isle, quest }: { isle: IsleId; quest: FireQuest }): Landmark | null {
    const fire = this.home.greatFires.of(isle);
    const [one, two] = folkOf(isle) as [FolkId, FolkId];
    switch (quest) {
      case 'find':
        return this.toIsle(isle) ?? { type: 'greatfire', fire: isle, at: fire };
      case 'settle': {
        const wanted = this.wantedToSettle(isle);
        const here = landAt(this.home.hero.position) === isle;
        return this.toIsleWith(isle, this.costOf(wanted)) ?? (here ? this.toHouse(wanted) : null);
      }
      case 'meet1':
        return this.camp(one);
      case 'meet2':
        return this.camp(two);
      case 'home1':
        return this.toNeighborHome(one);
      case 'home2':
        return this.toNeighborHome(two);
      default:
        return this.toGreatFire(isle);
    }
  }
  /** For a first house of the player on an island. */
  private wantedToSettle(isle: IsleId): PieceId | null {
    const { pieces, plan } = this.home;
    const empty = pieces.rooms.some((room) => {
      const [x, z] = room.squares[0]!;
      return landAt({ x, z }) === isle && stateOf(room, pieces.list) === 'empty';
    });
    return empty ? 'bed' : plan.at ? null : this.wantedForWalls();
  }
  private costOf(piece: PieceId | null): Goods {
    return piece && piece !== 'house' ? this.home.saleOf(piece).cost : {};
  }
  /** What can be felled or mined on a land. */
  private foundOn(land: LandId): Set<GoodId> {
    let found = this.finds.get(land);
    if (!found) {
      found = new Set();
      for (const plant of this.home.plants.list)
        if (plant.type !== 'sapling' && landAt(plant) === land)
          found.add(plant.type === 'tree' ? timberOf(plant.kind).gives : plant.kind);
      this.finds.set(land, found);
    }
    return found;
  }
  /** A boat that crosses the sea, and the way over. Null when the player is there. */
  private toIsle(isle: LandId): Landmark | null {
    const { hero, boat, dock } = this.home;
    if (landAt(hero.position) === isle && !boat.aboard) return null;
    if (!boat.built || boat.info.reach < Infinity)
      return this.sourceOf(boatInfo('sailboat').cost) ?? { type: 'dock', at: dock };
    this.step = { do: 'sail', isle };
    const at = isle === 'home' ? dock : boat.destination((id) => id === isle);
    return this.atSea() ?? { type: 'islet', at };
  }
  /**
   * The way to an island with goods for it. First everything that it does not have itself, as much as fits on board,
   * then the crossing. On the island it leads back for what is still in the chests of another land. Null when the
   * player is there and nothing has to be fetched.
   */
  private toIsleWith(land: LandId, goods: Goods): Landmark | null {
    if (land === 'home') return landAt(this.home.hero.position) === 'home' ? null : this.fetched(goods);
    const { boat, player, hero } = this.home;
    const { stock } = player;
    if (landAt(hero.position) === land && !boat.aboard) return this.fetched(goods);
    if (!boat.built || boat.info.reach < Infinity) return this.toIsle(land);
    const own = this.foundOn(land);
    const needs = entries(goods)
      .filter(([good]) => !own.has(good))
      .map(
        ([good, n]) => [good, n - (stock.hasChestOn(land) ? (stock.chestOf(land)[good] ?? 0) : 0)] as const,
      )
      .filter(([, n]) => n > 0);
    const carried = (good: GoodId) => (stock.hold[good] ?? 0) + (stock.pack[good] ?? 0);
    const short = needs.filter(([good, n]) => !isLight(good) && carried(good) < n);
    const light = needs.filter(([good, n]) => isLight(good) && carried(good) < n);
    const isPacked = !short.length || !stock.holdFree;
    if ((isPacked && !light.length) || boat.aboard) return this.toIsle(land);
    // No more than fits on board now.
    let free = stock.holdFree;
    const load = short.flatMap(([good, n]) => {
      const part = Math.min(free, n - carried(good));
      free -= part;
      return part > 0 ? [[good, part] as const] : [];
    });
    const loaded = Object.fromEntries(load.map(([good, n]) => [good, n + carried(good)]));
    const source = this.sourceOf({ ...loaded, ...Object.fromEntries(light) });
    if (source) return source;
    this.step = { do: 'load', goods: Object.fromEntries(load), isle: land };
    return { type: 'boat', at: boat.body.position };
  }
  /** Goods that are missing here but lie in the chests of another land. */
  private fetched(goods: Goods): Landmark | null {
    const { stock } = this.home.player;
    const here = landAt(this.home.hero.position);
    if (!here) return null;
    const own = this.foundOn(here);
    const missing = entries(stock.missing(goods)).filter(([good]) => !own.has(good));
    if (!missing.length) return null;
    // What is here already goes to work first.
    if (entries(goods).some(([good, n]) => n > 0 && stock.count(good))) return null;
    for (const from of LANDS) {
      if (from === here || !stock.hasChestOn(from)) continue;
      const there = missing.flatMap(([good, n]) => {
        const part = Math.min(n, stock.chestOf(from)[good] ?? 0);
        return part ? [[good, part] as const] : [];
      });
      if (!there.length) continue;
      const way = this.toIsle(from);
      this.step = { do: 'fetch', goods: Object.fromEntries(there), from };
      return way;
    }
    return null;
  }

  private camp(id: FolkId): Landmark | null {
    const camper = this.home.folk.camper(id);
    return camper ? { type: 'person', id, at: camper.body.position } : null;
  }
  /** What the easiest request asks for, and then the board. */
  private toFavor(): Landmark | null {
    const { folk, greatFires, player, hero } = this.home;
    const here = landAt(hero.position);
    const isHere = (neighbor: Neighbor) => neighbor.fire.id === here;
    // A trip over the sea only for a request when nobody has one on this side.
    const near = folk.asking.filter(isHere);
    const short = (goods: Goods) => total(player.stock.missing(goods));
    const [next] = (near.length ? near : folk.asking).sort(
      (a, b) => short(folk.costOf(a)) - short(folk.costOf(b)),
    );
    if (!next) return null;
    const { id } = next.fire;
    const cost = folk.costOf(next);
    const board: Landmark = { type: 'board', fire: id, at: greatFires.of(id).board };
    return this.toIsleWith(id, cost) ?? this.sourceOf(cost) ?? board;
  }

  /** The field, with what to do there: sow the right thing, water it, or wait. */
  private toField(crop?: CropId): Landmark | null {
    const { fields, player } = this.home;
    if (!player.gear.hoe) return this.toWare('hoe');
    const goal = fields.goal(crop);
    if (!goal) return this.toBuild('field');
    const wanted = crop ?? fields.crop ?? fields.last;
    if (goal.do === 'seeds' && fields.knows(wanted)) return this.toSeeds(wanted, goal.bed);
    if (crop && !fields.knows(crop)) this.step = { do: 'learn', crop };
    else if (goal.do === 'sow' && (fields.crop !== wanted || fields.forSeeds))
      this.step = { do: 'sow', crop: wanted };
    else this.step = { do: goal.do === 'sow' || goal.do === 'seeds' ? 'farm' : goal.do };
    if (goal.do === 'fill') return { type: 'water', at: fields.waterPlace };
    return { type: 'piece', piece: goal.bed };
  }
  /** Out of seeds: plant a crop for them, or look for a wild one. */
  private toSeeds(crop: CropId, bed: Piece): Landmark | null {
    const { player, wild } = this.home;
    if (player.stock.count(crop)) {
      this.step = { do: 'replant', crop };
      return { type: 'piece', piece: bed };
    }
    const at = wild.nearest(crop);
    this.step = { do: 'wild', crop };
    return at && { type: 'wild', crop, at };
  }
  private toMill(flour: number): Landmark | null {
    const { repairs, player, works, menu } = this.home;
    if (!repairs.isDone('mill')) return this.ruin('mill');
    const mill: Landmark = { type: 'place', id: 'mill', at: LANDMARK_SPOTS.mill };
    if (works.coming('flour') >= flour) this.step = { do: 'wait', at: 'mill' };
    else if (!player.stock.has(MILLING.needs)) return this.toField('wheat');
    else this.step = { do: 'grind', isOpen: menu?.id === 'mill' };
    return mill;
  }
  private toBed(): Landmark | null {
    const bed = this.home.ownBed;
    return bed ? { type: 'piece', piece: bed } : null;
  }
  /** Eat it, cook it, or find what goes in. */
  private toMeal(meal: MealId): Landmark | null {
    const { kitchen, player } = this.home;
    if (player.stock.count(meal)) {
      this.step = { do: kitchen.mealsLeft ? 'eat' : 'full' };
      return kitchen.mealsLeft ? null : this.toBed();
    }
    const source = this.sourceOf(mealInfo(meal).cost);
    if (source) return source;
    this.step = { do: 'cook', meal };
    return { type: 'fire', at: kitchen.fire };
  }

  /** To the helper who builds something, or to somebody who can. Null when it is the player's turn. */
  private toCrew(id: LandmarkId): Landmark | null {
    const { crew, helpers, strangers } = this.home;
    const build = crew.of(id);
    if (!build) return null;
    const [guest] = strangers.list;
    if (!helpers.length && guest) {
      if (guest.promised) return this.toHouse();
      this.step = { do: 'findHelper', name: guest.name };
      return { type: 'person', id: guest.id, at: guest.body.position };
    }
    const by = helpers.find((helper) => helper.id === build.by)?.name ?? null;
    this.step = { do: 'building', at: id, by };
    return { type: 'place', id, at: LANDMARK_SPOTS[id] };
  }

  /** The way down to a dungeon, or to the one that has to be beaten before it. */
  private toDungeon(id: DungeonId): Landmark | null {
    const { dungeons } = this.home;
    const goal = dungeons.open.has(id) || dungeons.canClear(id) ? id : dungeons.goal;
    const way = this.toIsle(dungeonInfo(goal).isle ?? 'home');
    if (way) return way;
    const build = this.home.crew.of(goal);
    if (build) {
      const helper = this.home.helpers.find(({ id: who }) => who === build.by);
      this.step = { do: 'digs', dungeon: goal, by: helper?.name ?? SCOUT.name };
      return { type: 'dungeon', id: goal, at: rubbleAt(goal) };
    }
    const step = dungeons.open.has(goal) ? 'descend' : dungeons.found.has(goal) ? 'clear' : 'seek';
    this.step = { do: step, dungeon: goal };
    return { type: 'dungeon', id: goal, at: rubbleAt(goal) };
  }
  /** The easiest dungeon where this captain is, or the strongest one where the player beat it. */
  private toCaptain(id: CaptainId): Landmark | null {
    const rank = this.home.player.hunts.rankOf(id) || 1;
    return this.toDungeon(dungeonOf(id, rank));
  }

  /** What a ruin still needs, or the ruin itself when the player has all of it. */
  private ruin(id: LandmarkId): Landmark | null {
    const { repairs } = this.home;
    const crew = this.toCrew(id);
    if (crew) return crew;
    const landmark: Landmark = { type: 'place', id, at: LANDMARK_SPOTS[id] };
    const step = repairInfo(id).steps[repairs.stepOf(id)];
    if (step && 'bring' in step) return this.toSite(repairs.needs(id), id, landmark, repairs.near === id);
    if (step) this.step = { do: 'work', at: id, label: step.label };
    return landmark;
  }

  private toMine(todo: 'crew' | 'deeper' | 'props' | 'breakwall' | 'emptycart'): Landmark {
    this.step = { do: todo };
    return { type: 'place', id: 'mine', at: LANDMARK_SPOTS.mine };
  }
  /** A stone from the cart, something to set it in, and the anvil. */
  private toStone(): Landmark | null {
    const { mine, player } = this.home;
    const { stock, items } = player;
    if (!STONE_IDS.some((id) => stock.count(id)))
      return this.toMine(mine.stones ? 'emptycart' : mine.crew.length ? 'deeper' : 'crew');
    if (!items.jewels.length) return this.toCraft(this.home.smithy.craftOf('plainring'));
    const anvil = this.piece('anvil');
    if (!anvil) return this.toBuild('anvil');
    this.step = { do: 'setstone' };
    return anvil;
  }
  /** What the next wall takes, or the crew while they are on their way to it. */
  private toLayer(): Landmark | null {
    const { mine } = this.home;
    if (mine.wall !== null) return this.toMine('breakwall');
    if (!mine.next) return this.toMine(mine.crew.length ? 'deeper' : 'crew');
    if (!mine.next.hasPick) return this.toWare('pick');
    return this.sourceOf(mine.next.cost) ?? this.toMine('props');
  }

  /** Where to find the first thing that is missing, or null when the player has it all. */
  private sourceOf(cost: Goods): Landmark | null {
    const { stock } = this.home.player;
    const missing = entries(stock.missing(cost));
    // Bars are made and not found, so what they are made of is shown instead.
    const goods = Object.fromEntries(missing.filter(([good]) => !isBar(good)));
    for (const [good, n] of missing) {
      if (n > 0 && stock.hasChest && !stock.room(good) && stock.nextUpgrade(good)) {
        this.step = { do: 'grow', good };
        return this.piece('chest');
      }
      this.step = { do: 'get', goods };
      const lying = this.lying(good);
      if (lying) return lying;
      if (good === 'wood') return this.tree();
      if (good === 'fish') return this.fish();
      if (isCrop(good)) return this.toField(good);
      if (good === 'milk') return this.cow();
      if (HUNTED.includes(good)) return this.toHunt();
      if (good === 'egg') return this.toAnimals('hen');
      if (good === 'wool') return this.toAnimals('sheep');
      if (good === 'flour') return this.toMill(n);
      if (isPart(good)) return this.toCaptain(PARTS[good].from);
      if (isBar(good)) return this.smelting(good, n);
      if (good === 'nails') return this.toNails();
      if (good === 'arrow') return this.toArrows();
      if (good === 'featherarrow') return this.toFeathers();
      if (good === 'rune') return this.toRunes();
      if (good === 'honey') return this.toHiding('bees');
      if (good === 'mushroom') return this.toHiding('hollow');
      if (good === 'heartwood') return this.toElder();
      if (good === 'syrup') return this.toSyrup();
      if (good === 'cloth') return this.toLoom(n);
      if (isWood(good)) return this.timber(good);
      return isRock(good) ? this.mine(good) : null;
    }
    return null;
  }
  // ---------- What woods and rocks hide ----------

  /** To a tree or a deposit that the player can work on, to tap it at the right moment. */
  private toKnack(type: 'tree' | 'rock'): Landmark | null {
    const { player, knack } = this.home;
    const needs = type === 'tree' ? FIND_LEVELS.creak : FIND_LEVELS.glint;
    if (!player.meets(needs)) return this.train(needs);
    const at = type === 'tree' ? this.practicePlant('tree') : this.deposit();
    if (at && (knack.target || at.type === 'plant')) this.step = { do: type === 'tree' ? 'creak' : 'glint' };
    return at;
  }
  /** The closest deposit with more than one piece that the player has the level and the pickaxe for. */
  private deposit(): Landmark | null {
    const { plants, hero, finds } = this.home;
    const here = this.landHere;
    const fits = (p: Plant): p is Rock =>
      p.type === 'rock' && p.whole > 1 && p.outer === here && this.home.masters(p) && !!finds.geodeIn(p);
    const any = (p: Plant): p is Rock =>
      p.type === 'rock' && p.whole > 1 && p.outer === here && this.home.masters(p);
    const plant = plants.nearest(hero.position, fits) ?? plants.nearest(hero.position, any);
    return plant?.type === 'rock' ? { type: 'plant', plant } : null;
  }
  private toHiding(find: TreeFindId): Landmark | null {
    const { player, plants, hero, finds } = this.home;
    const needs = FIND_LEVELS[TREE_FIND[find].opens];
    if (!player.meets(needs)) return this.train(needs);
    const here = this.landHere;
    const holds = (p: Plant) =>
      p.type === 'tree' && p.outer === here && finds.in(p).includes(find) && this.home.masters(p);
    const plant = plants.nearest(hero.position, holds);
    this.step = { do: 'hiding', find };
    return plant?.type === 'tree' ? { type: 'plant', plant } : null;
  }
  /** To an old tree with heartwood in it, or to one that the player has not seen yet. */
  private toElder(isNew = false): Landmark | null {
    const { elders, player, hero } = this.home;
    const all = elders.list.filter((elder) => (isNew ? !elder.found : elder.left > 0));
    const open = all.filter(({ info }) => isNew || player.meets(info.needs));
    if (!open.length && !isNew) return this.train(FIND_LEVELS.elder);
    const elder = this.closest(open);
    if (!elder) return null;
    if (!isNew && distance(elder, hero.position) < BESIDE) this.step = { do: 'heartwood' };
    return { type: 'elder', id: elder.id, at: { x: elder.x, z: elder.z } };
  }
  private toBones(): Landmark | null {
    const { bones, player, hero } = this.home;
    if (!player.meets(FIND_LEVELS.bones)) return this.train(FIND_LEVELS.bones);
    const bone = this.closest(bones.list.filter(({ isOut }) => !isOut));
    if (!bone) return null;
    if (distance(bone, hero.position) < BESIDE) this.step = { do: 'dig' };
    return { type: 'bones', id: bone.id, at: { x: bone.x, z: bone.z } };
  }
  /** On this land before any other, because a voyage takes long. */
  private closest<T extends Vec2>(all: readonly T[]): T | null {
    const { position } = this.home.hero;
    const away = (at: Vec2) => distance(at, position) + (this.home.sameLand(at, position) ? 0 : 10_000);
    return all.reduce<T | null>((best, at) => (best && away(best) <= away(at) ? best : at), null);
  }
  private toGeode(): Landmark | null {
    const { player } = this.home;
    if (GEODE_IDS.some((id) => player.stock.count(id))) {
      if (!this.piece('anvil')) return this.toBuild('anvil');
      this.step = { do: 'opengeode' };
      return this.piece('anvil');
    }
    if (!player.meets(FIND_LEVELS.geode)) return this.train(FIND_LEVELS.geode);
    this.step = { do: 'geode' };
    return this.deposit();
  }
  private toSyrup(): Landmark | null {
    const tree = this.home.pieces.nearest('saptree', this.home.hero.position);
    if (!tree) return this.toHomeFor('saptree');
    this.step = { do: 'syrup', ready: !!tree.pot?.n };
    return { type: 'piece', piece: tree };
  }
  /** What a home for animals takes, and then what they need. */
  private toAnimals(who: LivestockId): Landmark | null {
    const { livestock, pieces, hero, player, fields } = this.home;
    const { home: id, eats, n } = livestockInfo(who);
    const piece = pieces.nearest(id, hero.position);
    if (!piece?.barn) return this.toHomeFor(id);
    const { animals, feed } = piece.barn;
    if (!animals.length) return this.toCatch(who);
    const at: Landmark = { type: 'piece', piece };
    const { keepers } = livestock;
    const isCaredFor = isBarn(piece) && !!keepers.at(piece) && !keepers.whyNot(piece);
    if (isCaredFor) this.step = { do: 'letgrow', who };
    else if (animals.some(({ ready }) => ready * n > 0)) this.step = { do: 'tend', who };
    else if (feed >= eats || animals.some(({ left }) => left > 0)) this.step = { do: 'letgrow', who };
    else if (livestock.feeds.some((crop) => player.stock.count(crop))) this.step = { do: 'feed', who };
    else return this.toField(fields.last === 'onion' || fields.last === 'cotton' ? 'carrot' : fields.last);
    return at;
  }
  /** The closest home where somebody can look after the animals. */
  private toKeeper(): Landmark | null {
    const { livestock, strangers } = this.home;
    const barn = livestock.nearest;
    if (!barn) return this.toHomeFor('henhouse');
    if (!livestock.keepers.peopleFor(barn).length && strangers.list[0]) return this.toHouse();
    this.step = { do: 'keeper', who: whoIn(barn) };
    return { type: 'piece', piece: barn };
  }
  /** The place for animals, and until it is open the field that teaches about them. */
  private toHomeFor(piece: PieceId): Landmark | null {
    const lock = this.home.lockOn(piece);
    if (!lock) return this.toBuild(piece);
    const field = this.toField();
    this.step = { do: 'open', piece, lock };
    return field;
  }
  /** To an animal in the wild. */
  private toCatch(who: LivestockId): Landmark | null {
    const { livestock, herds, catching, hero } = this.home;
    if (!livestock.homeFor(who, hero.position)) return this.toHomeFor(livestockInfo(who).home);
    const at = who === 'cow' ? herds.closest(false)?.body.position : catching.closest(who);
    if (!at) return null;
    if (distance(at, hero.position) < CATCH_FROM) this.step = { do: 'catch', who };
    return { type: 'herd', who, at };
  }
  private toHunt(): Landmark | null {
    const { player, stalk } = this.home;
    if (!player.gear.bow) return this.toWare('bow');
    if (!player.stock.arrows) return this.toArrows();
    if (stalk.isWild()) {
      this.step = { do: 'hunt' };
      return null;
    }
    this.step = { do: 'goHunt' };
    const at = stalk.closestWild();
    return at && { type: 'hunt', at };
  }
  /** The closest cow that has milk. */
  private cow(): Landmark | null {
    const cow = this.home.herds.closest(true);
    return cow && { type: 'herd', who: 'cow', at: cow.body.position };
  }
  /** Something of a far island: the boat, the island, and once there the thing itself. */
  private abroad(good: GoodId): Landmark | null {
    const isle = ABROAD[good];
    if (!isle) return null;
    const { hero, boat } = this.home;
    if (outerAt(hero.position) === isle && !boat.aboard)
      return this.lying(good) ?? (isRock(good) ? this.rock(good) : this.tree(good));
    if (!boat.built || boat.info.reach < Infinity)
      return this.sourceOf(boatInfo('sailboat').cost) ?? { type: 'dock', at: this.home.dock };
    return this.atSea() ?? { type: 'islet', at: boat.destination((id) => id === isle) };
  }
  /** The way to the open sea: a boat first, and then on board. Null when the player is there. */
  private atSea(): Landmark | null {
    const { boat, dock } = this.home;
    if (boat.aboard) return null;
    if (boat.built) return { type: 'boat', at: boat.body.position };
    return this.sourceOf(boatInfo('raft').cost) ?? { type: 'dock', at: dock };
  }
  /** To the furnace with everything for so many bars, and until then to what is missing for all of them. */
  /** What is done and has no room stops the furnace. A larger chest helps, or making nails of it. */
  private toEmptyFurnace(good: GoodId | undefined): Landmark | null {
    const { stock } = this.home.player;
    if (!good) return null;
    if (stock.canUpgrade(good)) {
      this.step = { do: 'grow', good };
      return this.piece('chest');
    }
    const nails = NAIL_BAR_IDS.find((bar) => bar === good);
    const anvil = this.piece('anvil');
    if (!nails || !anvil || !this.home.player.meets({ skill: 'smithing', level: NAILS[nails].level }))
      return null;
    this.step = { do: 'nails' };
    return anvil;
  }
  private smelting(bar: BarId, bars: number): Landmark | null {
    const { pieces, hero, player } = this.home;
    const { stock } = player;
    const piece = pieces.nearest('furnace', hero.position);
    if (!piece) return this.toBuild('furnace');
    const metal = ORE_IDS.find((ore) => SMELT[ore].gives === bar)!;
    if (this.home.works.needsEmbers(metal)) return this.toGreatFire();
    if (!this.home.works.knows(metal)) return this.train({ skill: 'smelting', level: SMELT[metal].level });
    const stuck = this.toEmptyFurnace(piece.furnace!.out.find((made) => !stock.room(made)));
    if (stuck) return stuck;
    const coming = comingFrom(piece.furnace!, bar);
    if (coming >= bars) {
      this.step = { do: 'wait', at: 'furnace' };
      return { type: 'piece', piece };
    }
    const { needs } = SMELT[metal];
    const loads = entries(needs).map(([good, n]) => Math.floor(stock.limit(good) / n));
    // Without a chest, everything has to fit in the backpack.
    if (!stock.hasChest) loads.push(Math.floor(stock.carry / total(needs)));
    const load = Math.min(bars - coming, ...loads);
    const all = Object.fromEntries(entries(needs).map(([good, n]) => [good, n * load]));
    if (stock.has(all) || (stock.has(needs) && distance(piece, hero.position) < AT_FURNACE)) {
      const isOpen = this.home.menu?.piece === piece;
      this.step = isOpen ? { do: 'smelt', bar } : { do: 'bring', to: 'furnace' };
      return { type: 'piece', piece };
    }
    return this.sourceOf(all);
  }

  /** The first bars take minutes. That is time for the anvil, and then for a look at what lies around. */
  private whileMelting(furnace: Landmark | null): Landmark | null {
    if (!this.piece('anvil')) return this.toBuild('anvil');
    const [id] = this.home.explorer.missing;
    if (!id) return furnace;
    this.step = { do: 'explore' };
    return { type: 'place', id, at: LANDMARK_SPOTS[id] };
  }

  /** The camp for another furnace: the closest that has none. */
  private get campForFurnace(): Camp | null {
    const { camps, hero } = this.home;
    const near = (camp: Camp) => distance(camp, hero.position);
    const free = camps.used.filter((camp) => !camps.isFull(camp, 'furnace'));
    // One with a house goes before one that still needs it.
    return free.sort((a, b) => Number(b.open) - Number(a.open) || near(a) - near(b))[0] ?? null;
  }
  /** What to build next for another furnace. A new camp starts with a fire and a house. */
  private get nextForFurnace(): PieceId | null {
    const camp = this.campForFurnace;
    if (!camp) return 'campfire';
    return camp.open ? 'furnace' : this.wantedForHouse();
  }
  private toNextFurnace(): Landmark | null {
    const camp = this.campForFurnace;
    const next = this.nextForFurnace;
    const way = camp && !camp.open ? this.toHouse(next) : this.toBuild(next);
    if (!camp || !this.step || (this.step.do !== 'build' && this.step.do !== 'goHome')) return way;
    // Building starts there, also when it could be built where the hero is.
    if (distance(camp, this.home.hero.position) <= camp.radius) return null;
    this.step = { do: 'goCamp' };
    return { type: 'camp', at: camp };
  }

  /** To the furnace with what its next upgrade takes. */
  private enlarging(): Landmark | null {
    const { pieces, hero, works, menu } = this.home;
    const piece = pieces.nearest('furnace', hero.position);
    if (!piece) return this.toBuild('furnace');
    const next = works.nextUpgrade(works.stationOf(piece));
    const source = next && this.sourceOf(next.cost);
    if (source) return source;
    this.step = menu?.piece === piece ? { do: 'enlarge' } : { do: 'bring', to: 'furnace' };
    return { type: 'piece', piece };
  }

  /** Where to fish, and before that what the rod is made of. */
  private fish(): Landmark | null {
    const { player, fishing } = this.home;
    const at = fishing.next;
    return (player.rod ? null : this.sourceOf(ROD_COST)) ?? (at && { type: 'water', at });
  }
  /** The land under the hero, as wild plants know it. There are thousands of them, so nobody measures each. */
  private get landHere(): OuterId | undefined {
    return outerAt(this.home.hero.position) ?? undefined;
  }
  private tree(gives: GoodId = 'wood'): Landmark | null {
    const { plants, hero } = this.home;
    const here = this.landHere;
    const wanted = (p: Plant) =>
      p.type === 'tree' && p.index !== null && p.outer === here && timberOf(p.kind).gives === gives;
    // Not every wood grows on both sides of the river.
    const plant =
      plants.nearest(hero.position, (p) => wanted(p) && !HOME_RIVER.between(hero.position, p)) ??
      plants.nearest(hero.position, wanted);
    if (plant?.type === 'tree') return { type: 'plant', plant };
    // It does not grow on this side of the water.
    const far = plants.nearest(
      hero.position,
      (p) => p.type === 'tree' && p.index !== null && timberOf(p.kind).gives === gives,
    );
    return far ? (this.atSea() ?? { type: 'islet', at: far }) : null;
  }
  /** What the next axe or pickaxe still needs, or the anvil. */
  private better(tool: 'axe' | 'pick'): Landmark | null {
    return this.home.player.gear[tool] ? this.toWare(tool) : this.toForge(FLINT_PICK_COST);
  }
  /** A tree of some wood, and before that the level and the axe for it. */
  private timber(wood: WoodId): Landmark | null {
    const { needs, tier } = TIMBER[wood];
    const { player } = this.home;
    if (needs && !player.meets(needs)) return this.train(needs);
    if (player.gear.axe < tier) return this.better('axe');
    return ABROAD[wood] ? this.abroad(wood) : this.tree(wood);
  }
  /** A rock, and before that the level and the pickaxe for it. */
  private mine(kind: RockKind): Landmark | null {
    const { needs, tier } = ROCKS[kind];
    const { player } = this.home;
    if (needs && !player.meets(needs)) return this.train(needs);
    if (player.gear.pick < tier) return this.better('pick');
    return ABROAD[kind] ? this.abroad(kind) : this.rock(kind);
  }
  private rock(kind: RockKind): Landmark | null {
    const { plants, hero } = this.home;
    const here = this.landHere;
    const wanted = (p: Plant) => p.type === 'rock' && p.kind === kind;
    const plant = plants.nearest(hero.position, (p) => wanted(p) && p.outer === here);
    if (plant?.type === 'rock') return { type: 'plant', plant };
    // Nothing left here, so the next ones are across the water.
    const { boat } = this.home;
    const inReach = (p: Plant) => wanted(p) && (!p.outer || boat.reaches(p.outer));
    const far = boat.built && plants.nearest(hero.position, inReach);
    return far ? (this.atSea() ?? { type: 'islet', at: far }) : null;
  }
  private lying(what: LooseId): Landmark | null {
    const loose = this.home.lying(what);
    if (!loose) return null;
    // Logs and stones that were left across the water are no reason to sail: there are more on this side.
    const isHere = this.home.sameLand(loose, this.home.hero.position);
    return isHere || ONLY_LOOSE.includes(what) ? { type: 'loose', loose } : null;
  }
  private piece(id: PieceId): Landmark | null {
    const piece = this.home.pieces.nearest(id, this.home.hero.position);
    return piece && { type: 'piece', piece };
  }
}
