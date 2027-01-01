import {
  BAR_IDS,
  CELL,
  DOCK_COST,
  entries,
  boatInfo,
  ISLE_IDS,
  ISLET_IDS,
  isIslet,
  regionInfo,
  restyles,
  SKILLS,
  timberOf,
  NAILS,
  NAIL_BLOWS,
  type NailBarId,
  type Needs,
  TIER,
  FLINT_PICK_COST,
  FLINT_POWER,
  fishInfo,
  FISH_POT,
  type WareId,
  type ItemId,
  type ItemInfo,
  type SlotId,
  forgedFor,
  isJewelSlot,
  isToolSlot,
  itemInfo,
  FIRE,
  FORGE_BLOWS,
  GOODS,
  GOOD_IDS,
  GATE,
  HELPER,
  LANDMARK_IDS,
  type DeedId,
  type DutyId,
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
  SEED_FALL,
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
  type IsleId,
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
  type CaptainId,
  type PartId,
  WAYSTONE,
  WAYSTONE_IDS,
  waystoneAt,
  ARROWS,
  RUNES,
  type RuneId,
  arrowCost,
  ARROW_WOOD,
  NEEDLE,
  type WeaponId,
  WEAPON_IDS,
  WEAPONS,
  PRACTICE,
  type ArmourSlot,
} from '../data';
import type { Emitter } from '../events';
import type { GameEvents, HintId } from '../gameEvents';
import { distance, distanceToLine, headingTo, lerp, type Vec2 } from '../math';
import type { Player } from '../player';
import type { Rng } from '../rng';
import { gemsFor, makeTwin, newQueue } from '../rules/workQueue';
import { levelOf } from '../rules/skills';
import type { FishChance } from '../rules/fishing';
import { blockWalls, inRoom, snap, type Room, type Spot } from '../rules/grid';
import { Near } from '../rules/near';
import type { Ashore, LandId } from '../rules/stock';
import { helpersWant } from '../rules/helpers';
import { newSoil, type Chore } from '../rules/fields';
import { spoilsHouse, stateOf } from '../rules/houses';
import { Ground, type Circle } from '../rules/path';
import { type Action, Body, pushOut } from '../sim/body';
import type { Timers } from '../sim/timers';
import { Builder } from './builder';
import { Camps } from './camps';
import { Crew, type BuildState } from './crew';
import { DeepMine, newMine, type MineReport, type MineState } from './deepMine';
import { Fields, newFields, type FieldsState } from './fields';
import { newWild, Wild, type WildState } from './wild';
import { Herds, newHerds, type Cow, type HerdsState } from './herds';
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
  onLand,
  settledInland,
  START,
  WALKABLE,
} from './island';
import { Explorer, newExploration, type ExploreState } from './explore';
import { clutterOf, FIRES, footprint, LANDMARK_SPOTS } from './layout';
import { stepLoose, type Loose } from './loose';
import { newQuickMoves, QuickMoves, type QuickMovesState } from './quickMoves';
import { HousePlan, type PlanState } from './housePlan';
import { Kitchen } from './kitchen';
import { Night } from './night';
import { Pieces, PLAYER, type Piece } from './pieces';
import { Boat, type BoatState } from './boat';
import { atDockEnd, DOCK, dockHeight, inlandAt, isletAt, isOnDock, landAt, onDock, outerAt } from './sea';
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
  type PlantsState,
  type Sapling,
  type Target,
  type Tree,
} from './plants';

