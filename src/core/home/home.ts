import {
  SWING,
  BAR_IDS,
  CELL,
  DOCK_COST,
  entries,
  boatInfo,
  ISLE_IDS,
  ISLET_IDS,
  isIslet,
  restyles,
  SKILLS,
  timberOf,
  FLINT_PICK_COST,
  FLINT_POWER,
  fishInfo,
  FISH_POT,
  isPot,
  KNACK,
  POTS,
  type PotId,
  type WareId,
  type Make,
  type SlotId,
  FIRE,
  GOODS,
  GOOD_IDS,
  HELPER_IDS,
  HELPER,
  LANDMARK_IDS,
  FAVORS,
  folkInfo,
  PICKUP,
  PICKUP_OWN,
  PICKUP_SMALL,
  pieceInfo,
  pieceRadius,
  REACH,
  ROD_COST,
  ROCKS,
  MOST_LYING,
  SETTLE,
  TAP_REACH,
  TAP_ROCK,
  TAP_SLACK,
  SECOND_FURNACE,
  RARE_PIECES,
  roleOf,
  worksAs,
  total,
  TOOL_POWER,
  TREE,
  WORK_DISTANCE,
  XP,
  type GearId,
  type GoodId,
  type HelperId,
  type MinerId,
  type Goods,
  type IsletId,
  type MadeId,
  type OuterId,
  type LooseId,
  type PieceId,
  type SiteId,
  type StationId,
  type PieceKind,
  type RepairMove,
  TRADER,
  VILLAGE,
  type DungeonId,
  ENTRANCE,
  type PartId,
  WAYSTONE,
  WAYSTONE_IDS,
  waystoneAt,
} from '../data';
import type { Emitter } from '../events';
import type { GameEvents, HintId } from '../gameEvents';
import { distance, distanceToLine, headingTo, lerp, type Vec2 } from '../math';
import type { Player } from '../player';
import type { Rng } from '../rng';
import { gemsFor, makeTwin, newQueue } from '../rules/workQueue';
import type { FishChance } from '../rules/fishing';
import { blockWalls, inRoom, snap, type Placed, type Room, type Spot } from '../rules/grid';
import { Near } from '../rules/near';
import type { Ashore, LandId } from '../rules/stock';
import { newSoil, type Chore } from '../rules/fields';
import { spoilsHouse, stateOf } from '../rules/houses';
import { Ground, type Circle } from '../rules/path';
import { Body, pushOut } from '../sim/body';
import type { Timers } from '../sim/timers';
import { Builder } from './builder';
import { Camps } from './camps';
import { Drops } from './drops';
import { newOrders, Orders, type OrdersState } from './orders';
import { Smithy } from './smithy';
import { Collector } from './collector';
import { Crew, type BuildState } from './crew';
import { Elders, type EldersState } from './elders';
import { Bones, type BonesState } from './bones';
import { Finds } from './finds';
import { Knack } from './knack';
import { Powder } from './powder';
import type { KeeperReport } from './keepers';
import { DeepMine, newMine, type MineReport, type MineState } from './deepMine';
import { Fields, newFields, type FieldsState } from './fields';
import { newWild, Wild, type WildState } from './wild';
import { DEER_RADIUS, DeerHerds, newDeer, type DeerState } from './deer';
import { Stalk } from './stalk';
import { Herds, newHerds, type Cow, type HerdsState } from './herds';
import { Catching, newCatching, type CatchingState } from './catching';
import { BARN_IDS, isBarn, Livestock } from './livestock';
import { Fishing, newFish } from './fishing';
import { Folk, newFolk, type FolkState } from './folk';
import { type GreatFire, GreatFires, type GreatFiresState } from './greatFire';
import { Guide } from './guide';
import { Harbor } from './harbor';
import { Hearths, type HearthState } from './hearths';
import { Helper, newHelper, type HelperState } from './helpers';
import {
  BUILDABLE,
  CAMP,
  CAMP_OBSTACLES,
  FIRST_FLINT,
  HOME_RIVER,
  settledInland,
  START,
  WALKABLE,
} from './island';
import { Explorer, newExploration, type ExploreState } from './explore';
import { clutterOf, FIRES, footprint } from './layout';
import { stepLoose, type Loose } from './loose';
import { newQuickMoves, QuickMoves, type QuickMovesState } from './quickMoves';
import { HousePlan, type PlanState } from './housePlan';
import { Kitchen } from './kitchen';
import { Night } from './night';
import { Pens } from './pens';
import { Pieces, PLAYER, type Piece } from './pieces';
import { Boat, type BoatState } from './boat';
import { atDockEnd, DOCK, dockHeight, inlandAt, isletAt, isOnDock, landAt, onDock, outerAt } from './sea';
import { doorstepOf, Dungeons, entranceWalls, newDungeons, type DungeonsState } from './dungeons';
import { Repairs, type RepairsState } from './repairs';
import { settle, settleCamps } from './settle';
import { Wind } from './wind';
import { newWorks, Works, type Station, type WorksState } from './works';
import { Strangers } from './strangers';
import { newVillage, Village, type VillageState } from './village';
import { isOnJetty, jettyHeight, villageObstacles } from './villageLayout';
import { newSurprises, Surprises, type SurprisesState } from './surprises';
import {
  isInWay,
  isOwn,
  sizeOf,
  Plants,
  yieldOf,
  type Plant,
  type Rock,
  type Tree,
  type PlantsState,
  type Sapling,
  type Target,
} from './plants';

export interface HomeState extends PlantsState {
  pieces: Piece[];
  /** Where a house comes that is not finished. */
  plan: PlanState | null;
  /** Things on the ground. */
  loose: { what: LooseId; x: number; z: number }[];
  helpers: HelperState[];
  /** Those who wait for a home that the player promised. */
  promised: HelperId[];
  /** What the dock still needs. */
  dock: Goods;
  boat: BoatState | null;
  /** Steps of the breakwater. */
  harbor: number;
  /** Where the player was. Null is at the camp. */
  hero: (Vec2 & { aboard: boolean }) | null;
  fields: FieldsState;
  works: WorksState;
  wild: WildState;
  herds: HerdsState;
  catching: CatchingState;
  deer: DeerState;
  /** Fish left at each fishing spot. */
  fish: number[];
  map: ExploreState;
  quickMoves: QuickMovesState;
  /** The wood on campfires where the player has a home. */
  hearths: HearthState[];
  /** Landmarks that the player began to repair. */
  repairs: RepairsState;
  /** What helpers build, or will build. */
  builds: BuildState[];
  /** Those that the player knows, with the place that they got. */
  greatFires: GreatFiresState;
  /** The Deep Mine below the lost mine. */
  mine: MineState;
  /** The neighbours of the old village. */
  folk: FolkState;
  orders: OrdersState;
  /** Storms, the trader and buried treasure. */
  surprises: SurprisesState;
  village: VillageState;
  /** The oldest trees, and bones in the ground. Only those that the player knows. */
  elders: EldersState;
  bones: BonesState;
  /** Kegs of powder that were used today. */
  kegs: number;
  /** Ways down that the player found and cleared. */
  dungeons: DungeonsState;
  /** Whether the hero starts on trees and rocks by themselves. */
  autoWork: boolean;
  /** What opened in the build menu and was looked at there. Null in a home from before that was noted. */
  knownPieces: PieceId[] | null;
  /** From before campfires: what stands far from one gets what it needs, once. */
  needsCamps?: boolean | undefined;
}
export const newHome = (): HomeState => ({
  felled: [],
  mined: [],
  veins: {},
  planted: [],
  outer: {},
  dungeons: newDungeons(),
  pieces: [],
  plan: null,
  loose: [{ what: 'flint', ...FIRST_FLINT }],
  helpers: [],
  promised: [],
  dock: { ...DOCK_COST },
  boat: null,
  harbor: 0,
  hero: null,
  fields: newFields(),
  works: newWorks(),
  wild: newWild(),
  herds: newHerds(),
  catching: newCatching(),
  deer: newDeer(),
  fish: newFish(),
  map: newExploration(),
  quickMoves: newQuickMoves(),
  hearths: [],
  repairs: {},
  builds: [],
  greatFires: {},
  mine: newMine(),
  folk: newFolk(),
  orders: newOrders(),
  surprises: newSurprises(),
  village: newVillage(),
  elders: {},
  bones: {},
  kegs: 0,
  autoWork: true,
  knownPieces: [],
});

/** Something large that takes its material bit by bit. */
export interface Site extends Vec2 {
  readonly cost: Goods;
  left: Goods;
  open: boolean;
}

/** The menu of something that the hero stands at. The player can walk on without closing it first. */
export type PlaceMenu =
  | {
      id: 'chest' | 'field' | 'barn';
      piece: Piece;
      station?: undefined;
      at?: undefined;
      cow?: undefined;
      helper?: undefined;
    }
  /** To milk or to attack. */
  | { id: 'cow'; cow: Cow; piece?: undefined; station?: undefined; at?: undefined; helper?: undefined }
  /** What to fetch, or what they brought. */
  | { id: 'helper'; helper: Helper; piece?: undefined; station?: undefined; at?: undefined; cow?: undefined }
  /** What has a queue. The mill is no piece, because nobody built it here. */
  | {
      id: StationId;
      piece: Piece | null;
      station: Station;
      at?: undefined;
      cow?: undefined;
      helper?: undefined;
    }
  | { id: 'campfire'; piece?: undefined; station?: undefined; at: Vec2; cow?: undefined; helper?: undefined };
/** Or the dishes, which the player opens anywhere with the button. */
export type QuickMenu =
  | PlaceMenu
  | {
      id: 'dishes';
      piece?: undefined;
      station?: undefined;
      at?: undefined;
      cow?: undefined;
      helper?: undefined;
    };

/** What the button beside the thumb does right now. */
export interface Offer {
  id:
    | 'talk'
    /** A wild hen, and letting go of an animal. */
    | 'grab'
    | 'setdown'
    | 'greet'
    | 'requests'
    | 'make'
    | 'rod'
    | 'pull'
    /** The hammer on hot metal. */
    | 'strike'
    | 'cast'
    | 'empty'
    | 'practise'
    | 'boat'
    | 'fetch'
    | 'unload'
    | 'mend'
    | 'cargo'
    | 'board'
    | 'land'
    | 'light'
    | 'cook'
    | 'eat'
    | 'sleep'
    | 'rest'
    | 'enter'
    | 'rubble'
    | 'forge'
    | 'gear'
    | 'menu'
    | 'grow'
    | 'fell'
    | 'work'
    | 'clear'
    | 'repair'
    | 'mine'
    | 'trade'
    | 'salvage'
    | 'dig'
    | 'heartwood'
    | 'bones'
    | 'powder'
    | 'field';
  label: string;
  cost?: Goods;
  gems?: number;
  /** What may bite here, the most likely first. */
  fishes?: FishChance[];
  /** Instead of a button: what stands here opens a small menu, and walking on closes it. */
  menu?: QuickMenu;
  /** False shows the button greyed out, with its price. */
  ready: boolean;
  run: () => void;
}
/** At these the hero waits for the player instead of wandering off to a tree. */
const WAITS_AT: readonly Offer['id'][] = [
  'talk',
  'requests',
  'light',
  'cook',
  'sleep',
  'rest',
  'enter',
  'rubble',
  'forge',
  'gear',
  'menu',
  'grow',
  'boat',
  'cast',
  'repair',
  'mine',
  'trade',
  'salvage',
  'dig',
  'heartwood',
  'bones',
];

export interface AwayReport {
  /** Helpers who came back, with what they hold. */
  back: { id: HelperId; goods: Goods }[];
  bars: number;
  flour: number;
  cloth: number;
  trees: number;
  /** Field beds that are ripe since then. */
  crops: number;
  /** What helpers rebuilt. */
  built: SiteId[];
  /** Eggs, wool and milk that wait at home. */
  animals: Goods;
  /** From the Deep Mine. Null without a crew. */
  mine: MineReport | null;
  /** What keepers did for the animals. */
  kept: KeeperReport[];
}

export interface World {
  events: Emitter<GameEvents>;
  player: Player;
  rng: Rng;
  timers: Timers;
}

/** The river, as things that stand in the way. */
interface GroundCache {
  key: string;
  /** Walls of houses, and fences around animals. */
  walls: readonly Placed[];
  ground: Ground;
  wilds?: Ground;
}
const WATER: ReadonlySet<Circle> = new Set<Circle>(HOME_RIVER.deep);
const HERO_RADIUS = 0.32;
/** From this close the hero uses a furnace, an anvil or a chest. */
const STATION_REACH = 2.5;
/** And from this close they read the notice board. */
const BOARD_REACH = 2.1;
/** Seconds of standing still before a menu opens. Less than `SETTLE`, or the hero would start to chop first. */
const MENU_AFTER = 0.08;
/** What the hero can do something at. */
const STATIONS_HERE = [
  'furnace',
  'anvil',
  'chest',
  'gearchest',
  'fishpot',
  'saptree',
  'loom',
  'dummy',
  ...BARN_IDS,
] as const;
/** A menu that was put away opens by itself again once the hero was this far from it. */
const LEAVES = 3.5;
/** These come and go with every stroke of the hero, so they do not show beside the field and the dishes. */
const BETWEEN_STROKES: readonly Offer['id'][] = ['greet', 'fell', 'work', 'clear', 'powder'];
/** From this close the player sees someone leave their camp. */
const SEES_LEAVE = 12;
const WALK_SPEED = 6;
/** Floor laid outdoors is a path. */
const PATH_SPEED = 1.25;
const APPROACH_SPEED = 5;
/** The home island: walk, stop near something to work on it, build, and let time do the rest. */
export class HomeSim {
  readonly events: Emitter<GameEvents>;
  readonly player: Player;
  readonly rng: Rng;
  readonly plants: Plants;
  readonly pieces: Pieces;
  readonly camps: Camps;
  readonly hero = new Body(START, 2.4);
  readonly helpers: Helper[] = [];
  /** Camped out in the world, for the player to find. */
  readonly strangers: Strangers;
  readonly loose: Loose[] = [];
  /** The dock in the harbor bay. It is walked on once it is open. */
  readonly dock: Site;
  readonly boat: Boat;
  readonly harbor: Harbor;
  readonly wind: Wind;
  readonly builder: Builder;
  readonly guide: Guide;
  readonly night: Night;
  readonly fishing: Fishing;
  readonly fields: Fields;
  readonly works: Works;
  readonly smithy: Smithy;
  readonly drops: Drops;
  readonly wild: Wild;
  readonly herds: Herds;
  readonly catching: Catching;
  readonly deer: DeerHerds;
  /** A hunt for deer, with rules of its own. */
  readonly stalk: Stalk;
  readonly livestock: Livestock;
  readonly pens: Pens;
  readonly kitchen: Kitchen;
  readonly hearths: Hearths;
  readonly explorer: Explorer;
  readonly quickMoves: QuickMoves;
  readonly repairs: Repairs;
  readonly crew: Crew;
  readonly mine: DeepMine;
  /** Writes down in the book what the player finds. */
  readonly collector: Collector;
  readonly surprises: Surprises;
  readonly village: Village;
  readonly dungeons: Dungeons;
  readonly greatFires: GreatFires;
  readonly folk: Folk;
  /** What people want from the anvil. */
  readonly orders: Orders;
  readonly elders: Elders;
  readonly bones: Bones;
  /** What trees and deposits hide. */
  readonly finds: Finds;
  /** A tree that shakes, or a piece with a crack. */
  readonly knack: Knack;
  readonly powder: Powder;
  /** The house that the player is building. */
  readonly plan: HousePlan;

  /** From the thumb stick: where to walk, and how fast (0 to 1). */
  /** The thumb: the way it walks and how fast. On a boat `across` is the rudder and `up` the sail. */
  readonly input = { heading: 0, amount: 0, across: 0, up: 0 };
  /** False on the title screen, where the hero only stands by the fire. */
  playing = false;
  /** An open sheet pauses the hero, not the world. */
  sheetOpen = false;
  /** Whether the hero starts on trees and rocks by themselves. Without it they wait for a tap or the button. */
  autoWork: boolean;
  /** What the hero works on or walks to, or what the button would start on. */
  target: Target | null = null;
  offer: Offer | null = null;
  /** 0 to 1. For dust, the bouncing backpack, and picking up. */
  walking = 0;
  /** In the hero's right hand. */
  holding: GearId | 'bow' | 'staff' | 'hammer' | 'flint' | 'rod' | 'shovel' | 'can' | null = null;
  /** Since the game was opened. A new player gets a hint until then. */
  hasWalked = false;

  private readonly timers: Timers;
  /** Where the player was when the game was closed. Until Play they sit by the fire. */
  private left: HomeState['hero'];
  /** Whether the player had a house a moment ago. */
  private housed = false;
  /** Campfires where the player has a house. */
  private openCamps = 0;
  /** Seconds since the thumb left the screen. Negative while the hero needs a moment for something else. */
  still = -0.3;
  /** Where the thumb let go. Work starts from trees around this place. */
  private readonly anchor: Vec2 = { ...START };
  /** Goes up with every stop, so a hint is given once per stop. */
  private stops = 0;
  private readonly hinted = new Map<HintId, number>();
  private refusedAt = -Infinity;
  private time = 0;
  /** Seconds spent walking to a target. After a few, the hero gives up on it. */
  private walkingTo = 0;
  private readonly unreachable = new Set<Target>();
  /** What the player asked for with a tap or the button. */
  private asked: Target | null = null;
  /** What the hero leaves standing, because its goods have no room. */
  private spared: Target | null = null;
  /** The player just put a menu away. No other one takes its place before the next step. */
  private menuShut = false;
  /** Menus that the player put away, and where. They stay away until the hero has left. */
  private putAway: { menu: PlaceMenu; at: Vec2 }[] = [];
  /** The one of them that the hero stands at, for the button that opens it again. */
  shutMenu: PlaceMenu | null = null;
  /** What the button would do without the open menu. It shows above the menu, so that nothing is covered. */
  beside: Offer | null = null;
  /** Whether the thumb already walked or steered in the last step. */
  private wasPushed = false;
  private readonly cooldown = { stow: 0, feed: 0 };
  private groundCache: GroundCache | null = null;
  /** What never moves: water, hills, landmarks and fires. */
  readonly fixed: Near<Circle>;
  private built = new Near<Circle>();

  constructor(world: World, state: HomeState) {
    this.events = world.events;
    this.player = world.player;
    this.rng = world.rng;
    this.timers = world.timers;
    this.pieces = new Pieces(state.pieces);
    this.pens = new Pens(this);
    const { treasure } = state.surprises;
    this.plants = new Plants(
      state,
      (at, r) => this.isBuiltOver(at, r) || (!!treasure && distance(treasure, at) < r + 1.5),
      (plant) => this.isCovered(plant) || (!!treasure && distance(treasure, plant) < plant.r + 1.5),
    );
    // The craters came later than some houses.
    for (const p of [...this.plants.list]) if (isStar(p) && this.isBuiltOver(p)) this.plants.remove(p);
    this.camps = new Camps(this.pieces);
    this.plan = new HousePlan(this, state.plan);
    this.dock = site(onDock(1), DOCK_COST, state.dock);
    this.greatFires = new GreatFires(this, state.greatFires);
    this.elders = new Elders(this, state.elders);
    this.bones = new Bones(this, state.bones);
    this.finds = new Finds(this);
    this.knack = new Knack(this);
    this.powder = new Powder(this, state.kegs);
    for (const l of state.loose) this.lay(l.what, l);
    this.fixed = new Near<Circle>([
      ...CAMP_OBSTACLES,
      ...FIRES.slice(1).map((fire) => ({ ...fire, r: 0.95 })),
      ...WAYSTONE_IDS.map((id) => ({ ...waystoneAt(id), r: WAYSTONE.radius })),
      ...entranceWalls,
      ...HOME_RIVER.deep,
      ...this.plants.scenery.flatMap(footprint),
      ...this.plants.props.filter(({ r }) => r > 0),
      ...this.elders.list,
      ...villageObstacles(0),
    ]);
    this.strangers = new Strangers(
      this,
      state.helpers.map(({ id }) => id),
      state.promised,
    );
    this.repairs = new Repairs(this, state.repairs);
    this.crew = new Crew(this, state.builds);
    this.mine = new DeepMine(this, state.mine);
    this.collector = new Collector(this);
    this.dungeons = new Dungeons(this, state.dungeons);
    this.surprises = new Surprises(this, state.surprises);
    this.fixed.add(this.surprises.trader.obstacle);
    this.village = new Village(this, state.village);
    this.kitchen = new Kitchen(this);
    this.hearths = new Hearths(this, state.hearths);
    this.folk = new Folk(this, state.folk);
    this.orders = new Orders(this, state.orders);
    this.harbor = new Harbor(this, state.harbor);
    this.wind = new Wind(this, this.player.energy.nights);
    this.boat = new Boat(this, state.boat);
    this.left = state.hero;
    this.autoWork = state.autoWork;
    this.builder = new Builder(this, state.knownPieces);
    this.guide = new Guide(this);
    this.night = new Night(this);
    this.fishing = new Fishing(this, state.fish);
    this.fields = new Fields(this, state.fields);
    this.works = new Works(this, state.works);
    this.smithy = new Smithy(this);
    this.drops = new Drops(this);
    this.wild = new Wild(this, state.wild);
    this.herds = new Herds(this, state.herds);
    this.catching = new Catching(this, state.catching);
    this.deer = new DeerHerds(this, state.deer);
    this.stalk = new Stalk(this);
    this.livestock = new Livestock(this);
    settle(this);
    this.drops.layString();
    this.hero.place(this.freeSpot(START));
    this.explorer = new Explorer(this, state.map);
    this.quickMoves = new QuickMoves(this, state.quickMoves);
    for (const helper of state.helpers) this.helpers.push(new Helper(this, helper));
    this.folk.load(state.folk);
    this.shareBeds();
    if (state.needsCamps) settleCamps(this);
    this.pens.settle();
    this.housed = this.isHoused;
    this.hearths.update();
    this.checkChest();
    this.moveStorage();
    const { energy, quests } = this.player;
    energy.full = Math.max(this.night.fullDay, energy.left);
    energy.slows = quests.did('bed') || quests.isDone('bed');
    this.night.noteComfort();
    this.openCamps = this.countOpenCamps();
    this.takeTool('axe');
    // The game may have been closed just before someone moved in.
    if (state.promised.length || state.folk.promised.length) this.timers.after(1, () => this.moveIn());
  }

  save(): HomeState {
    return {
      ...this.plants.save(),
      dungeons: this.dungeons.save(),
      pieces: this.pieces.save(),
      plan: this.plan.save(),
      loose: this.loose.filter((l) => l.taken === null).map(({ what, x, z }) => ({ what, x, z })),
      helpers: this.helpers.map((helper) => helper.save()),
      promised: this.strangers.promised.map(({ id }) => id),
      dock: { ...this.dock.left },
      boat: this.boat.save(),
      harbor: this.harbor.level,
      hero: this.left ?? this.boat.heroAt,
      fields: this.fields.save(),
      works: this.works.save(),
      wild: this.wild.save(),
      herds: this.herds.save(),
      catching: this.catching.save(),
      deer: this.deer.save(),
      fish: this.fishing.save(),
      map: this.explorer.save(),
      quickMoves: this.quickMoves.save(),
      hearths: this.hearths.save(),
      repairs: this.repairs.save(),
      builds: this.crew.save(),
      greatFires: this.greatFires.save(),
      mine: this.mine.save(),
      folk: this.folk.save(),
      orders: this.orders.save(),
      surprises: this.surprises.save(),
      village: this.village.save(),
      elders: this.elders.save(),
      bones: this.bones.save(),
      kegs: this.powder.used,
      autoWork: this.autoWork,
      knownPieces: this.builder.menu.save(),
    };
  }

  /** The player pressed Play, and goes on where they left. */
  play(): void {
    this.playing = true;
    // Homes from before there was comfort.
    if (this.night.comfort) this.player.reach('furnish', this.night.comfort);
    this.countSettled();
    this.orders.fill();
    this.collector.catchUp();
    const { left, hero } = this;
    this.left = null;
    if (!left) return;
    if (left.aboard) this.boat.resume();
    else if ((this.dock.open && isOnDock(left)) || isOnJetty(left)) hero.place(left);
    else hero.place(this.standable(left));
    Object.assign(this.anchor, hero.position);
    this.look();
    this.updateOffer();
  }
  /** Which chests are in reach, and whether the boat is. */
  private look(): void {
    const { boat, hero, player } = this;
    const { stock } = player;
    // In the air it is not clear yet.
    if (boat.hopping) return;
    // Without a chest here, who walks on has seen what is on board.
    if (boat.arrived && !stock.hasChest && !boat.inReach) boat.arrived = false;
    const land = boat.aboard ? null : landAt(hero.position);
    const byBoat = boat.aboard || (boat.built && boat.shore === (outerAt(hero.position) ?? 'home'));
    if (land === stock.land && byBoat === stock.byBoat) return;
    stock.land = land;
    stock.byBoat = byBoat;
    this.events.emit('changed', undefined);
  }
  /** Islets are too small for the ground that helpers walk on. */
  private standable(at: Vec2): Vec2 {
    return isletAt(at) && !this.isBlocked(at, HERO_RADIUS) ? at : this.freeSpot(at);
  }

  // ---------- Every step ----------