export interface HomeState extends PlantsState {
  /** What the gate still needs. */
  gate: Goods;
  pieces: Piece[];
  /** Where a house comes that is not finished. */
  plan: PlanState | null;
  /** Things on the ground. */
  loose: { what: LooseId; x: number; z: number }[];
  helpers: HelperState[];
  /** Those who wait for a home that the player promised. */
  promised: HelperId[];
  /** What helpers brought in since the morning. */
  brought: Goods;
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
  /** Storms, the trader and buried treasure. */
  surprises: SurprisesState;
  village: VillageState;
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
  gate: { ...GATE.cost },
  pieces: [],
  plan: null,
  loose: [{ what: 'flint', ...FIRST_FLINT }],
  helpers: [],
  promised: [],
  brought: {},
  dock: { ...DOCK_COST },
  boat: null,
  harbor: 0,
  hero: null,
  fields: newFields(),
  works: newWorks(),
  wild: newWild(),
  herds: newHerds(),
  fish: newFish(),
  map: newExploration(),
  quickMoves: newQuickMoves(),
  hearths: [],
  repairs: {},
  builds: [],
  greatFires: {},
  mine: newMine(),
  folk: newFolk(),
  surprises: newSurprises(),
  village: newVillage(),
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
export type QuickMenu =
  | { id: 'chest' | 'field' | 'barn'; piece: Piece; station?: undefined; at?: undefined; cow?: undefined }
  /** To milk or to attack. */
  | { id: 'cow'; cow: Cow; piece?: undefined; station?: undefined; at?: undefined }
  /** What has a queue. The mill is no piece, because nobody built it here. */
  | { id: StationId; piece: Piece | null; station: Station; at?: undefined; cow?: undefined }
  | { id: 'campfire'; piece?: undefined; station?: undefined; at: Vec2; cow?: undefined };

/** What the button beside the thumb does right now. */
export interface Offer {
  id:
    | 'talk'
    | 'greet'
    | 'requests'
    | 'make'
    | 'rod'
    | 'pull'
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
];

/** What it takes to make something at the anvil. */
export interface Craft {
  id: ItemId;
  cost: Goods;
  /** What the player has to be good enough at: to make it, and to hold it. */
  needs: readonly Needs[];
  /** Those of them that are still too much. */
  locks: readonly Needs[];
  isOpen: boolean;
}

export interface AwayReport {
  /** From the helpers. */
  brought: Goods;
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
}

export interface World {
  events: Emitter<GameEvents>;
  player: Player;
  rng: Rng;
  timers: Timers;
}

const HERO_RADIUS = 0.32;
/** From this close the hero uses a furnace, an anvil or a chest. */
const STATION_REACH = 2.5;
/** And from this close they read the notice board. */
const BOARD_REACH = 2.1;
/** Seconds of standing still before a menu opens. Less than `SETTLE`, or the hero would start to chop first. */
const MENU_AFTER = 0.08;
/** A menu that was put away opens by itself again once the hero was this far from it. */
const LEAVES = 3.5;
/** These come and go with every stroke of the hero, so they do not show beside the menu of the field. */
const BETWEEN_STROKES: readonly Offer['id'][] = ['greet', 'fell', 'work', 'clear'];
/** From this close the player sees someone leave their camp. */
const SEES_LEAVE = 12;
/** How far from the water flint lies. */
const FLINT_OFF = 0.7;
/** How far behind the fire of a landmark string lies. */
const STRING_OFF = 1.8;
const WALK_SPEED = 6;
/** Floor laid outdoors is a path. */
const PATH_SPEED = 1.25;
const APPROACH_SPEED = 5;
/** The two stones of the gate, seen from its middle. */
const GATE_POST = 1.5 * Math.SQRT1_2;
const GATE_POSTS: Circle[] = [
  { x: GATE.x - GATE_POST, z: GATE.z + GATE_POST, r: 0.6 },
  { x: GATE.x + GATE_POST, z: GATE.z - GATE_POST, r: 0.6 },
];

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
  readonly gate: Site;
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
  readonly wild: Wild;
  readonly herds: Herds;
  readonly livestock: Livestock;
  readonly kitchen: Kitchen;
  readonly hearths: Hearths;
  readonly explorer: Explorer;
  readonly quickMoves: QuickMoves;
  readonly repairs: Repairs;
  readonly crew: Crew;
  readonly mine: DeepMine;
  readonly surprises: Surprises;
  readonly village: Village;
  readonly greatFires: GreatFires;
  readonly folk: Folk;
  /** The house that the player is building. */
  readonly plan: HousePlan;
  /** What helpers brought in since the morning. */
  brought: Goods;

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
  /** What the hero makes at the anvil now, and the blow that belongs to it. */
  private forging: { item: ItemInfo; anvil: Vec2; blow: Action | null } | null = null;
  /** Campfires where the player has a house. */
  private openCamps = 0;
  /** Seconds since the thumb left the screen. Negative while the hero needs a moment for something else. */
  private still = -0.3;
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
  private putAway: { menu: QuickMenu; at: Vec2 }[] = [];
  /** The one of them that the hero stands at, for the button that opens it again. */
  shutMenu: QuickMenu | null = null;
  /** What the button would do without the open menu. It shows above the menu, so that nothing is covered. */
  beside: Offer | null = null;
  private readonly cooldown = { stow: 0, gate: 0, seed: 15, flint: 0 };
  private groundCache: { key: string; ground: Ground } | null = null;
  /** What never moves: water, hills, landmarks and fires. */
  private readonly fixed: Near<Circle>;
  private built = new Near<Circle>();