  step(dt: number): void {
    const { hero } = this;
    this.time += dt;
    hero.begin();
    // The player opened build mode, moved away or did something else before the last blow.
    this.smithy.update(dt);
    this.look();
    this.hearths.update();
    this.pass(dt);
    // Who opened the dishes while walking may walk on, and a new push puts them away.
    const isPushed = this.input.amount > 0;
    if (!this.controllable || (isPushed && !this.wasPushed)) this.kitchen.choose(false);
    this.wasPushed = isPushed;
    if (this.night.step(dt)) {
      this.walking = 0;
      hero.step(dt);
      this.stepOthers(dt);
      return this.updateOffer();
    }
    if (this.stalk.active) return this.stepHunt(dt);
    // A voyage is a rest: only fishing costs energy at sea, or the way to far islands would take the whole day.
    // Nobody has to hurry in a menu, but the land is work.
    if (
      this.controllable &&
      (!this.menu || this.menu.id === 'field' || this.isBusyEating) &&
      (!this.boat.aboard || this.fishing.phase) &&
      !this.catching.isGoing &&
      !this.smithy.hot
    )
      this.tire(dt);
    if (this.boat.hopping || this.boat.aboard) return this.stepAtSea(dt);

    const amount = this.controllable && this.still > -2 && !this.catching.tripped ? this.input.amount : 0;
    this.walking = amount;
    if (amount) this.walk(amount, dt);
    if (this.isPlanning) this.fishing.stop();
    if (this.playing && !this.isPlanning) {
      if (amount) this.stopWork();
      else this.work(dt);
    }
    if (this.walking > 0.5) hero.move('run', 0.75 + this.walking * 0.5);
    else if (this.walking) hero.move('walk', 1.3);
    else if (!this.fishing.phase && !this.smithy.isWalking) hero.move('idle');
    if (this.controllable) this.fishing.step(dt);
    hero.lift = this.floorAt(hero.position);
    this.survey();
    if (this.controllable) {
      if (amount) {
        this.fields.walkOver();
        this.wild.walkOver();
      }
      this.fields.fill();
    }
    if (this.walking && this.playing) this.deer.startle();
    this.herds.keepOut(hero.position, HERO_RADIUS);
    this.keepOut(hero.position, HERO_RADIUS, 0.3);
    hero.step(dt);
    if (this.playing) this.explorer.step(dt);

    this.wild.step(dt);
    this.fishing.watch();
    this.fields.watch();
    this.stepLoose(dt);
    this.stow(dt);
    this.feedSites(dt);
    this.plan.update(dt);
    if (this.controllable) {
      this.repairs.step(dt);
      this.greatFireHere.update(dt);
      this.elders.update();
      this.bones.update();
    }
    this.powder.step(dt);
    this.pens.step();
    this.stepOthers(dt);
    this.updateOffer();
  }

  /** On a hunt the day stands still, and there is nothing to do but to listen, sneak and shoot. */
  private stepHunt(dt: number): void {
    const { hero, stalk } = this;
    this.target = this.spared = null;
    const length = stalk.walk(this.controllable ? this.input.amount : 0, this.input.across, dt);
    const { how, speed } = stalk.step;
    this.walking = how === 'run' ? this.input.amount : 0;
    if (length) {
      hero.heading = this.input.heading;
      this.advance(length);
    }
    hero.heading = stalk.look;
    if (length && hero.busy) hero.stop();
    if (how === 'run') hero.move('run', 0.6 + (speed / WALK_SPEED) * 0.5);
    else if (how === 'sneak') hero.move('sneak', 0.45 + speed * 0.42);
    else hero.move(stalk.drawn === null ? 'crouch' : 'aim');
    hero.lift = this.floorAt(hero.position);
    this.survey();
    this.herds.keepOut(hero.position, HERO_RADIUS);
    this.keepOut(hero.position, HERO_RADIUS, 0.3);
    hero.step(dt);
    if (this.controllable) stalk.update(dt);
    this.explorer.step(dt);
    this.stepLoose(dt);
    this.stepOthers(dt);
    this.updateOffer();
  }

  private stepOthers(dt: number): void {
    for (const helper of this.helpers) helper.step(dt);
    this.strangers.step(dt);
    this.herds.step(dt);
    this.catching.step(dt);
    this.deer.step(dt);
    this.livestock.step(dt);
    this.folk.step(dt);
    this.surprises.step(dt);
    this.village.step(dt);
    if (this.playing) this.dungeons.step(dt);
    if (this.playing) this.collector.step(dt);
  }

  /** On the boat, and on the way to it and back. */
  private stepAtSea(dt: number): void {
    const { hero, boat, fishing } = this;
    this.target = this.spared = null;
    this.walking = 0;
    this.wind.step(dt);
    if (boat.stepHop(dt)) {
      this.stopWork();
      this.still = -0.4;
    } else {
      if (this.controllable && this.input.amount) fishing.stop();
      boat.move(dt, this.controllable);
      if (boat.aboard && this.controllable) {
        fishing.step(dt);
      }
      if (boat.aboard && !fishing.phase) hero.move('idle');
      hero.lift = boat.info.deck;
      this.stow(dt);
    }
    hero.step(dt);
    if (this.playing) this.explorer.step(dt);
    this.stepLoose(dt);
    this.stepOthers(dt);
    this.updateOffer();
  }

  private tire(dt: number): void {
    const { energy } = this.player;
    // By the light of a spirit lantern the player can work on.
    energy.lit = !!this.camps.at(this.hero.position)?.items.some((p) => p.id === 'spiritlamp');
    const before = energy.stage;
    energy.use(dt);
    if (energy.stage !== before) this.events.emit('tired', { stage: energy.stage });
  }

  /** What goes on by itself, also while the player is in a dungeon. */
  pass(dt: number): void {
    this.works.pass(dt);
    this.quickMoves.pass(dt);
    for (const sapling of this.plants.saplings) {
      sapling.left -= dt * this.repairs.growth;
      this.growUp(sapling);
    }
    this.fields.pass(dt);
    this.fields.giveWay();
    this.fillPots(dt);
    this.livestock.pass(dt);
    this.mine.pass(dt, this.crew.pass(dt).busy);
    for (const helper of this.helpers) if (helper.pass(dt)) this.events.emit('helperBack', { helper });
    this.drops.update(dt);
  }

  /** One big step for the time the game was closed. */
  away(seconds: number): AwayReport {
    const { stock } = this.player;
    // What waits in a full furnace or mill is done too.
    const made = (good: MadeId) =>
      stock.everywhere(good) +
      this.works.list.reduce((sum, { work }) => sum + work.out.filter((o) => o === good).length, 0);
    const countBars = () => BAR_IDS.reduce((sum, bar) => sum + made(bar), 0);
    const barsBefore = countBars();
    const flourBefore = made('flour');
    const clothBefore = made('cloth');
    let trees = 0;
    this.works.pass(seconds, true);
    this.quickMoves.pass(seconds);
    for (const sapling of this.plants.saplings) {
      sapling.left -= seconds * this.repairs.growth;
      if (this.growUp(sapling)) trees += 1;
    }
    const crops = this.fields.pass(seconds, true);
    this.fillPots(seconds);
    const { busy, built } = this.crew.pass(seconds);
    const { made: animals, kept } = this.livestock.away(seconds, busy);
    const mine = this.mine.crew.length ? this.mine.pass(seconds, busy, true) : null;
    const back = this.helpers
      .filter((helper) => helper.pass(seconds))
      .map(({ id, haul }) => ({ id, goods: { ...haul } }));
    const flour = made('flour') - flourBefore;
    const cloth = made('cloth') - clothBefore;
    return {
      back,
      bars: countBars() - barsBefore,
      flour,
      cloth,
      trees,
      crops,
      built,
      animals,
      kept,
      mine,
    };
  }

  private fillPots(seconds: number): void {
    for (const { id, pot } of this.pieces.pots) {
      const { holds, every } = POTS[id as PotId];
      pot.left -= seconds;
      while (pot.left <= 0 && pot.n < holds) {
        pot.n += 1;
        pot.left += every;
        this.events.emit('changed', undefined);
      }
      // What is full waits for the player.
      if (pot.n >= holds) pot.left = every;
    }
  }
  /** What there is room for goes along, and the rest stays where it is. */
  private emptyPot(piece: Piece): void {
    const { pot } = piece;
    const id = piece.id as PotId;
    const { good, skill, xp } = POTS[id];
    let n = 0;
    while (pot?.n && this.player.stock.pick(good)) {
      pot.n -= 1;
      n += 1;
    }
    if (!n) return;
    this.events.emit('potEmptied', { at: piece, pot: id, n });
    this.events.emit('gained', { what: good, n });
    this.player.gain(skill, xp * n);
    if (good === 'syrup') this.player.reach('syrup', n);
  }

  /** Back from a dungeon, in front of its entrance. */
  comeHome(id: DungeonId): void {
    this.hero.stop();
    this.hero.place(doorstepOf(id), ENTRANCE.turn);
    this.dungeons.comeUp(id);
    this.takeTool(this.player.gear.sword > 1 ? 'sword' : 'axe');
    this.stopWork();
    this.still = -1;
    this.collector.look();
    this.updateOffer();
  }

  /** A quick move ends here. */
  arriveAt(spot: Vec2, look: Vec2): void {
    const { hero } = this;
    hero.stop();
    hero.place(spot);
    hero.look(look);
    hero.yaw = hero.heading;
    this.stopWork();
    this.target = null;
    this.still = -1;
    this.look();
    this.updateOffer();
  }

  // ---------- The Great Fires ----------

  /** The one of Homestead Isle. */
  get greatFire(): GreatFire {
    return this.greatFires.of('home');
  }
  /** The one closest to the hero. */
  get greatFireHere(): GreatFire {
    return this.greatFires.nearest(this.hero.position);
  }
  /** What burns already, and houses of the player on far islands, which their Great Fires wait for. */
  private countSettled(): void {
    const { quests } = this.player;
    // Homes from before there was more than one fire.
    const { lit, list } = this.greatFires;
    // A step counts a moment after the last blow, and the game may be closed in between.
    for (const { id, step } of list) {
      const deed = id === 'home' ? 'fire' : (`fire:${id}` as const);
      if (step > quests.times(deed)) this.player.reach(deed, step);
    }
    if (lit > quests.times('allfires')) this.player.reach('allfires', lit);
    for (const camp of this.camps.list) {
      const land = camp.open && landAt(camp);
      if (land && land !== 'home' && !quests.did(`settle:${land}`)) this.player.reach(`settle:${land}`);
    }
  }

  // ---------- The ground ----------

  private get controllable(): boolean {
    return this.playing && !this.isPlanning && !this.sheetOpen && !this.night.now;
  }
  /** The player builds something or changes a pen, and the hero waits. */
  get isPlanning(): boolean {
    return this.builder.active || this.pens.editing !== null;
  }

  /** Everything round that stands in the way. */
  private readonly obstacles = (p: Vec2, reach: number): Circle[] => [
    ...this.plants.near.around(p, reach),
    ...this.fixed.around(p, reach),
    ...this.built.around(p, reach),
  ];
  /** The ground as a helper sees it. It is a new object whenever something changed. */
  get ground(): Ground {
    return this.survey().ground;
  }
  /** The same for somebody who swims, and who is as wide as a deer. */
  get wilds(): Ground {
    const now = this.survey();
    const inside = (x: number, z: number) => inlandAt(x, z) > 2;
    return (now.wilds ??= new Ground(
      DEER_RADIUS,
      (p, reach) => this.obstacles(p, reach).filter((circle) => !WATER.has(circle)),
      now.walls,
      inside,
    ));
  }
  private survey(): GroundCache {
    const { plants, pieces } = this;
    const { moving } = this.builder;
    const key = `${plants.version},${pieces.version},${this.repairs.version},${this.dungeons.version},${this.strangers.version},${this.folk.version},${this.greatFires.version},${this.surprises.version},${this.village.version},${this.pens.version},${this.bones.version},${moving?.key ?? ''}`;
    if (this.groundCache?.key === key) return this.groundCache;
    const built = new Near<Circle>();
    for (const circle of this.dungeons.obstacles) built.add(circle);
    for (const id of LANDMARK_IDS)
      if (!this.repairs.stepOf(id)) for (const circle of clutterOf(id)) built.add(circle);
    for (const p of pieces.list)
      if (pieceInfo(p.id).kind === 'thing' && pieceRadius(p.id) && p !== moving)
        built.add({ x: p.x, z: p.z, r: pieceRadius(p.id), soft: true });
    for (const circle of this.strangers.obstacles) built.add(circle);
    for (const circle of this.folk.obstacles) built.add(circle);
    for (const fire of this.greatFires.list) for (const circle of fire.obstacles) built.add(circle);
    for (const circle of this.surprises.obstacles) built.add(circle);
    for (const circle of this.village.obstacles) built.add(circle);
    for (const circle of this.bones.obstacles) built.add(circle);
    this.built = built;
    const inside = (x: number, z: number) => settledInland(x, z) > 1.9;
    const walls = [...pieces.walls, ...this.pens.walls];
    this.groundCache = { key, walls, ground: new Ground(0.28, this.obstacles, walls, inside) };
    return this.groundCache;
  }
  /** Out of whatever stands in the way. */
  keepOut(p: Vec2, radius: number, byWalls = radius): void {
    pushOut(p, radius, this.obstacles(p, radius));
    blockWalls(p, byWalls, this.survey().walls);
  }
  /** The same for an animal that swims. */
  keepOutDry(p: Vec2, radius: number): void {
    pushOut(
      p,
      radius,
      this.obstacles(p, radius).filter((circle) => !WATER.has(circle)),
    );
  }
  /** Whether something round stands here, such as a tree or a rock. */
  isBlocked(at: Vec2, radius: number): boolean {
    return this.obstacles(at, radius).length > 0;
  }
  /** Whether something stands here that nobody can take away. */
  isFixedIn(at: Vec2, radius: number): boolean {
    return this.fixed.around(at, radius).length > 0 || this.plants.near.around(at, radius).length > 0;
  }
  /** Height of what the hero stands on. */
  floorAt(p: Vec2): number {
    return (this.dock.open ? dockHeight(p) : 0) || jettyHeight(p);
  }
  /** Whether two places are on the same land. */
  /** Everyone who lives on an island, besides the player. */
  people(land: LandId): MinerId[] {
    return [
      ...HELPER_IDS.filter((id) => this.helpers.some((h) => h.id === id && h.land === land)),
      ...this.folk.livingOn(land).map(({ id }) => id),
    ];
  }
  /** They go back to what they do by themselves. */
  relieve(id: MinerId): void {
    if (this.mine.has(id)) this.mine.send(id);
    this.livestock.keepers.free(id);
    this.events.emit('changed', undefined);
  }
  /** A helper who fetches something, or sleeps after that, and takes no other work. */
  isTaken(id: MinerId): boolean {
    return !!this.helpers.find((helper) => helper.id === id)?.isTaken;
  }
  /** The work that the player gave somebody, instead of what they do by themselves. */
  workOf(id: MinerId): 'mine' | 'animals' | null {
    if (this.mine.has(id)) return 'mine';
    return this.livestock.keepers.of(id).length ? 'animals' : null;
  }
  sameLand(a: Vec2, b: Vec2): boolean {
    return outerAt(a) === outerAt(b);
  }
  /** The nearest place where someone can stand. */
  freeSpot(near: Vec2): Vec2 {
    return this.ground.freeSpot(near, 4) ?? { x: CAMP.x + 1.5, z: CAMP.z + 1.5 };
  }

  // ---------- Walking and working ----------

  private walk(amount: number, dt: number): void {
    this.hero.heading = this.input.heading;
    this.advance(WALK_SPEED * (this.onPath ? PATH_SPEED : 1) * this.player.pace * amount * dt);
    if (this.hasWalked) return;
    this.hasWalked = true;
    this.events.emit('walked', undefined);
  }
  /** Whether the hero runs over floor that lies outdoors. */
  get onPath(): boolean {
    const { pieces, hero } = this;
    const { x, z } = hero.position;
    return !!pieces.at(snap('floor', x, z, 0).key) && !pieces.rooms.some((room) => inRoom(room, { x, z }));
  }
  /** Goes forward, or along the coast when the sea is in the way. */
  private advance(length: number): void {
    const { position, heading } = this.hero;
    for (const side of [0, 0.6, -0.6, 1.2, -1.2]) {
      const x = position.x + Math.sin(heading + side) * length * Math.cos(side);
      const z = position.z + Math.cos(heading + side) * length * Math.cos(side);
      if (inlandAt(x, z) < WALKABLE && !(this.dock.open && isOnDock({ x, z })) && !isOnJetty({ x, z }))
        continue;
      position.x = x;
      position.z = z;
      return;
    }
  }

  private stopWork(): void {
    this.fishing.stop();
    this.kitchen.stop();
    this.repairs.stop();
    for (const fire of this.greatFires.list) fire.stop();
    this.mine.stop();
    this.surprises.stop();
    this.elders.stop();
    this.bones.stop();
    this.knack.leave();
    this.fields.stop();
    this.herds.stop();
    this.livestock.stop();
    this.still = 0;
    this.menuShut = false;
    if (this.hero.busy) this.hero.stop();
    Object.assign(this.anchor, this.hero.position);
    this.unreachable.clear();
    this.asked = null;
    this.spared = null;
    this.stops += 1;
    this.walkingTo = 0;
    this.target = null;
    // Shows what the hero would work on if the thumb let go here.
    const waits = this.catching.busy || (this.autoWork && this.fields.hasWork);
    this.target = waits ? null : this.findTarget();
  }

  private work(dt: number): void {
    const { hero } = this;
    this.still += dt;
    if (this.target && !this.plants.has(this.target)) this.target = null;
    if (this.asked && !this.plants.has(this.asked)) this.asked = null;
    if (hero.busy || this.still < SETTLE || this.sheetOpen) return;
    this.spared = null;
    if (this.catching.busy || this.catching.isGoing) {
      this.target = null;
      return;
    }
    if (this.fishing.phase) {
      this.target = null;
      return;
    }
    if (this.livestock.work(dt)) {
      this.target = null;
      return;
    }
    if (!this.asked && !this.fields.asked && (this.isWaiting || this.dungeons.near)) {
      this.target = null;
      return;
    }
    if (!this.asked && this.fields.work(dt)) {
      this.target = null;
      return;
    }
    // Only where the hero just stopped: an animal that comes by later disturbs nobody.
    if (this.autoWork && !this.asked && this.still < SETTLE + 0.4 && this.livestock.start()) {
      this.target = null;
      return;
    }
    this.target = this.asked ?? this.findTarget();
    const quiet = this.autoWork && !this.asked && (!this.offer || this.offer.id === 'eat');
    const beyond = quiet && this.still > 0.7 ? this.beyondTools() : null;
    if (beyond && (!this.target || this.gap(beyond) < this.gap(this.target))) {
      this.target = null;
      this.explain(beyond);
      return;
    }
    const { target } = this;
    this.spared = target ? null : this.findTarget(true);
    if (this.spared) return this.refuse(goodsOf(this.spared));
    if (!target || (!this.autoWork && !this.asked)) return;
    if (this.gap(target) < WORK_DISTANCE + 0.12) {
      this.walkingTo = 0;
      this.strike(target);
      return;
    }
    // The hero walks the last bit alone.
    this.walkingTo += dt;
    if (this.walkingTo > 2.6) {
      this.unreachable.add(target);
      this.asked = null;
      this.walkingTo = 0;
      return;
    }
    this.approach(target, dt);
  }
  /** The hero walks somewhere by themselves. */
  approach(at: Vec2, dt: number): void {
    this.hero.look(at);
    this.advance(APPROACH_SPEED * dt);
    this.walking = 0.8;
  }

  /** Whether the button offers something that the hero stands still for. */
  get isWaiting(): boolean {
    return !!this.offer && WAITS_AT.includes(this.offer.id);
  }
  /** Distance from the hero to the edge of something. */
  private gap(plant: Plant): number {
    return distance(plant, this.hero.position) - plant.r;
  }
  private canWorkOn(plant: Plant, asked = plant === this.asked): plant is Target {
    return plant.type !== 'sapling' && this.masters(plant) && (!isOwn(plant) || asked);
  }
  /** Whether the player has the tool and the level for a tree or rock. */
  masters(plant: Target): boolean {
    const { gear } = this.player;
    const { tier, needs } = takes(plant);
    const hasTool = plant.type === 'tree' ? this.canFell && gear.axe >= tier : gear.pick >= tier;
    return hasTool && this.player.meets(needs);
  }
  /** With an axe, or with the first flint in the hand. */
  private get canFell(): boolean {
    return this.player.gear.axe > 0 || this.player.stock.count('flint') > 0;
  }
  /** Whether there is room for what comes out of it. */
  private hasRoomFor(plant: Target): boolean {
    return plant === this.asked || !this.player.stock.isFull(goodsOf(plant));
  }
  /**
   * The best tree or rock around the place where the thumb let go: near, and in the walking direction.
   * `full` looks for the ones that are left standing because their goods have no room.
   */
  private findTarget(full = false): Target | null {
    const { anchor, hero } = this;
    let best: Target | null = null;
    let lowest = Infinity;
    for (const plant of this.plants.near.around(anchor, REACH + 0.01)) {
      if (!this.canWorkOn(plant) || this.unreachable.has(plant)) continue;
      if (this.hasRoomFor(plant) === full) continue;
      const away = distance(plant, anchor);
      if (away - plant.r > REACH || HOME_RIVER.between(anchor, plant)) continue;
      const ahead = away ? Math.cos(headingTo(anchor, plant) - hero.heading) : 0;
      const score = plant === this.target ? -9 : this.gap(plant) - ahead * 1.6;
      if (score >= lowest) continue;
      lowest = score;
      best = plant;
    }
    return best;
  }
  /** Something close by that needs a tool the player does not have. */
  private beyondTools(): Target | null {
    for (const p of this.plants.near.around(this.hero.position, 1.4))
      if (p.type !== 'sapling' && !isOwn(p) && this.gap(p) < 1.4 && !this.canWorkOn(p)) return p;
    return null;
  }
  private explain(plant: Target): void {
    const { player } = this;
    const { tier, needs } = takes(plant);
    if (plant.type === 'tree' && !this.canFell) return this.hint('needs-axe');
    if (plant.type === 'rock' && !player.gear.pick) return this.hint('needs-pickaxe');
    // A better tool would not help yet.
    if (needs && !player.meets(needs)) return this.hint('needs-level', { needs, good: goodsOf(plant) });
    this.hint(plant.type === 'tree' ? 'needs-better-axe' : 'needs-better-pickaxe', { tier });
  }
  hint(id: HintId, about: Omit<GameEvents['hint'], 'id'> = {}): void {
    if (this.hinted.get(id) === this.stops) return;
    this.hinted.set(id, this.stops);
    this.events.emit('hint', { id, ...about });
  }

  private strike(target: Target): void {
    const { hero, player } = this;
    const isTree = target.type === 'tree';
    const tool = isTree ? 'axe' : 'pick';
    this.takeTool(tool);
    const bareFlint = isTree && !player.gear.axe;
    hero.look(target);
    const move = isTree ? 'chop' : 'mine';
    hero.perform(move, {
      speed: player.speed(isTree ? 'woodcutting' : 'mining') * SWING[move],
      onImpact: () => {
        if (this.plants.has(target))
          this.hit(target, bareFlint ? FLINT_POWER : TOOL_POWER[player.gear[tool]]);
      },
    });
  }
  private hit(target: Target, power: number): void {
    const { events } = this;
    target.hits -= power;
    if (target.type === 'rock') {
      if (target.hits > 0) return events.emit('rockHit', { rock: target });
      return this.breakLoads(target);
    }
    if (target.hits <= 0) return this.fell(target);
    events.emit('treeHit', { tree: target, away: this.awayFrom(target) });
    this.knack.treeHit(target, power);
  }
  /** The direction from the hero to something. */
  private awayFrom(target: Target): Vec2 {
    const angle = headingTo(this.hero.position, target);
    return { x: Math.sin(angle), z: Math.cos(angle) };
  }
  /** As many pieces come out of a rock, or what is left of it. */
  breakLoads(rock: Rock, most = 1): void {
    const { events, player, plants } = this;
    const at = rock.whole > 1 ? this.besideHole(rock) : rock;
    let n = 0;
    let gives = 0;
    let isEmpty = false;
    while (n < most && !isEmpty) {
      isEmpty = plants.mine(rock);
      gives += this.amountFrom(rock);
      n += 1;
    }
    events.emit(isEmpty ? 'rockBreaks' : 'loadBreaks', { rock, n });
    this.scatter(rock.kind, gives, at);
    for (let i = 0; i < n; i++) this.finds.loadBroke(rock, at);
    player.labour('mining', ROCKS[rock.kind].xp * n);
    player.reach('load', n);
    if (rock.kind !== 'ore') player.reach(rock.kind, n);
    // Who tapped a vein with a full backpack gets one load, and not all of it on the ground.
    if (rock === this.asked && player.stock.isFull(rock.kind)) this.asked = null;
    this.knack.loadBroke(rock);
  }
  /** The last blow. A clean one gives a log more. */
  fell(tree: Tree, clean = false): void {
    const { events, player, plants } = this;
    const away = this.awayFrom(tree);
    events.emit('treeHit', { tree, away });
    plants.remove(tree);
    events.emit('treeFalls', { tree, away, clean });
    this.knack.leave();
    this.timers.after(TREE_FALL_SECONDS, () => {
      events.emit('treeDown', { tree, away });
      const { gives, xp } = timberOf(tree.kind);
      this.scatter(gives, this.amountFrom(tree) + (clean ? KNACK.logs : 0), tree, away);
      player.labour('woodcutting', xp);
      player.reach('tree');
      if (gives !== 'wood') player.reach(gives);
      if (!player.gear.axe) this.makeAxe();
      this.fishing.turnUp(tree);
      this.finds.treeDown(tree, away);
      const lastOne = !plants.trees.some((t) => !t.outer) && !plants.saplings.length;
      const stranded = lastOne && !player.stock.seeds && !this.lying('seed');
      if (this.rng.chance(TREE.seedChance) || stranded) this.lay('seed', tree, 1);
    });
  }

  /** The edge of a deposit where the hero stands. What lies in the middle would hang over a hole. */
  private besideHole({ x, z, r }: Target): Vec2 {
    const angle = headingTo({ x, z }, this.hero.position);
    return { x: x + Math.sin(angle) * (r + 0.8), z: z + Math.cos(angle) * (r + 0.8) };
  }
  /** What comes out this time. Two and a half is two or three, as often. */
  private amountFrom(target: Target): number {
    const { player } = this;
    const isTree = target.type === 'tree';
    const n =
      yieldOf(target, isTree ? player.gear.axe : player.gear.pick) *
      player.yield(isTree ? 'woodcutting' : 'mining');
    return Math.floor(n + this.rng.next());
  }