  constructor(world: World, state: HomeState) {
    this.events = world.events;
    this.player = world.player;
    this.rng = world.rng;
    this.timers = world.timers;
    this.pieces = new Pieces(state.pieces);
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
    this.gate = site(GATE, GATE.cost, state.gate);
    this.dock = site(onDock(1), DOCK_COST, state.dock);
    this.brought = { ...state.brought };
    this.greatFires = new GreatFires(this, state.greatFires);
    for (const l of state.loose) this.lay(l.what, l);
    this.fixed = new Near<Circle>([
      ...CAMP_OBSTACLES,
      ...FIRES.slice(1).map((fire) => ({ ...fire, r: 0.95 })),
      ...WAYSTONE_IDS.map((id) => ({ ...waystoneAt(id), r: WAYSTONE.radius })),
      ...GATE_POSTS,
      ...HOME_RIVER.deep,
      ...this.plants.scenery.flatMap(footprint),
      ...this.plants.props.filter(({ r }) => r > 0),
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
    if (this.crew.of('gate')) this.gate.open = false;
    this.surprises = new Surprises(this, state.surprises);
    this.fixed.add(this.surprises.trader.obstacle);
    this.village = new Village(this, state.village);
    this.kitchen = new Kitchen(this);
    this.hearths = new Hearths(this, state.hearths);
    this.folk = new Folk(this, state.folk);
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
    this.wild = new Wild(this, state.wild);
    this.herds = new Herds(this, state.herds);
    this.livestock = new Livestock(this);
    settle(this);
    this.layString();
    this.hero.place(this.freeSpot(START));
    this.explorer = new Explorer(this, state.map);
    this.quickMoves = new QuickMoves(this, state.quickMoves);
    for (const helper of state.helpers) this.helpers.push(new Helper(this, helper));
    this.folk.load(state.folk);
    this.shareBeds();
    if (state.needsCamps) settleCamps(this);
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
      gate: { ...this.gate.left },
      pieces: this.pieces.save(),
      plan: this.plan.save(),
      loose: this.loose.filter((l) => l.taken === null).map(({ what, x, z }) => ({ what, x, z })),
      helpers: this.helpers.map((helper) => helper.save()),
      promised: this.strangers.promised.map(({ id }) => id),
      brought: { ...this.brought },
      dock: { ...this.dock.left },
      boat: this.boat.save(),
      harbor: this.harbor.level,
      hero: this.left ?? this.boat.heroAt,
      fields: this.fields.save(),
      works: this.works.save(),
      wild: this.wild.save(),
      herds: this.herds.save(),
      fish: this.fishing.save(),
      map: this.explorer.save(),
      quickMoves: this.quickMoves.save(),
      hearths: this.hearths.save(),
      repairs: this.repairs.save(),
      builds: this.crew.save(),
      greatFires: this.greatFires.save(),
      mine: this.mine.save(),
      folk: this.folk.save(),
      surprises: this.surprises.save(),
      village: this.village.save(),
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
    if (this.forging && hero.action !== this.forging.blow) this.endForging();
    this.look();
    this.hearths.update();
    this.pass(dt);
    if (this.night.step(dt)) {
      this.walking = 0;
      hero.step(dt);
      this.stepOthers(dt);
      return this.updateOffer();
    }
    // A voyage is a rest: only fishing costs energy at sea, or the way to far islands would take the whole day.
    // Nobody has to hurry in a menu, but the land is work.
    if (
      this.controllable &&
      (!this.menu || this.menu.id === 'field') &&
      (!this.boat.aboard || this.fishing.phase)
    )
      this.tire(dt);
    if (this.boat.hopping || this.boat.aboard) return this.stepAtSea(dt);

    const amount = this.controllable && this.still > -2 ? this.input.amount : 0;
    this.walking = amount;
    if (amount) this.walk(amount, dt);
    if (this.builder.active) this.fishing.stop();
    if (this.playing && !this.builder.active) {
      if (amount) this.stopWork();
      else this.work(dt);
    }
    if (this.walking > 0.5) hero.move('run', 0.75 + this.walking * 0.5);
    else if (this.walking) hero.move('walk', 1.3);
    else if (!this.fishing.phase) hero.move('idle');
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
    }
    this.stepOthers(dt);
    this.updateOffer();
  }

  private stepOthers(dt: number): void {
    for (const helper of this.helpers) helper.step(dt);
    this.strangers.step(dt);
    this.herds.step(dt);
    this.livestock.step(dt);
    this.folk.step(dt);
    this.surprises.step(dt);
    this.village.step(dt);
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

  /** What goes on by itself, also while the player is in the Wildlands. */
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
    for (const helper of this.helpers) helper.pass(dt);
    this.dropSeeds(dt);
    this.dropFlint(dt);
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
    const animals = this.livestock.away(seconds);
    const { busy, built } = this.crew.pass(seconds);
    const mine = this.mine.crew.length ? this.mine.pass(seconds, busy, true) : null;
    const brought: Goods = {};
    for (const helper of this.helpers)
      for (const [good, n] of entries(helper.away(seconds - (busy.get(helper) ?? 0))))
        brought[good] = (brought[good] ?? 0) + n;
    const flour = made('flour') - flourBefore;
    const cloth = made('cloth') - clothBefore;
    return { brought, bars: countBars() - barsBefore, flour, cloth, trees, crops, built, animals, mine };
  }

  private fillPots(seconds: number): void {
    for (const { pot } of this.pieces.pots) {
      pot.left -= seconds;
      while (pot.left <= 0 && pot.fish < FISH_POT.holds) {
        pot.fish += 1;
        pot.left += FISH_POT.every;
        this.events.emit('changed', undefined);
      }
      // A full pot waits for the player.
      if (pot.fish >= FISH_POT.holds) pot.left = FISH_POT.every;
    }
  }
  /** What there is room for goes along, and the rest swims on in the pot. */
  private emptyPot(piece: Piece): void {
    const { pot } = piece;
    let n = 0;
    while (pot?.fish && this.player.stock.pick('fish')) {
      pot.fish -= 1;
      n += 1;
    }
    if (!n) return;
    this.events.emit('potEmptied', { at: piece, n });
    this.events.emit('gained', { what: 'fish', n });
    this.player.gain('fishing', FISH_POT.xp * n);
  }

  /** Back from the Wildlands, in front of the gate. */
  comeHome(): void {
    this.hero.stop();
    this.hero.place({ x: GATE.x + 2.4, z: GATE.z + 2.4 }, 0.8);
    this.takeTool(this.player.gear.sword > 1 ? 'sword' : 'axe');
    this.stopWork();
    this.still = -1;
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
    const { lit } = this.greatFires;
    if (lit > quests.times('allfires')) this.player.reach('allfires', lit);
    for (const camp of this.camps.list) {
      const land = camp.open && landAt(camp);
      if (land && land !== 'home' && !quests.did(`settle:${land}`)) this.player.reach(`settle:${land}`);
    }
  }

  // ---------- The ground ----------

  private get controllable(): boolean {
    return this.playing && !this.builder.active && !this.sheetOpen && !this.night.now;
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
  private survey() {
    const { plants, pieces, gate } = this;
    const { moving } = this.builder;
    const key = `${plants.version},${pieces.version},${this.repairs.version},${gate.open},${this.strangers.version},${this.folk.version},${this.greatFires.version},${this.surprises.version},${this.village.version},${moving?.key ?? ''}`;
    if (this.groundCache?.key === key) return this.groundCache;
    const built = new Near<Circle>();
    if (!gate.open) built.add({ x: gate.x, z: gate.z, r: 0.9 });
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
    this.built = built;
    const inside = (x: number, z: number) => settledInland(x, z) > 1.9;
    this.groundCache = { key, ground: new Ground(0.28, this.obstacles, pieces.walls, inside) };
    return this.groundCache;
  }
  /** Out of whatever stands in the way. */
  keepOut(p: Vec2, radius: number, byWalls = radius): void {
    pushOut(p, radius, this.obstacles(p, radius));
    blockWalls(p, byWalls, this.pieces.walls);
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
    this.target = this.autoWork && this.fields.hasWork ? null : this.findTarget();
  }

  private work(dt: number): void {
    const { hero } = this;
    this.still += dt;
    if (this.target && !this.plants.has(this.target)) this.target = null;
    if (this.asked && !this.plants.has(this.asked)) this.asked = null;
    if (hero.busy || this.still < SETTLE || this.sheetOpen) return;
    this.spared = null;
    if (this.fishing.phase) {
      this.target = null;
      return;
    }
    if (this.herds.work(dt) || this.livestock.work(dt)) {
      this.target = null;
      return;
    }
    if (!this.asked && !this.fields.asked && (this.isWaiting || distance(this.gate, hero.position) < 3.6)) {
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
    hero.perform(isTree ? 'chop' : 'mine', {
      speed: player.speed(isTree ? 'woodcutting' : 'mining') * 1.7,
      onImpact: () => {
        if (this.plants.has(target))
          this.hit(target, bareFlint ? FLINT_POWER : TOOL_POWER[player.gear[tool]]);
      },
    });
  }
  private hit(target: Target, power: number): void {
    const { events, hero, player, plants } = this;
    target.hits -= power;
    if (target.type === 'rock') {
      if (target.hits > 0) return events.emit('rockHit', { rock: target });
      const isEmpty = plants.mine(target);
      events.emit(isEmpty ? 'rockBreaks' : 'loadBreaks', { rock: target });
      this.scatter(target.kind, this.amountFrom(target), target.whole > 1 ? this.besideHole(target) : target);
      player.labour('mining', ROCKS[target.kind].xp);
      if (target.kind !== 'ore') player.reach(target.kind);
      // Who tapped a vein with a full backpack gets one load, and not all of it on the ground.
      if (target === this.asked && player.stock.isFull(target.kind)) this.asked = null;
      return;
    }
    const angle = headingTo(hero.position, target);
    const away = { x: Math.sin(angle), z: Math.cos(angle) };
    events.emit('treeHit', { tree: target, away });
    if (target.hits > 0) return;
    plants.remove(target);
    events.emit('treeFalls', { tree: target, away });
    this.timers.after(TREE_FALL_SECONDS, () => {
      events.emit('treeDown', { tree: target, away });
      const { gives, xp } = timberOf(target.kind);
      this.scatter(gives, this.amountFrom(target), target, away);
      player.labour('woodcutting', xp);
      player.reach('tree');
      if (gives !== 'wood') player.reach(gives);
      if (!player.gear.axe) this.makeAxe();
      this.fishing.turnUp(target);
      const lastOne = !plants.trees.some((t) => !t.outer) && !plants.saplings.length;
      const stranded = lastOne && !player.stock.seeds && !this.lying('seed');
      if (this.rng.chance(TREE.seedChance) || stranded) this.lay('seed', target, 1);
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
  private takeTool(tool: WareId | null): void {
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
    const mayPick = this.playing && !this.builder.active;
    for (let i = loose.length - 1; i >= 0; i--) {
      const l = loose[i]!;
      if (stepLoose(l, hero.position, dt)) {
        loose.splice(i, 1);
        this.events.emit('pickedUp', { what: l.what });
        if (l.what === 'string') return this.layString();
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
  toss(good: GoodId, to: Vec2, y: number, height: number, delay = 0): void {
    this.events.emit('tossed', {
      good,
      from: { ...this.hero.position, y: 1.4 },
      to: { x: to.x, y, z: to.z },
      height,
      delay,
    });
  }

  private dropSeeds(dt: number): void {
    this.cooldown.seed -= dt;
    if (this.cooldown.seed > 0) return;
    this.cooldown.seed = SEED_FALL.every;
    // Close enough for the player to come across.
    const trees = this.plants.near
      .around(this.hero.position, SEED_FALL.reach)
      .filter((p): p is Tree => p.type === 'tree');
    const lying = this.loose.filter((l) => l.what === 'seed').length;
    if (!trees.length || !this.player.quests.reached('pick') || lying >= SEED_FALL.most) return;
    const tree = this.rng.pick(trees);
    const angle = this.rng.range(0, Math.PI * 2);
    const at = { x: tree.x + Math.cos(angle) * 1.5, z: tree.z + Math.sin(angle) * 1.5 };
    if (this.isOpen(at, 0.3)) this.lay('seed', at);
  }
  /** While the player still needs flint, there is always some on the river bank. */
  private dropFlint(dt: number): void {
    const { stock, toolsToMake } = this.player;
    this.cooldown.flint -= dt;
    if (this.cooldown.flint > 0) return;
    this.cooldown.flint = 3;
    this.layString();
    if (stock.count('flint') < toolsToMake) this.washUp('flint', 1);
  }
  /**
   * A piece of string near every landmark, for whoever has no rod yet. There is only one in the world:
   * as soon as the player has it, the others are gone.
   */
  private layString(): void {
    const { player, loose } = this;
    if (player.rod || player.stock.count('string')) {
      for (let i = loose.length - 1; i >= 0; i--)
        if (loose[i]!.what === 'string' && loose[i]!.taken === null) loose.splice(i, 1);
      return;
    }
    if (loose.some((l) => l.what === 'string')) return;
    for (const id of LANDMARK_IDS) {
      const { x, z, fire } = LANDMARK_SPOTS[id];
      // On the open side, just behind the fire.
      const away = distance(fire, { x, z });
      const behind = {
        x: fire.x + ((fire.x - x) / away) * STRING_OFF,
        z: fire.z + ((fire.z - z) / away) * STRING_OFF,
      };
      const at = this.ground.freeSpot(behind, 4);
      if (at) this.lay('string', at);
    }
  }
  /** Whether something wild can come up here: dry, not in the way, and nothing stands there. */
  canGrowAt(at: Vec2): boolean {
    return inlandAt(at.x, at.z) > 3 && HOME_RIVER.edge(at.x, at.z) > 1.2 && !this.isBlocked(at, 0.9);
  }
  private isOpen(at: Vec2, bank: number): boolean {
    return onLand(at.x, at.z, BUILDABLE, bank) && !this.fixed.around(at, 0.3).length;
  }
  /** Something lies on a bank, not too far from the hero. Returns how many, 0 when there are `most` already. */
  washUp(what: GoodId, most: number): number {
    if (this.loose.filter((l) => l.what === what && !l.own).length >= most) return 0;
    const { hero, rng } = this;
    const closest = distance(HOME_RIVER.nearest(hero.position), hero.position);
    const banks = HOME_RIVER.points.filter((p) => {
      const away = distance(p, hero.position);
      return away > 3 && away < closest + 12;
    });
    for (let tries = 0; tries < 40 && banks.length; tries++) {
      const point = rng.pick(banks);
      const at = HOME_RIVER.bank(point, rng.chance(0.5) ? 1 : -1, FLINT_OFF);
      const clear =
        onLand(at.x, at.z, BUILDABLE, FLINT_OFF * 0.8) &&
        (closest > 9 || !HOME_RIVER.between(hero.position, at)) &&
        !this.plants.near.around(at, 0.6).length &&
        this.fixed.around(at, 0.5).every((o) => HOME_RIVER.deep.includes(o)) &&
        this.pieces.list.every((p) => distance(p, at) >= 1.2);
      if (!clear) continue;
      this.lay(what, at);
      return 1;
    }
    return 0;
  }

  /** The sea leaves something of a far island on its beach, on the side closest to the hero. Returns how many. */
  washAshore(isle: IsleId): number {
    const { tide } = regionInfo(isle);
    if (!tide || !this.player.quests.did(tide.good as DeedId)) return 0;
    const { hero, rng } = this;
    const beaches: (Vec2 & { away: number })[] = [];
    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * Math.PI * 2;
      for (let away = 3; away < 320; away += 0.8) {
        const at = {
          x: hero.position.x + Math.sin(angle) * away,
          z: hero.position.z + Math.cos(angle) * away,
        };
        if (inlandAt(at.x, at.z) > 3) continue;
        beaches.push({ ...at, away });
        break;
      }
    }
    const closest = Math.min(...beaches.map(({ away }) => away));
    const free = beaches.filter(
      (at) =>
        at.away < closest + 12 &&
        outerAt(at) === isle &&
        !this.isBlocked(at, 0.4) &&
        this.loose.every((l) => distance(l, at) > 0.8),
    );
    const lying = this.loose.filter((l) => l.what === tide.good && outerAt(l) === isle).length;
    const spots = rng.shuffle(free).slice(0, Math.max(0, Math.min(tide.n, tide.n * 2 - lying)));
    for (const at of spots) this.lay(tide.good, at);
    return spots.length;
  }

  // ---------- The gate and the dock ----------

  /** They take what they need, a piece at a time. */
  private feedSites(dt: number): void {
    this.cooldown.gate -= dt;
    const { gate, dock, player, hero } = this;
    if (!this.playing || !player.gear.axe || this.cooldown.gate > 0) return;
    if (!gate.open && player.quests.reached('gate') && distance(gate, hero.position) < 3.6) {
      if (this.feed(gate, 'gateFed', 0.16) && !this.crew.of('gate')) this.crew.begin('gate');
    }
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
  private feed(site: Site, event: 'gateFed' | 'dockFed', every: number): boolean {
    if (!this.give(site.left, site, 1.2)) return false;
    this.cooldown.gate = every;
    const part = delivered(site);
    this.timers.after(0.32, () => this.events.emit(event, { delivered: part }));
    return part >= 1;
  }
  /** A helper put the last stone in place. */
  openGate(): void {
    this.gate.open = true;
    this.events.emit('gateOpened', undefined);
    this.player.reach('gate');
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
    this.pieces.list.some((piece) => distance(piece, at) < r + 1.4);
  private readonly isCovered = (plant: Plant): boolean =>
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
    this.hero.stop();
    this.input.amount = 0;
    this.target = null;
    this.builder.open(this.guide.wantedPiece());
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
    const { needs, plan, caught, giftOf, fourFires } = pieceInfo(id);
    if (caught && !this.player.fish[caught]) return `Catch ${fishInfo(caught).name} first`;
    if (id === 'field' && !this.player.gear.hoe) return 'Forge a hoe at the anvil first';
    if (plan && !this.surprises.hasPlan(id)) return `${TRADER.name} the trader has the plan for this`;
    if (giftOf && (this.folk.neighbor(giftOf)?.hearts ?? 0) < FAVORS.gift)
      return `${folkInfo(giftOf).name} shows you at ${FAVORS.gift} hearts`;
    if (fourFires && !this.greatFires.allLit) return 'Light all four Great Fires first';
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
    const problem = this.problemOnGround(id, at, moving);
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
    const size = sizeOf(kind);
    const plant = this.plants.near.around(at, 3).find((p) => isInWay(p, kind, at));
    if (plant?.type === 'rock') return 'Mine this rock first';
    if (plant?.type === 'sapling') return 'A tree is growing here';
    if (plant) return kind === 'seed' ? 'Too close to a tree' : 'Fell this tree first';
    if (distance(this.gate, at) < 2 + size) return 'Too close to the gate';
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
    if (id === 'fishpot') piece.pot = { fish: 0, left: FISH_POT.every };
    if (id === 'armorstand')
      piece.suit = (this.builder.suit && player.items.takeSuit(this.builder.suit)) ?? [];
    const camp = this.camps.at(at);
    // The first bed at a campfire is always the player's.
    if (id === 'bed' && !camp?.bed) piece.owner = PLAYER;
    this.livestock.moveIn(piece);
    const closed = this.pieces.add(piece);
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
    if (id === 'bed' && piece.owner !== PLAYER) this.adviseChest(piece);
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
  /** Helpers put things in a chest. The player hears so with the first bed for a helper at every campfire. */
  private adviseChest(bed: Piece): void {
    this.timers.after(CHEST_ADVICE_AFTER, () => {
      const camp = this.camps.of(bed);
      if (!camp || camp.chest || this.folk.owns(bed.owner)) return;
      const forHelpers = camp.items.filter(
        (p) => p.id === 'bed' && p.owner !== PLAYER && !this.folk.owns(p.owner),
      );
      if (forHelpers.length === 1) this.events.emit('chestAdvised', { bed });
    });
  }
  /** The captain that comes first on the next trip. */
  hunt(id: CaptainId): void {
    this.player.hunts.prey = id;
    this.player.stock.onChange();
  }
  /** Takes a part along on the next trip, or leaves it at home. */
  pack(part: PartId): void {
    this.player.hunts.pack(part, this.player.stock);
    this.player.stock.onChange();
  }
  enterGate(): void {
    this.events.emit('gateEntered', undefined);
  }
  movePiece(piece: Piece, to: Spot): void {
    const from = this.pieces.hungOn(piece);
    const closed = this.pieces.move(piece, to);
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
    if (piece.pot?.fish) return 'There are fish in it';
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
  /** Trees that a helper with a bed here would gather beneath. */
  treesNear(bed: Vec2): Tree[] {
    return this.plants.near
      .around(bed, HELPER.reach)
      .filter((p): p is Tree => p.type === 'tree' && distance(p, bed) < HELPER.reach);
  }
  /** Whether helpers may put down more of something. */
  hasRoom(duty: DutyId, land: LandId): boolean {
    return helpersWant(this.player.stock, duty, land) > 0;
  }
  /** How many more helpers should gather, next to what they have ready. */
  wanted(duty: DutyId, land: LandId): number {
    const ready = this.helpers.reduce(
      (n, helper) => (helper.land === land ? n + Math.floor(helper.ready[duty]) : n),
      0,
    );
    return helpersWant(this.player.stock, duty, land) - ready;
  }
  /** A helper puts something in the chest, as long as there is room. Returns how many. */
  bringIn(duty: DutyId, most: number, land: LandId): number {
    let n = 0;
    while (n < most && this.hasRoom(duty, land) && this.player.stock.receive(duty, land)) n += 1;
    if (n) this.brought[duty] = (this.brought[duty] ?? 0) + n;
    return n;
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
  /** Puts it away until the hero has left. Returns false when none is open. */
  closeMenu(): boolean {
    const { menu } = this;
    if (!menu) return false;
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
  private isAtMenu({ id, piece, at, cow }: QuickMenu): boolean {
    if (cow) return this.herds.near === cow;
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
    const places: (Piece | Plant)[] = (
      ['furnace', 'anvil', 'chest', 'gearchest', 'fishpot', 'loom', 'dummy', ...BARN_IDS] as const
    )
      .map((id) => this.pieces.nearest(id, this.hero.position))
      .filter((p): p is Piece => p !== null && near(p) < STATION_REACH);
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
    if (offer.id === 'eat' && !this.kitchen.wanted) return null;
    return menu.id === 'field' && BETWEEN_STROKES.includes(offer.id) ? null : offer;
  }
  /** Without `menus` it is what the button does when no menu is open. */
  private findOffer(menus: boolean): Offer | null {
    const { player, hero, gate } = this;
    const { stock, gear } = player;
    if (!this.controllable || this.boat.hopping) return null;
    if (this.boat.aboard) return this.fishing.offer ?? this.boat.offer ?? this.offerMeal();
    if (gear.axe && !gear.pick && stock.has(FLINT_PICK_COST)) {
      const run = () => this.makePickaxe();
      return { id: 'make', label: 'Make a pickaxe', cost: FLINT_PICK_COST, ready: true, run };
    }
    if (gate.open && distance(gate, hero.position) < 3.3) {
      // Whoever met a captain chooses which one to hunt.
      const hunts = player.hunts.known.length > 0;
      const run = () => (hunts ? this.events.emit('huntOpened', undefined) : this.enterGate());
      return { id: 'enter', label: 'Enter the Wildlands', ready: true, run };
    }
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
      const menu: QuickMenu = { id: 'cow', cow: herds.near };
      if (!this.isPutAway(menu)) return { id: 'menu', label: 'Cow', ready: true, menu, run: () => undefined };
    }
    const station = this.stationFirst;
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
      return { id: 'rest', label: 'Rest by the fire', ready: true, run: () => this.night.restByFire() };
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
    const menu: QuickMenu = { id: 'campfire', at: near };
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
    const meal = kitchen.wanted ?? kitchen.best;
    if (!meal) return null;
    const label = `Eat ${GOODS[meal].name.toLowerCase()}`;
    return { id: 'eat', label, ready: true, run: () => kitchen.eat(meal) };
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
    if (!this.controllable || this.boat.aboard || this.boat.hopping || this.fishing.phase || this.still < 0)
      return;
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
      const weapon = this.practiceWeapon;
      if (!weapon || this.hero.busy) return null;
      const label = `Practise with your ${weapon}`;
      return { id: 'practise', label, ready: true, run: () => this.practise(piece) };
    }
    if (piece.pot) {
      const { fish } = piece.pot;
      if (!fish || this.player.stock.isFull('fish')) return null;
      return { id: 'empty', label: 'Empty the fish pot', ready: true, run: () => this.emptyPot(piece) };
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

  /** What it takes to forge something, or null when nobody can. */
  craftOf(id: ItemId): Craft | null {
    const { forge } = itemInfo(id);
    if (!forge) return null;
    const { cost, needs } = forge;
    const locks = needs.filter((need) => !this.player.meets(need));
    return { id, cost, needs, locks, isOpen: !locks.length };
  }
  /** The next metal after what the player wears or works with. Null when it is the best there is. */
  nextFor(slot: SlotId): Craft | null {
    const next = forgedFor(slot).find((item) => this.player.items.tierOf(slot) < item.tier);
    return next ? this.craftOf(next.id) : null;
  }
  /** Why something cannot be forged, apart from its price and levels, or an empty string. */
  forgeProblem(id: ItemId): string {
    const { items } = this.player;
    const { forge } = itemInfo(id);
    if (forge?.needle && !this.hasNeedle) return 'Make a needle first';
    return items.hasRoomFor(id) ? '' : 'Your gear bag is full';
  }
  /** Something is paid for once it is done, so nothing is lost when the game closes halfway. */
  forge(id: ItemId): boolean {
    this.endForging();
    const { hero, player, events } = this;
    const craft = this.craftOf(id);
    const anvil = this.pieces.nearest('anvil', hero.position);
    if (!craft?.isOpen || !anvil || this.forgeProblem(id) || !player.stock.has(craft.cost)) return false;
    hero.look(anvil);
    this.holding = 'hammer';
    // Below -2 the stick is off, so the work at the anvil is always finished.
    this.still = -9;
    const blow = (n: number): void => {
      hero.perform('hammer', {
        speed: 1.5,
        onImpact: () => events.emit('forgeBlow', { at: anvil }),
        onDone: () => (n < FORGE_BLOWS ? blow(n + 1) : this.endForging(true)),
      });
      this.forging = { item: itemInfo(id), anvil, blow: hero.action };
    };
    blow(1);
    return true;
  }
  /**
   * The hero makes nails of one bar after the other, until the bars run out or the player walks on. A bar is only
   * used when its nails are done.
   */
  forgeNails(bar: NailBarId): boolean {
    const { player, events } = this;
    const { gives, xp, level } = NAILS[bar];
    if (!player.meets({ skill: 'smithing', level })) return false;
    return this.hammerOut({ [bar]: 1 }, true, (anvil) => {
      for (let i = 0; i < gives; i++) player.stock.receive('nails');
      events.emit('nailsMade', { at: anvil, n: gives, left: player.stock.count(bar) });
      player.gain('smithing', xp);
      player.reach('nails', gives);
    });
  }
  /** The same for arrows, which take wood too. They go in the backpack, wherever the anvil stands. */
  makeArrows(bar: NailBarId): boolean {
    const { player, events } = this;
    const { gives, xp, level } = ARROWS[bar];
    if (!player.meets({ skill: 'crafting', level })) return false;
    const cost = arrowCost(bar);
    return this.hammerOut(cost, true, (anvil) => {
      for (let i = 0; i < gives; i++) player.stock.pick('arrow');
      const { stock } = player;
      const left = Math.min(stock.count(bar), Math.floor(stock.count('wood') / ARROW_WOOD));
      events.emit('arrowsMade', { at: anvil, n: gives, left });
      player.gain('crafting', xp);
      player.reach('arrows', gives);
    });
  }
  makeRunes(id: RuneId): boolean {
    const { player, events } = this;
    const { cost, gives, xp, level } = RUNES[id];
    if (!player.meets({ skill: 'crafting', level })) return false;
    return this.hammerOut(cost, true, (anvil) => {
      const { stock } = player;
      for (let i = 0; i < gives; i++) stock.pick('rune');
      const left = Math.min(...entries(cost).map(([good, n]) => Math.floor(stock.count(good) / n)));
      events.emit('runesMade', { at: anvil, n: gives, left });
      player.gain('crafting', xp);
      player.reach('runes', gives);
    });
  }
  get hasNeedle(): boolean {
    return this.player.quests.did('needle');
  }
  makeNeedle(): boolean {
    const { player, events } = this;
    const { cost, level, xp } = NEEDLE;
    if (this.hasNeedle || !player.meets({ skill: 'smithing', level })) return false;
    return this.hammerOut(cost, false, () => {
      events.emit('needleMade', undefined);
      player.gain('crafting', xp);
      player.reach('needle');
      this.hero.perform('cheer', { speed: 1.2 });
    });
  }
  /** Small work at the anvil. The material is used when the work is done, and with `on` it starts again. */
  private hammerOut(cost: Goods, on: boolean, make: (anvil: Piece) => void): boolean {
    this.endForging();
    const { hero, player, events } = this;
    const anvil = this.pieces.nearest('anvil', hero.position);
    if (!anvil || !player.stock.has(cost)) return false;
    hero.look(anvil);
    this.holding = 'hammer';
    const blow = (n: number): void => {
      hero.perform('hammer', {
        speed: 1.7,
        onImpact: () => events.emit('forgeBlow', { at: anvil }),
        onDone: () => {
          if (n < NAIL_BLOWS) return blow(n + 1);
          if (!player.stock.pay(cost)) return this.takeTool('axe');
          // First, because what is made tells how much is left.
          this.works.saveBars(cost, anvil);
          make(anvil);
          if (on && player.stock.has(cost)) blow(1);
          else this.takeTool('axe');
        },
      });
    };
    blow(1);
    return true;
  }

  // ---------- The practice dummy ----------

  /** What the hero can still learn from it: the weapon that they know least. */
  private get practiceWeapon(): WeaponId | null {
    const { gear, xp } = this.player;
    const left = WEAPON_IDS.filter(
      (id) => gear[id] > 0 && levelOf(xp[WEAPONS[id].skill]).level < PRACTICE.upTo,
    );
    return left.sort((a, b) => xp[WEAPONS[a].skill] - xp[WEAPONS[b].skill])[0] ?? null;
  }
  /** One blow after the other, until there is nothing left to learn or the player walks on. */
  private practise(dummy: Piece, last?: WeaponId): void {
    const { hero, player } = this;
    // The same weapon until it is learned: changing it with every blow would only look nervous.
    const knows = !last || levelOf(player.xp[WEAPONS[last].skill]).level >= PRACTICE.upTo;
    const weapon = knows ? this.practiceWeapon : last;
    if (!weapon) return this.takeTool('axe');
    hero.look(dummy);
    this.holding = weapon;
    const hit = () => {
      this.events.emit('practised', { at: dummy, weapon });
      player.gain(WEAPONS[weapon].skill, PRACTICE.xp);
    };
    const again = () => this.practise(dummy, weapon);
    if (weapon === 'sword') hero.perform('slash', { speed: 1.5, onImpact: hit, onDone: again });
    else if (weapon === 'staff') hero.perform('spell', { speed: 1.1, onImpact: hit, onDone: again });
    else
      hero.perform('draw', {
        speed: 1.5,
        onDone: () => {
          hit();
          hero.perform('loose', { onDone: again });
        },
      });
  }
  /** The item is done, also when the player went on with something else before the last blow. */
  private endForging(watched = false): void {
    if (!this.forging) return;
    const { item, anvil } = this.forging;
    this.forging = null;
    const { id, slot, tier, make, forge } = item;
    const { player, hero } = this;
    if (!forge || this.forgeProblem(id) || !player.stock.pay(forge.cost)) return;
    // A second helmet makes no suit.
    const isMetal = make === 'metal';
    const isNew = isMetal && tier >= TIER.iron && !player.items.hasLike(`${slot as ArmourSlot}4`);
    const isNewLeather = make === 'leather' && !player.items.hasLike(`leather${slot as ArmourSlot}2`);
    const isNewCloth = make === 'cloth' && !player.items.hasLike(`cloth${slot as ArmourSlot}4`);
    const worn = player.items.receive({ id }) === 'worn';
    this.still = 0;
    this.takeTool(isToolSlot(slot) ? slot : 'axe');
    this.events.emit('forged', { item: id, worn });
    this.works.saveBars(forge.cost, anvil);
    player.gain(forge.trains, forge.xp);
    // Leather and cloth are no work for a smith.
    if (make !== 'leather' && make !== 'cloth') player.reach('forge');
    if (isNewCloth) player.reach('robe');
    if (isNewLeather) player.reach('leather');
    if (slot === 'bow' || slot === 'staff') player.reach(slot);
    if (slot === 'hoe') {
      player.reach('hoe');
      this.fields.can = this.fields.canHolds;
    }
    if (tier === TIER.bronze) player.reach('forge:bronze');
    if (tier === TIER.steel) player.reach('forge:steel');
    if (tier === TIER.froststeel) player.reach('forge:froststeel');
    if (tier === TIER.embersteel) player.reach('forge:embersteel');
    if (tier === TIER.starmetal) player.reach('forge:starmetal');
    if (isNew) player.reach('armor');
    if (isJewelSlot(slot) && item.perk) player.reach('jewel');
    if (watched) hero.perform('cheer', { speed: 1.2 });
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
  takeOff(slot: SlotId): void {
    const { items } = this.player;
    const copy = items.worn[slot];
    if (copy && items.takeOff(slot)) this.events.emit('itemTakenOff', { item: copy.id });
  }
}

/** Something of the craters. Planted starwood is the player's own. */
const isStar = (p: Plant) => p.index !== null && (p.kind === 'star' || p.kind === 'starPine');
const samePlace = (a: Vec2, b: Vec2) => a.x === b.x && a.z === b.z;
/** Beds of one field share a menu. */
const sameMenu = (a: QuickMenu, b: QuickMenu) =>
  a.id === b.id &&
  (a.id === 'field' || (a.at && b.at ? samePlace(a.at, b.at) : a.piece === b.piece && a.cow === b.cow));
const sameOffer = (a: Offer | null, b: Offer | null) =>
  a?.id === b?.id &&
  a?.label === b?.label &&
  a?.gems === b?.gems &&
  a?.ready === b?.ready &&
  sameFishes(a?.fishes, b?.fishes) &&
  a?.menu?.id === b?.menu?.id &&
  a?.menu?.piece === b?.menu?.piece &&
  a?.menu?.cow === b?.menu?.cow;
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

/** After the news that a helper moved in. */
const CHEST_ADVICE_AFTER = 1.2;

/** From the last blow until the trunk hits the ground. */
export const TREE_FALL_SECONDS = 0.85;