  /** Takes the right tool in the hand for a repair. */
  holdFor(move: RepairMove): void {
    if (move === 'hammer') this.holding = 'hammer';
    else this.takeTool(move === 'mine' ? 'pick' : move === 'chop' ? 'axe' : null);
  }
  holdToStrike(): void {
    this.takeTool(this.player.gear.sword ? 'sword' : 'axe');
  }
  holdForField(chore: Chore): void {
    this.holding = chore === 'till' ? 'hoe' : chore === 'water' ? 'can' : null;
  }
  takeTool(tool: WareId | null): void {
    const { gear, stock } = this.player;
    if (tool === 'rod') {
      this.holding = 'rod';
      return;
    }
    this.holding = tool && gear[tool] ? tool : tool === 'axe' && stock.count('flint') ? 'flint' : null;
  }

  // ---------- Loose things ----------

  lying(what: LooseId): Loose | null {
    let best: Loose | null = null;
    for (const l of this.loose) {
      if (l.what !== what || l.taken !== null) continue;
      if (!best || distance(l, this.hero.position) < distance(best, this.hero.position)) best = l;
    }
    return best;
  }
  lay(what: LooseId, at: Vec2, up = 0, own = false): void {
    this.loose.push({
      what,
      x: at.x,
      z: at.z,
      y: up,
      fall: up ? this.rng.range(2, 4) : 0,
      turn: this.rng.range(0, Math.PI * 2),
      age: 0,
      own,
      refused: false,
      taken: null,
    });
  }
  /** Goods fall around a rock, or along a tree in the direction it fell. */
  scatter(what: GoodId, count: number, at: Vec2, away: Vec2 = { x: 0, z: 0 }): void {
    for (let i = 0; i < count; i++) {
      const along = 0.8 + i * 0.8;
      const wide = away.x || away.z ? 0.4 : 0.35 + count * 0.05;
      const spot = {
        x: at.x + away.x * along + this.rng.range(-wide, wide),
        z: at.z + away.z * along + this.rng.range(-wide, wide),
      };
      const dry = inlandAt(spot.x, spot.z) > 1.9 && HOME_RIVER.edge(spot.x, spot.z) > 0.2;
      this.lay(what, dry ? spot : at, 0.8, true);
    }
    this.clearOldest();
  }
  private clearOldest(): void {
    const { loose } = this;
    // Seeds have a limit of their own, and there is only one string.
    const isLeft = (l: Loose) => l.what !== 'seed' && l.what !== 'string' && l.taken === null;
    for (let extra = loose.filter(isLeft).length - MOST_LYING; extra > 0; extra--)
      loose.splice(loose.findIndex(isLeft), 1);
  }

  private stepLoose(dt: number): void {
    const { hero, loose } = this;
    const mayPick = this.playing && !this.isPlanning;
    for (let i = loose.length - 1; i >= 0; i--) {
      const l = loose[i]!;
      if (stepLoose(l, hero.position, dt)) {
        loose.splice(i, 1);
        this.events.emit('pickedUp', { what: l.what });
        if (l.what === 'string') return this.drops.layString();
        continue;
      }
      if (l.taken !== null || !mayPick || l.age < 0.55) continue;
      const small = l.what === 'flint';
      const reach = small ? PICKUP_SMALL : l.own && !this.walking ? PICKUP_OWN : PICKUP;
      if (distance(l, hero.position) > reach) {
        l.refused = false;
        continue;
      }
      if (this.take(l)) l.taken = 0;
      else if (small && !this.player.toolsToMake) loose.splice(i, 1);
    }
  }
  private take(loose: Loose): boolean {
    const { what } = loose;
    const { stock, toolsToMake } = this.player;
    if (what === 'seed') {
      stock.addSeed();
      this.player.reach('seed');
    } else if (what === 'flint' && stock.count(what) >= toolsToMake) return false;
    else if (!stock.pick(what)) {
      if (!loose.refused) this.refuse(what);
      loose.refused = true;
      return false;
    }
    this.events.emit('gained', { what, n: 1 });
    if (what === 'flint') this.player.reach('flint');
    if (what === 'string') this.player.reach('string');
    if (!this.holding) this.takeTool('axe');
    return true;
  }
  refuse(good: GoodId): void {
    if (this.time - this.refusedAt < 3.5) return;
    this.refusedAt = this.time;
    this.events.emit('refused', { good, packFull: this.player.stock.packFull });
  }

  /** Walking past the chest empties the backpack, and so does going on board. */
  private stow(dt: number): void {
    const { player, boat } = this;
    const { stock } = player;
    this.cooldown.stow -= dt;
    if (!this.playing || this.cooldown.stow > 0) return;
    const chest = boat.aboard ? null : this.pieces.nearest('chest', this.hero.position);
    if (boat.aboard ? boat.keepsPack : !chest || distance(chest, this.hero.position) >= 3) return;
    const good = boat.aboard ? stock.stowAboard() : stock.stow();
    if (!good) return;
    this.cooldown.stow = 0.06;
    if (chest) this.toss(good, chest, 0.7, 1.2);
    else this.toss(good, boat.astern, boat.info.deck + 0.6, 0.8);
    player.carried(good);
  }
  /** For the eye only: goods fly from the hero to a place. */
  toss(good: GoodId, to: Vec2, y: number, height: number, delay = 0, by: Vec2 = this.hero.position): void {
    this.events.emit('tossed', {
      good,
      from: { x: by.x, z: by.z, y: 1.4 },
      to: { x: to.x, y, z: to.z },
      height,
      delay,
    });
  }

  // ---------- The dock ----------

  /** It takes what it needs, a piece at a time. */
  private feedSites(dt: number): void {
    this.cooldown.feed -= dt;
    const { dock, player, hero } = this;
    if (!this.playing || !player.gear.axe || this.cooldown.feed > 0) return;
    if (!dock.open && player.quests.reached('dock') && distance(dock, hero.position) < 4) {
      if (!this.feed(dock, 'dockFed', 0.1)) return;
      dock.open = true;
      this.timers.after(0.9, () => {
        this.events.emit('dockBuilt', undefined);
        player.gain('building', XP.dock);
        player.reach('dock');
      });
    }
  }
  /** One piece flies from the hero to a site. Returns whether it was the last. */
  private feed(site: Site, event: 'dockFed', every: number): boolean {
    if (!this.give(site.left, site, 1.2)) return false;
    this.cooldown.feed = every;
    const part = delivered(site);
    this.timers.after(0.32, () => this.events.emit(event, { delivered: part }));
    return part >= 1;
  }
  /** One piece of what is needed flies from the hero to a place. Returns what it was. */
  give(left: Goods, at: Vec2, y: number): GoodId | null {
    const { stock } = this.player;
    const next = entries(left).find(([good, n]) => n > 0 && stock.count(good) > 0);
    if (!next) return null;
    const [good, n] = next;
    left[good] = n - 1;
    stock.use(good);
    this.toss(good, at, y, 1.8);
    return good;
  }
  /** Something that happens a moment later. */
  after(seconds: number, run: () => void): void {
    this.timers.after(seconds, run);
  }

  // ---------- The sea ----------

  /** The next boat, on the dock. */
  buildBoat(): boolean {
    const { player, hero, events, boat, dock } = this;
    const { next: id } = boat;
    if (!id || !dock.open || !isOnDock(hero.position) || !player.stock.pay(boatInfo(id).cost)) return false;
    boat.build(id);
    hero.look(boat.body.position);
    hero.perform('cheer', { speed: 1.2 });
    this.still = -1;
    events.emit('boatBuilt', { boat: id });
    player.gain('building', XP.dock / 2);
    if (id !== 'raft') player.reach(id);
    return true;
  }
  /** The first step on land across the water. */
  reachOuter(id: OuterId): void {
    const { outer } = this.plants;
    const isNew = !outer[id].known;
    outer[id].known = true;
    this.events.emit('outerReached', { id, isNew });
    const known = (ids: readonly OuterId[]) => ids.filter((i) => outer[i].known).length;
    if (isIslet(id)) this.player.reach('islet', known(ISLET_IDS));
    else this.player.reach('isle', known(ISLE_IDS));
  }
  /** In some nights a star falls into a crater with room, once the player can break one. */
  starFalls(): boolean {
    const { plants, player, rng } = this;
    if (!player.quests.did('star')) return false;
    const open = plants.starsToFall.filter((at) => !this.isBuiltOver(at));
    if (!open.length) return false;
    plants.starFell(rng.pick(open));
    return true;
  }
  private readonly isBuiltOver = (at: Vec2, r = 1): boolean =>
    this.pieces.list.some((piece) => distance(piece, at) < r + 1.4) || this.isInPen(at, r);
  /** Whether animals live so close by. */
  private isInPen({ x, z }: Vec2, r: number): boolean {
    const reach = CELL / 2 + r;
    return this.pieces.barns.some(({ barn }) =>
      barn.pen?.squares.some(([a, b]) => Math.abs(a - x) < reach && Math.abs(b - z) < reach),
    );
  }
  private readonly isCovered = (plant: Plant): boolean =>
    this.isInPen(plant, plant.r) ||
    this.pieces.list.some(({ id, x, z }) => {
      const { kind } = pieceInfo(id);
      return kind !== 'hung' && isInWay(plant, kind, { x, z });
    });
  /** While the player sleeps, veins get a little back. */
  restoreVeins(): void {
    this.plants.restoreVeins(this.isCovered, this.greatFires.refills);
  }
  /** In the night the tide brings new rocks to islets without any. */
  highTide(): IsletId[] {
    const here = isletAt(this.hero.position);
    return ISLET_IDS.filter((id) => id !== here && this.plants.renewIslet(id));
  }

  // ---------- Building ----------

  openBuilder(): void {
    if (this.catching.busy) return;
    this.rest();
    this.builder.open(this.guide.wantedPiece());
  }
  /** The hero stands still while the player plans something. */
  rest(): void {
    this.hero.stop();
    this.input.amount = 0;
    this.target = null;
  }
  /** The hero stops, and waits for so many seconds before they work again. */
  restFor(seconds: number): void {
    this.stopWork();
    this.still = -seconds;
  }
  /** The hero waits a moment, so that closing the menu does not start a chop. */
  builderClosed(): void {
    this.still = -0.4;
  }

  /** The room that the hero is in. */
  get room(): Room | null {
    return this.pieces.rooms.find((room) => inRoom(room, this.hero.position)) ?? null;
  }
  /** What a piece still waits for, or an empty string. */
  lockOn(id: PieceId): string {
    if (id === 'furnace' && this.works.lock) return this.works.lock;
    const { needs, plan, caught, giftOf, fourFires, fromBones, masterOf, fromBook } = pieceInfo(id);
    const { book, mastery } = this.player;
    if (caught && !this.player.fish[caught]) return `Catch ${fishInfo(caught).name} first`;
    if (id === 'field' && !this.player.gear.hoe) return 'Forge a hoe at the anvil first';
    if (plan && !this.surprises.hasPlan(id)) return `${TRADER.name} the trader has the plan for this`;
    if (giftOf && (this.folk.neighbor(giftOf)?.hearts ?? 0) < FAVORS.gift)
      return `${folkInfo(giftOf).name} shows you at ${FAVORS.gift} hearts`;
    if (fourFires && !this.greatFires.allLit) return 'Light all four Great Fires first';
    if (fromBones && !this.bones.isWhole) return 'Put the whole mammoth together first';
    if (masterOf && !mastery.isMaster(masterOf)) return `Master ${SKILLS[masterOf].name.toLowerCase()} first`;
    if (fromBook === 'page' && !book.fullPages.length) return 'Fill a page of your book first';
    if (fromBook === 'quarter' && !book.stage) return 'Fill a quarter of your book first';
    if (!needs || this.player.meets(needs)) return '';
    return `Opens at ${SKILLS[needs.skill].name.toLowerCase()} level ${needs.level}`;
  }
  /** What the build menu says about a piece. Another furnace has a name and a price of its own. */
  saleOf(id: PieceId): { name: string; cost: Goods; note: string } {
    return id === 'furnace' && this.works.isNextSecond ? SECOND_FURNACE : pieceInfo(id);
  }
  /** The wall, doorway or floor that a piece would take the place of. */
  replaces(id: PieceId, at: Spot): Piece | null {
    const old = this.pieces.at(at.key);
    return old && restyles(id, old.id) ? old : null;
  }
  /** Why a piece cannot be built somewhere, or an empty string. */
  problemWith(id: PieceId, at: Spot, moving: Piece | null = null): string {
    if (!moving && this.replaces(id, at)) return '';
    if (isletAt(at)) return 'The tide washes over islets. Build on larger land';
    if (this.village.covers(at)) return `This land belongs to ${VILLAGE.name}`;
    if (pieceInfo(id).kind === 'plan') return this.plan.problemWith(at);
    if (pieceInfo(id).kind === 'hung') return this.problemOnWall(id, at, moving);
    if (pieceInfo(id).outdoors && this.pieces.rooms.some((room) => inRoom(room, at)))
      return 'Not under a roof';
    if (id === 'field' && !moving && this.fields.beds.length >= this.fields.mostBeds)
      return `${this.fields.mostBeds} patches is your limit. Farming opens more`;
    if (id === 'armorstand' && !moving && !this.builder.suit)
      return 'It takes a whole suit in your gear chest';
    if (id === 'greatchest' && !moving && this.player.stock.great) return 'You have one already';
    if (id === 'greatfurnace' && !moving && this.works.isNextSecond) return 'Place it over your old furnace';
    return (
      this.camps.problemWith(id, at, moving) ||
      this.plan.keepsFree(id, at) ||
      this.problemOnSite(id, at, moving)
    );
  }
  /** Why a trophy cannot hang somewhere, or an empty string. */
  private problemOnWall(id: PieceId, at: Spot, moving: Piece | null): string {
    const { pieces } = this;
    const wall = pieces.at(`e${at.key.slice(1)}`);
    if (!wall || roleOf(wall.id) !== 'wall') return 'Hang it on a wall';
    if (!this.camps.allows(id, at) && !moving) return this.camps.problemWith(id, at, moving);
    const there = pieces.at(at.key);
    if (there && there !== moving) return 'Something hangs here already';
    if (!moving && pieces.has(id)) return 'It hangs on another wall already';
    const { wonFrom } = pieceInfo(id);
    return wonFrom && !this.player.hunts.rankOf(wonFrom) ? 'Beat this captain first' : '';
  }
  /** Why there is no room for a piece, or an empty string. */
  problemOnSite(id: PieceId, at: Spot, moving: Piece | null = null): string {
    const isNew = moving?.key !== at.key;
    const problem =
      (isNew && this.dungeons.covers(at) ? 'Something rattles below this ground' : '') ||
      this.problemOnGround(id, at, moving) ||
      this.pens.problemWith({ ...at, id }, moving);
    if (problem || !this.pieces.rooms.length) return problem;
    const others = this.pieces.list.filter((p) => p !== moving);
    return spoilsHouse({ ...at, id }, others, this.pieces.rooms);
  }
  /** The same without the rules for houses, which say where something new may come and not what has to go. */
  problemOnGround(id: PieceId, at: Spot, moving: Piece | null = null): string {
    const { kind } = pieceInfo(id);
    if (this.village.covers(at)) return `This land belongs to ${VILLAGE.name}`;
    if (settledInland(at.x, at.z) < BUILDABLE) return 'Too close to the sea';
    if (id === 'fishpot') {
      const water = Math.min(settledInland(at.x, at.z), HOME_RIVER.edge(at.x, at.z));
      if (water > FISH_POT.fromWater) return 'Place it closer to the water';
    }
    if (this.wet(kind, at)) return 'Too close to the river';
    const same = this.pieces.at(at.key);
    if (same && same !== moving) return 'Already built here';
    if (kind === 'seed') {
      const crowded = this.pieces.list.some(
        (p) => distance(p, at) < (pieceInfo(p.id).kind === 'edge' ? 0.8 : 1.3),
      );
      if (crowded) return 'Too close to a building';
    }
    // What the player built there before anyone came may stay.
    if (moving?.key !== at.key && (this.strangers.isCamp(at) || this.folk.isCamp(at)))
      return 'Someone camps here';
    const burning = this.greatFires.nearest(at);
    if (burning.covers(at)) return `Keep room around ${burning.info.name.replace('The', 'the')}`;
    if (this.elders.covers(at)) return 'The roots of an old tree need this ground';
    if (this.bones.covers(at)) return 'Old bones lie here';
    const size = sizeOf(kind);
    const plant = this.plants.near.around(at, 3).find((p) => isInWay(p, kind, at));
    if (plant?.type === 'rock') return 'Mine this rock first';
    if (plant?.type === 'sapling') return 'A tree is growing here';
    if (plant) return kind === 'seed' ? 'Too close to a tree' : 'Fell this tree first';
    if (distance(DOCK, at) < 3 + size) return 'Too close to the dock';
    const { at: buried } = this.surprises.treasure;
    if (buried && distance(buried, at) < 1 + size) return 'Something is buried here';
    if (CAMP_OBSTACLES.some((o) => distance(o, at) < o.r + size - 0.15)) return 'Too close to the campfire';
    const fixed = this.fixed.around(at, size - 0.1);
    if (fixed.some((o) => FIRES.some((f) => f.x === o.x && f.z === o.z))) return 'Too close to the campfire';
    return fixed.some((o) => !HOME_RIVER.deep.includes(o)) ? 'No room here' : '';
  }

  /** Whether any part of a piece would hang over the water. */
  private wet(kind: PieceKind, at: Spot): boolean {
    if (kind === 'seed') return HOME_RIVER.edge(at.x, at.z) < 0.6;
    if (kind !== 'edge') return HOME_RIVER.edge(at.x, at.z) < 1.25;
    const [dx, dz] = at.turn % 2 ? [0, CELL / 2] : [CELL / 2, 0];
    return [-1, 0, 1].some((k) => HOME_RIVER.edge(at.x + dx * k, at.z + dz * k) < 0.35);
  }

  build(id: PieceId, at: Spot): boolean {
    const { player, events } = this;
    const { stock } = player;
    if (this.lockOn(id) || this.problemWith(id, at)) return false;
    const { kind, grows, cost } = pieceInfo(id);
    if (kind === 'seed') {
      if (!stock.seeds || !stock.pay(cost)) return false;
      stock.useSeed();
      this.plants.plant(at, this.rng, grows);
      events.emit('seedPlanted', { at });
      player.gain('woodcutting', XP.plant);
      player.reach('plant');
      return true;
    }
    if (!stock.pay(this.saleOf(id).cost)) return false;
    const old = this.replaces(id, at);
    if (old) return this.restyle(old, id);
    const piece: Piece = { id, key: at.key, x: at.x, z: at.z, turn: at.turn };
    if (worksAs(id, 'furnace')) piece.furnace = newQueue();
    if (piece.furnace && id === 'greatfurnace') makeTwin(piece.furnace);
    if (id === 'loom') piece.loom = newQueue();
    if (id === 'field') piece.soil = newSoil();
    if (isPot(id)) piece.pot = { n: 0, left: POTS[id].every };
    if (id === 'armorstand')
      piece.suit = (this.builder.suit && player.items.takeSuit(this.builder.suit)) ?? [];
    const camp = this.camps.at(at);
    // The first bed at a campfire is always the player's.
    if (id === 'bed' && !camp?.bed) piece.owner = PLAYER;
    this.livestock.moveIn(piece);
    const closed = this.pieces.add(piece);
    if (isBarn(piece)) this.pens.layOut(piece);
    this.checkChest();
    if (piece.furnace) this.works.furnaceBuilt();
    events.emit('built', { piece });
    const { wonFrom, caught } = pieceInfo(id);
    if (wonFrom) player.reach('hang');
    else if (!caught) player.gain('building', XP.build);
    if (RARE_PIECES.includes(id)) player.reach('rare');
    if (id === 'field') player.reach('field');
    if (piece.suit) player.reach('stand');
    if (worksAs(id, 'chest')) player.reach('chest');
    this.roomsClosed(closed);
    return true;
  }
  /** A clockwork chest makes room for more of everything, wherever it stands. */
  private checkChest(): void {
    const { stock } = this.player;
    const chests = this.pieces.list.filter((p) => worksAs(p.id, 'chest'));
    stock.great = chests.some((p) => p.id === 'greatchest');
    const lands = new Set(chests.map((p) => landAt(p)));
    for (const id of ISLE_IDS) stock.setChest(id, lands.has(id));
    if (lands.has('home')) stock.setChest('home', true);
  }
  /** Until every island had chests of its own, someone could live on a far island alone. Their goods are there. */
  private moveStorage(): void {
    const { stock } = this.player;
    const isle = ISLE_IDS.find((id) => stock.hasChestOn(id));
    const atHome = this.pieces.list.some((p) => worksAs(p.id, 'chest') && landAt(p) === 'home');
    if (!isle || atHome || !stock.hasChestOn('home')) return;
    for (const [good, n] of entries(stock.chest)) {
      const there = stock.chestOf(isle);
      there[good] = (there[good] ?? 0) + n;
      delete stock.chest[good];
    }
    stock.setChest('home', false);
  }
  /** Another style for a part of a house, or something better for an older piece. What it was made of comes back, and what has no room lies beside it. */
  private restyle(piece: Piece, id: PieceId): true {
    const { player, events } = this;
    for (const [good, n] of entries(pieceInfo(piece.id).cost))
      for (let i = 0; i < n; i++) if (!player.stock.receive(good)) this.lay(good, piece, 0.8);
    this.pieces.restyle(piece, id);
    this.checkChest();
    if (piece.furnace) makeTwin(piece.furnace);
    events.emit('built', { piece });
    player.gain('building', XP.build);
    player.reach(roleOf(id) ? 'restyle' : 'rare');
    this.roomsClosed([]);
    return true;
  }
  /** Takes a part along on the next trip, or leaves it at home. */
  pack(part: PartId): void {
    this.player.hunts.pack(part, this.player.stock);
    this.player.stock.onChange();
  }
  movePiece(piece: Piece, to: Spot): void {
    const from = this.pieces.hungOn(piece);
    const before = { x: piece.x, z: piece.z };
    const closed = this.pieces.move(piece, to);
    if (isBarn(piece)) this.pens.follow(piece, before);
    if (from) this.takeDown(from);
    this.events.emit('pieceMoved', { piece });
    this.roomsClosed(closed);
  }
  /** Takes something apart and gives back what it cost. Returns why not, or an empty string. */
  takePiece(piece: Piece): string {
    const { stock } = this.player;
    const { cost } = pieceInfo(piece.id);
    if (worksAs(piece.id, 'chest')) {
      const land = landAt(piece);
      const last = !this.pieces.list.some((p) => p !== piece && worksAs(p.id, 'chest') && landAt(p) === land);
      if (last && land === 'home') return 'Your storage has to stay somewhere';
      if (last && land && total(stock.chestOf(land))) return 'Bring what is in it on board first';
    }
    if (piece.id === 'campfire' && this.camps.isUsed(piece)) return 'Things were built around this fire';
    if (piece.furnace?.queue.length || piece.furnace?.out.length) return 'The furnace is still working';
    if (piece.loom?.queue.length || piece.loom?.out.length) return 'The loom is still working';
    if (piece.soil?.crop && piece.soil.left <= 0) return 'Harvest it first';
    if (piece.id === 'gearchest') {
      const { list } = this.pieces;
      const last = !list.some((p) => p !== piece && p.id === 'gearchest');
      if (last && this.player.items.chest.length) return 'Your gear has to stay somewhere';
      if (last && list.some((p) => p.suit)) return 'The suits on your stands belong in it';
    }
    if (piece.pot?.n) return POTS[piece.id as PotId].full;
    if (piece.barn?.animals.length) return 'Animals live here';
    const tooMuch = stock.tooMuch(cost);
    if (tooMuch) return `No room for the ${GOODS[tooMuch].name.toLowerCase()}`;
    const hung = roleOf(piece.id) && this.pieces.hungOn(piece);
    this.pieces.remove(piece);
    if (piece.suit) this.player.items.returnSuit(piece.suit);
    if (hung) this.takeDown(hung);
    if (piece.id === 'bed') this.shareBeds();
    this.checkChest();
    this.feelComfort();
    stock.refund(cost);
    this.events.emit('pieceTaken', { piece });
    return '';
  }
  /** The wall behind a trophy is gone. It waits in the build menu to be hung again. */
  private takeDown(trophy: Piece): void {
    this.pieces.remove(trophy);
    this.events.emit('trophyFell', { piece: trophy });
  }
  private roomsClosed(rooms: readonly Room[]): void {
    for (const room of rooms) {
      this.timers.after(0.7, () => {
        const state = stateOf(room, this.pieces.list);
        this.events.emit('roomClosed', { room, state });
        this.player.gain('building', XP.room);
        if (state !== 'small') this.player.reach('room');
      });
    }
    this.timers.after(rooms.length ? 0.7 : 0, () => this.moveIn());
  }

  // ---------- Helpers ----------

  /** Whether the player has a bed in a house. */
  get isHoused(): boolean {
    return this.pieces.homes.some((bed) => bed.owner === PLAYER);
  }
  /** The player's bed that is closest to the hero. There can be one at every campfire. */
  get ownBed(): Piece | null {
    const { position } = this.hero;
    return this.pieces.ownBeds.reduce<Piece | null>(
      (best, bed) => (best && distance(best, position) <= distance(bed, position) ? best : bed),
      null,
    );
  }
  private countOpenCamps(): number {
    return this.camps.list.filter((camp) => camp.open).length;
  }
  /** The first bed at every campfire is the player's. A helper keeps the bed that they moved in with. */
  private shareBeds(): void {
    const { pieces, helpers } = this;
    const isFree = (p: Piece) => p.id === 'bed' && p.owner === undefined;
    let shared = false;
    const own = (bed: Piece | undefined) => {
      if (!bed) return;
      bed.owner = PLAYER;
      shared = true;
    };
    for (const camp of this.camps.list) if (!camp.bed) own(camp.items.find(isFree));
    if (!pieces.ownBeds.length) own(pieces.list.find(isFree));
    if (shared) pieces.bedsShared();
    for (const helper of helpers) {
      if (pieces.bedOf(helper.owner)) continue;
      const free = pieces.homes.find((bed) => bed.owner === undefined);
      if (free) free.owner = helper.owner;
    }
  }
  /** A house with a bed that belongs to nobody. */
  get vacantHome(): Piece | undefined {
    return this.pieces.homes.find((bed) => bed.owner === undefined);
  }
  /** Something was built or promised: the player or a helper may have a house now. */
  moveIn(): void {
    this.shareBeds();
    const { isHoused, helpers, events, player, strangers } = this;
    if (isHoused && !this.housed) {
      if (!player.energy.slows) player.energy.firstBed();
      player.reach('bed');
      events.emit('playerMovedIn', undefined);
    }
    const open = this.countOpenCamps();
    if (this.housed && open > this.openCamps) events.emit('campOpened', undefined);
    this.openCamps = open;
    this.housed = isHoused;
    this.countSettled();
    this.feelComfort();
    // Neighbours want their own kind of house, and helpers are happy with any.
    this.folk.moveIn();
    for (const stranger of strangers.promised) {
      const bed = this.vacantHome;
      if (!bed) break;
      const { position } = stranger.body;
      const isHere = distance(position, this.hero.position) < SEES_LEAVE;
      strangers.leave(stranger);
      const helper = new Helper(this, newHelper(stranger.id));
      bed.owner = helper.owner;
      // Whoever talks to the player walks home from their camp. The others are there when the house is.
      helper.body.place(isHere ? position : this.freeSpot(bed));
      helper.greet(this.hero.position);
      helpers.push(helper);
      player.reach('helper', helpers.length);
      this.timers.after(0.5, () => events.emit('helperMovedIn', { helper }));
    }
  }
  /** Furniture came or went. */
  private feelComfort(): void {
    const { player, night, events } = this;
    const change = night.noteComfort();
    if (!change) return;
    if (change.up) player.energy.stretch(night.fullDay);
    player.reach('furnish', change.comfort);
    events.emit('comfortChanged', change);
  }
  /** Who stands beside the hero and has something to ask or to give. */
  get helperNear(): Helper | null {
    const { position } = this.hero;
    return (
      this.helpers.find(
        (helper) =>
          (helper.isFree ? helper.choices.length > 0 : helper.haul) &&
          !helper.asleep &&
          !helper.body.hidden &&
          distance(helper.body.position, position) < HELPER.asks,
      ) ?? null
    );
  }
  /** Whether a piece has a menu or a button when the hero stands at it. */
  hasOffer({ id }: Piece): boolean {
    return (STATIONS_HERE as readonly PieceId[]).includes(id) || id === 'bed' || id === 'campfire';
  }

  private growUp(sapling: Sapling): boolean {
    if (sapling.left > 0) return false;
    const tree = this.plants.grownUp(sapling);
    this.events.emit('treeGrown', { tree, from: sapling.size * 0.76 });
    return true;
  }

  // ---------- The action button and menus ----------

  /** The small menu that is open. */
  get menu(): QuickMenu | null {
    return this.offer?.menu ?? null;
  }
  /** The dishes are open while the hero walks or works, so the day goes on. */
  private get isBusyEating(): boolean {
    return this.menu?.id === 'dishes' && (this.input.amount > 0 || this.hero.busy);
  }
  /** Puts it away until the hero has left. Returns false when none is open. */
  closeMenu(): boolean {
    const { menu } = this;
    if (!menu) return false;
    if (menu.id === 'dishes') {
      this.kitchen.choose(false);
      this.updateOffer();
      return true;
    }
    this.menuShut = true;
    this.putAway.push({ menu, at: { ...(menu.at ?? menu.piece ?? this.hero.position) } });
    this.updateOffer();
    return true;
  }
  /** Opens the menu that was put away here. */
  reopenMenu(): void {
    const { shutMenu } = this;
    if (!shutMenu) return;
    this.putAway = this.putAway.filter(({ menu }) => !sameMenu(menu, shutMenu));
    this.menuShut = false;
    this.still = Math.max(this.still, MENU_AFTER);
    this.updateOffer();
  }
  private isPutAway(menu: QuickMenu): boolean {
    return this.putAway.some((away) => sameMenu(away.menu, menu));
  }
  /** Whether the hero stands where this menu opens. */
  private isAtMenu({ id, piece, at, cow, helper }: PlaceMenu): boolean {
    if (cow) return this.herds.near === cow;
    if (helper) return this.helperNear === helper;
    if (id === 'field') return this.fields.near !== null;
    if (id === 'mill') return this.repairs.isBeside('mill');
    if (at) return this.hearths.near !== null && samePlace(this.hearths.near, at);
    return !!piece && this.pieces.list.includes(piece) && distance(piece, this.hero.position) < STATION_REACH;
  }
  private forgetPutAway(): void {
    if (!this.putAway.length) return;
    this.putAway = this.putAway.filter(({ menu, at }) => {
      if (menu.id === 'field') return !this.fields.isLeft;
      return this.isAtMenu(menu) || distance(at, this.hero.position) < LEAVES;
    });
    if (!this.putAway.length) this.menuShut = false;
  }
  /** What the hero stands at, when nothing to sleep or to cook at is closer. */
  private get stationFirst(): Piece | null {
    if (this.fields.asked) return null;
    const { night, kitchen, fishing, hero, ownBed } = this;
    if (kitchen.cooking || fishing.phase || this.asked) return null;
    const near = (p: Vec2) => distance(p, hero.position);
    const [first] = this.placesHere;
    if (!first || 'type' in first) return null;
    if (night.atBed && ownBed && near(ownBed) < near(first)) return null;
    return kitchen.atFire && near(kitchen.fire) < near(first) ? null : first;
  }
  /** Stations and planted trees within reach, the closest first. */
  private get placesHere(): (Piece | Plant)[] {
    const near = (p: Vec2) => distance(p, this.hero.position);
    const places: (Piece | Plant)[] = STATIONS_HERE.map((id) =>
      this.pieces.nearest(id, this.hero.position),
    ).filter((p): p is Piece => p !== null && near(p) < STATION_REACH);
    const own = this.plants.near.around(this.hero.position, 2.4).find((p) => isOwn(p) && near(p) < 2.4);
    if (own) places.push(own);
    return places.sort((a, b) => near(a) - near(b));
  }

  /** Runs what the action button offers. */
  accept(offer = this.offer): void {
    if (offer?.ready) offer.run();
    this.updateOffer();
  }
  /** Whether the hero is where they can see to the boat: on board, beside it, or on the dock. */
  get atBoat(): boolean {
    const { boat, dock, hero } = this;
    return boat.aboard || boat.inReach || (dock.open && isOnDock(hero.position));
  }
  get onDock(): boolean {
    return this.dock.open && !this.boat.aboard && isOnDock(this.hero.position);
  }
  private updateOffer(): void {
    const { offer, beside, shutMenu } = this;
    this.forgetPutAway();
    this.offer = this.findOffer(true);
    this.beside = this.menu && this.findBeside(this.menu);
    this.shutMenu =
      (this.controllable && !this.menu && this.putAway.findLast(({ menu }) => this.isAtMenu(menu))?.menu) ||
      null;
    const same = sameOffer(offer, this.offer) && sameOffer(beside, this.beside) && shutMenu === this.shutMenu;
    if (!same) this.events.emit('changed', undefined);
  }
  private findBeside(menu: QuickMenu): Offer | null {
    const offer = this.findOffer(false);
    if (!offer?.ready || offer.fishes) return null;
    // Eating is in the backpack as well, and would show at every chest. A quest that asks for it needs the button.
    if (offer.id === 'eat' && (menu.id === 'dishes' || !this.kitchen.wanted)) return null;
    return (menu.id === 'field' || menu.id === 'dishes') && BETWEEN_STROKES.includes(offer.id) ? null : offer;
  }
  /** Without `menus` it is what the button does when no menu is open. */
  private findOffer(menus: boolean): Offer | null {
    const { player, hero } = this;
    const { stock, gear } = player;
    if (!this.controllable || this.boat.hopping || this.stalk.active) return null;
    if (this.smithy.hot) return this.smithy.offer;
    if (menus && this.kitchen.isChoosing)
      return { id: 'menu', label: 'Eat', ready: true, menu: { id: 'dishes' }, run: () => undefined };
    if (this.boat.aboard) return this.fishing.offer ?? this.boat.offer ?? this.offerMeal();
    const { catching } = this;
    if (catching.offer || catching.busy || catching.isGoing) return catching.offer;
    if (gear.axe && !gear.pick && stock.has(FLINT_PICK_COST)) {
      const run = () => this.makePickaxe();
      return { id: 'make', label: 'Make a pickaxe', cost: FLINT_PICK_COST, ready: true, run };
    }
    const way = this.dungeons.offer;
    if (way) return way;
    const { fields } = this;
    const stands = !this.asked && this.still >= MENU_AFTER;
    const opens = menus && stands && !this.menuShut;
    if (stands && fields.under) {
      const offer = this.offerField(opens);
      if (offer) return offer;
    }
    const { herds } = this;
    if (herds.busy || this.livestock.busy) return null;
    if (opens && herds.near && !this.asked) {
      const menu: PlaceMenu = { id: 'cow', cow: herds.near };
      if (!this.isPutAway(menu)) return { id: 'menu', label: 'Cow', ready: true, menu, run: () => undefined };
    }
    const station = this.stationFirst;
    const helper = opens && !this.night.atBed && this.helperNear;
    // Nobody who comes by takes the place of a menu that is open.
    if (helper && (!station || (this.menu?.piece !== station && isCloser(hero, helper.body, station)))) {
      const menu: PlaceMenu = { id: 'helper', helper };
      if (!this.isPutAway(menu))
        return { id: 'menu', label: helper.name, ready: true, menu, run: () => undefined };
    }
    if (station) {
      const offer = this.offerAtPiece(station, opens);
      const comes = menus && !this.menuShut && !this.putAway.some(({ menu }) => menu.piece === station);
      if (offer || comes) return offer;
    }
    if (this.night.canSleep)
      return { id: 'sleep', label: 'Sleep', ready: true, run: () => this.night.sleep() };
    if (this.night.atBed)
      return { id: 'sleep', label: 'Light your fire first', ready: false, run: () => undefined };
    const { hearths } = this;
    if (hearths.near && !hearths.isLit(hearths.near)) {
      const cost = FIRE.light;
      const ready = stock.has(cost) && !hero.busy;
      return { id: 'light', label: 'Light the fire', cost, ready, run: () => hearths.light() };
    }
    const stranger = this.strangers.near;
    if (stranger) {
      const label = stranger.promised ? `Talk to ${stranger.name}` : 'Say hello';
      return { id: 'talk', label, ready: true, run: () => this.strangers.talk(stranger) };
    }
    const camper = this.folk.nearCamper;
    if (camper) {
      const label = camper.promised ? `Talk to ${camper.name}` : 'Say hello';
      return { id: 'talk', label, ready: true, run: () => this.folk.talk(camper.id) };
    }
    const surprise = this.surprises.offer;
    if (surprise) return surprise;
    const { fishing, kitchen } = this;
    if (fishing.phase) return fishing.offer;
    const { boat, dock } = this;
    if (boat.inReach) {
      const work = this.offerBoatWork();
      if (work) return work;
      const label = `Board the ${boat.info.name.toLowerCase()}`;
      return { id: 'board', label, ready: true, run: () => boat.board() };
    }
    if (dock.open && isOnDock(hero.position)) {
      const offer = this.offerBoat();
      if (offer) return offer;
      if (player.rod && atDockEnd(hero.position)) return fishing.seaOffer;
    }
    if (kitchen.cooking) return null;
    const cast = fishing.riverOffer;
    if (cast) return cast;
    const rod = this.offerRod();
    if (rod?.ready) return rod;
    const mill = opens && this.works.millOffer;
    if (mill && !this.isPutAway(mill.menu!)) return mill;
    const repair = this.repairs.offer ?? this.greatFireHere.offer ?? this.mine.offer;
    if (repair) return repair;
    const old = this.elders.offer ?? this.bones.offer ?? this.powder.offer;
    if (old) return old;
    const greatFire = this.greatFireHere;
    if (greatFire.hasBoard && distance(greatFire.board, hero.position) < BOARD_REACH) {
      const run = () => this.events.emit('boardOpened', undefined);
      return { id: 'requests', label: 'Read the board', ready: true, run };
    }
    if (kitchen.wanted && !hero.busy && !this.spared) return this.offerMeal();
    const fire = opens && this.offerFireMenu();
    if (fire) return fire;
    if (kitchen.atFire && kitchen.hasFood) {
      const label = this.night.canRest ? 'Cook or rest' : 'Cook';
      return { id: 'cook', label, ready: true, run: () => this.events.emit('kitchenOpened', undefined) };
    }
    if (this.night.canRest)
      return {
        id: 'rest',
        label: `Short rest (${player.energy.restsLeft} left)`,
        ready: true,
        run: () => this.night.restByFire(),
      };
    for (const place of this.placesHere) {
      const offer = 'type' in place ? this.offerAtPlant(place) : this.offerAtPiece(place, opens);
      if (offer) return offer;
    }
    if (stands) {
      const offer = this.offerField(opens);
      if (offer) return offer;
    }
    if (!this.autoWork && this.target && !this.asked && !hero.busy) {
      const label = this.target.type === 'tree' ? 'Chop' : 'Mine';
      return { id: 'work', label, ready: true, run: () => this.target && this.askFor(this.target) };
    }
    const neighbor = this.folk.near;
    if (neighbor && !hero.busy && !this.spared) {
      const run = () => this.folk.talk(neighbor.id);
      return { id: 'greet', label: `Talk to ${neighbor.name}`, ready: true, run };
    }
    if (this.night.besideBed && !this.night.atBed) {
      // In steps, so that the button does not change every second.
      const wait = Math.ceil(player.energy.untilSleepy / 10) * 10;
      const label = `Sleep in ${clock(wait)}`;
      return { id: 'sleep', label, ready: false, run: () => undefined };
    }
    if (!this.spared) return this.offerMeal() ?? rod;
    const { spared } = this;
    const label = spared.type === 'tree' ? 'Fell anyway' : 'Break anyway';
    return { id: 'clear', label, ready: true, run: () => this.askFor(spared) };
  }
  private offerField(opens: boolean): Offer | null {
    const offer = this.fields.offer;
    return offer?.menu && (!opens || this.isPutAway(offer.menu)) ? null : offer;
  }
  /** Wood for a fire that needs it. Cooking and resting have the button above it. */
  private offerFireMenu(): Offer | null {
    const { near } = this.hearths;
    if (!near || !this.hearths.at(near)) return null;
    const menu: PlaceMenu = { id: 'campfire', at: near };
    if (this.isPutAway(menu)) return null;
    return { id: 'menu', label: 'Campfire', ready: true, menu, run: () => undefined };
  }
  /** Beside the boat: repair it, or empty it after a voyage. */
  private offerBoatWork(): Offer | null {
    const { boat, player } = this;
    const { stock } = player;
    if (boat.damaged && stock.has(boat.info.mend)) {
      const label = `Repair the ${boat.info.name.toLowerCase()}`;
      return { id: 'mend', label, cost: boat.info.mend, ready: true, run: () => void boat.mend() };
    }
    if (!boat.arrived || !stock.inHold) return null;
    if (!stock.hasChest)
      return { id: 'cargo', label: 'Open the hold', ready: true, run: () => this.openHold() };
    if (!GOOD_IDS.some((good) => stock.canUnload(good, 'chest'))) return null;
    return { id: 'unload', label: 'Unload everything', ready: true, run: () => this.unloadBoat() };
  }
  openHold(): void {
    this.boat.arrived = false;
    this.events.emit('holdOpened', undefined);
  }
  /** Moves goods between the boat and the shore: one kind, or as much as there is room for. */
  loadBoat(from: Ashore, good?: GoodId, most = Infinity): void {
    for (const id of good ? [good] : GOOD_IDS) this.player.stock.load(id, most, from);
  }
  takeCargo(to: Ashore, good?: GoodId, most = Infinity): void {
    for (const id of good ? [good] : GOOD_IDS) this.player.stock.unload(id, most, to);
    if (to === 'pack' && this.boat.aboard) this.boat.keepsPack = true;
  }
  /** From the boat to the chest, as far as there is room. */
  unloadBoat(): void {
    const { boat, player, hero } = this;
    const { stock } = player;
    boat.arrived = false;
    const from = { ...boat.body.position, y: boat.info.deck + 0.6 };
    let n = 0;
    for (const good of GOOD_IDS) {
      const moved = stock.unload(good, Infinity, 'chest');
      for (let i = 0; i < Math.min(moved, 4) && n < 24; i++, n++) {
        const to = { x: hero.position.x, y: 1, z: hero.position.z };
        this.events.emit('tossed', { good, from, to, height: 1.6, delay: n * 0.05 });
      }
    }
  }
  /** On the dock: a boat, a better one, or the one that was left on another shore. */
  private offerBoat(): Offer | null {
    const { boat, player } = this;
    const { next } = boat;
    if (next) {
      const { name, cost } = boatInfo(next);
      const ready = player.stock.has(cost);
      if (ready || !boat.built || player.quests.pinned === 'sailboat') {
        const label = `Build a ${name.toLowerCase()}`;
        return { id: 'boat', label, cost, ready, run: () => void this.buildBoat() };
      }
    }
    if (!boat.built || boat.atDock) return null;
    const run = () => {
      boat.moor();
      this.events.emit('boatFetched', undefined);
    };
    return { id: 'fetch', label: 'Call your boat', ready: true, run };
  }
  private offerMeal(): Offer | null {
    const { kitchen } = this;
    if (!kitchen.dishes.length) return null;
    return { id: 'eat', label: 'Eat', ready: true, run: () => kitchen.choose(true) };
  }
  /** Beside water with fish. Until the player has what it takes, it shows what is missing. */
  private offerRod(): Offer | null {
    const { player, fishing } = this;
    const { quests, stock } = player;
    const wanted = quests.pinned === 'string' || quests.pinned === 'fish' || stock.count('string') > 0;
    if (player.rod || !fishing.near || !wanted) return null;
    const ready = stock.has(ROD_COST);
    return { id: 'rod', label: 'Make a rod', cost: ROD_COST, ready, run: () => this.makeRod() };
  }
  private makeRod(): void {
    const { player, hero, events } = this;
    if (!player.stock.pay(ROD_COST)) return;
    player.items.receive({ id: 'rod1' });
    this.holding = 'rod';
    hero.perform('cheer', { speed: 1.4 });
    events.emit('rodMade', undefined);
  }
  /** Switches the work that starts by itself. What the hero is busy with stops at once. */
  setAutoWork(on: boolean): void {
    this.autoWork = on;
    if (!on && this.target && this.still >= 0 && !this.fishing.phase) this.stopWork();
    this.events.emit('autoWorkSet', { on });
  }
  /**
   * The player tapped the world. `foot` is the ground under the finger, and `top` the place under it at the
   * height of a tree, because people tap the leaves and not the stem.
   */
  tapAt(foot: Vec2, top: Vec2): void {
    if (this.smithy.tap()) return;
    if (!this.controllable || this.boat.aboard || this.boat.hopping || this.fishing.phase || this.still < 0)
      return;
    if (this.catching.busy || this.catching.ring) return;
    if (this.knack.tap(foot, top)) return;
    const plant = this.plantUnder(foot, top);
    if (!plant) {
      const bed = this.fields.at(foot);
      if (!bed || distance(bed, this.hero.position) > TAP_REACH) return void this.closeMenu();
      this.stopWork();
      this.putAway = this.putAway.filter(({ menu }) => menu.id !== 'field');
      if (!this.fields.askFor(bed)) return;
      this.still = 1;
      Object.assign(this.anchor, this.hero.position);
      return;
    }
    if (plant === this.asked) return;
    this.stopWork();
    if (this.canWorkOn(plant, true)) this.askFor(plant);
    else this.explain(plant);
  }
  private plantUnder(foot: Vec2, top: Vec2): Target | null {
    let best: Target | null = null;
    let nearest = TAP_SLACK;
    for (const plant of this.plants.near.around(this.hero.position, TAP_REACH)) {
      if (plant.type === 'sapling' || HOME_RIVER.between(this.hero.position, plant)) continue;
      const height = plant.type === 'tree' ? 1 : TAP_ROCK;
      const end = { x: lerp(foot.x, top.x, height), z: lerp(foot.z, top.z, height) };
      const off = distanceToLine(plant, foot, end) - plant.r;
      if (off >= nearest) continue;
      nearest = off;
      best = plant;
    }
    return best;
  }
  /** Works on something that is left alone otherwise. */
  private askFor(target: Target): void {
    this.kitchen.choose(false);
    this.asked = target;
    this.target = target;
    this.spared = null;
    this.still = 1;
    Object.assign(this.anchor, this.hero.position);
  }
  private offerAtPiece(piece: Piece, opens: boolean): Offer | null {
    if (piece.id === 'anvil') {
      const run = () => this.events.emit('anvilOpened', undefined);
      return { id: 'forge', label: 'Forge', ready: true, run };
    }
    if (piece.id === 'gearchest') {
      const run = () => this.events.emit('gearChestOpened', undefined);
      return { id: 'gear', label: 'Open the gear chest', ready: true, run };
    }
    if (piece.id === 'dummy') {
      const weapon = this.smithy.practiceWeapon;
      if (!weapon || this.hero.busy) return null;
      const label = `Practise with your ${weapon}`;
      return { id: 'practise', label, ready: true, run: () => this.smithy.practise(piece) };
    }
    if (piece.pot) {
      const { good, label } = POTS[piece.id as PotId];
      if (!piece.pot.n || this.player.stock.isFull(good)) return null;
      return { id: 'empty', label, ready: true, run: () => this.emptyPot(piece) };
    }
    if (!opens || this.putAway.some(({ menu }) => menu.piece === piece)) return null;
    if (isBarn(piece)) return this.livestock.menuOf(piece);
    if (piece.furnace || piece.loom) return this.works.menuOf(this.works.stationOf(piece));
    const menu: QuickMenu = { id: 'chest', piece };
    return { id: 'menu', label: pieceInfo(piece.id).name, ready: true, menu, run: () => undefined };
  }
  /** Gives up a full stock of something, and gems, for more room. */
  expand(good: GoodId): boolean {
    const { stock } = this.player;
    if (!stock.upgrade(good)) return false;
    this.events.emit('storageGrown', { good, limit: stock.limit(good) });
    this.player.gain('building', XP.storage);
    this.player.reach('upgrade');
    return true;
  }
  private offerAtPlant(plant: Plant): Offer | null {
    const { stock, gear } = this.player;
    if (plant.type === 'sapling') {
      const gems = gemsFor(plant.left);
      if (!gems || stock.gems < gems) return null;
      const run = () => {
        stock.payGems(gems);
        plant.left = 0;
        this.events.emit('gemsSpent', { at: plant, n: gems });
      };
      return { id: 'grow', label: 'Grow now', gems, ready: true, run };
    }
    if (plant.type !== 'tree' || !gear.axe || !this.masters(plant) || plant === this.asked || this.hero.busy)
      return null;
    return { id: 'fell', label: 'Fell your tree', ready: true, run: () => this.askFor(plant) };
  }

  /** The first tree gives the flint its handle. */
  private makeAxe(): void {
    if (this.player.stock.use('flint')) this.toolMade('axe');
  }
  private makePickaxe(): void {
    if (this.player.stock.pay(FLINT_PICK_COST)) this.toolMade('pick');
  }
  private toolMade(gear: 'axe' | 'pick'): void {
    const { player, hero } = this;
    player.items.receive({ id: `${gear}1` });
    this.takeTool(gear);
    hero.perform('cheer', { speed: 1.4 });
    this.still = -1.2;
    this.events.emit('toolMade', { gear, tier: 1 });
    if (gear === 'pick') player.reach('pick');
  }

  // ---------- Gear ----------

  /** Puts on something from the gear bag, or takes it in use. */
  wear(index: number): void {
    const { items } = this.player;
    const copy = items.bag[index];
    if (!copy || !items.wear(index)) return;
    this.events.emit('itemWorn', { item: copy.id });
    this.updateOffer();
  }
  /** Everything in the bag for one way to fight, in one go. */
  dress(make: Make): void {
    const [first] = this.player.items.dress(make);
    if (!first) return;
    this.events.emit('itemWorn', { item: first });
    this.updateOffer();
  }
  takeOff(slot: SlotId): void {
    const { items } = this.player;
    const copy = items.worn[slot];
    if (copy && items.takeOff(slot)) this.events.emit('itemTakenOff', { item: copy.id });
  }
}

/** Something of the craters. Planted starwood is the player's own. */
const isStar = (p: Plant) => p.index !== null && (p.kind === 'star' || p.kind === 'starPine');
const isCloser = (to: Body, a: Body, b: Vec2) => distance(a.position, to.position) < distance(b, to.position);
const samePlace = (a: Vec2, b: Vec2) => a.x === b.x && a.z === b.z;
/** Beds of one field share a menu. */
const sameMenu = (a: QuickMenu, b: QuickMenu) =>
  a.id === b.id &&
  (a.id === 'field' ||
    (a.at && b.at ? samePlace(a.at, b.at) : a.piece === b.piece && a.cow === b.cow && a.helper === b.helper));
/** For example "1:20". */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const sameOffer = (a: Offer | null, b: Offer | null) =>
  a?.id === b?.id &&
  a?.label === b?.label &&
  a?.gems === b?.gems &&
  a?.ready === b?.ready &&
  sameFishes(a?.fishes, b?.fishes) &&
  a?.menu?.id === b?.menu?.id &&
  a?.menu?.piece === b?.menu?.piece &&
  a?.menu?.cow === b?.menu?.cow &&
  a?.menu?.helper === b?.menu?.helper;
/** Whether the player would read the same chances. */
const sameFishes = (a: readonly FishChance[] = [], b: readonly FishChance[] = []) =>
  a.length === b.length &&
  a.every(({ id, chance }, i) => id === b[i]!.id && Math.abs(chance - b[i]!.chance) < 0.005);

export const delivered = ({ left, cost }: Site) => 1 - total(left) / total(cost);
const site = ({ x, z }: Vec2, cost: Goods, left: Goods): Site => ({
  x,
  z,
  cost,
  left: { ...left },
  open: total(left) === 0,
});
/** The tool and the level that a tree or rock takes. */
const takes = (plant: Target) => (plant.type === 'tree' ? timberOf(plant.kind) : ROCKS[plant.kind]);
const goodsOf = (plant: Target): GoodId => (plant.type === 'tree' ? timberOf(plant.kind).gives : plant.kind);

/** From the last blow until the trunk hits the ground. */
export const TREE_FALL_SECONDS = 0.85;
