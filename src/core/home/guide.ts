import {
  CELL,
  entries,
  FLINT_PICK_COST,
  FORGE,
  FURNITURE,
  HOUSE_PIECES,
  LANDMARK_IDS,
  PIECES,
  BAR_IDS,
  boatInfo,
  ISLE_IDS,
  isIslet,
  isPart,
  PART_IDS,
  PARTS,
  TROPHIES,
  pieceInfo,
  regionInfo,
  roleOf,
  timberOf,
  ROCKS,
  ROD_COST,
  SMELT,
  SMELT_ORDER,
  TIER,
  BEST_TIER,
  gearInfo,
  type BarId,
  type GoodId,
  type Goods,
  type HelperId,
  type IsleId,
  type LandmarkId,
  type LooseId,
  type PartId,
  type PieceId,
  type PieceRole,
  type RockKind,
  type Tier,
} from '../data';
import { FIELD } from './builder';
import type { HomeSim, Site } from './home';
import { distance, type Vec2 } from '../math';
import { stateOf } from '../rules/houses';
import { inRoom } from '../rules/grid';
import { HOME_RIVER } from './island';
import { LANDMARK_SPOTS } from './layout';
import type { Loose } from './loose';
import { outerAt } from './sea';
import type { Piece } from './pieces';
import type { Plant, Rock, Tree } from './plants';

/** Something in the world that the arrow can point at. */
export type Landmark =
  | { type: 'plant'; plant: Tree | Rock }
  | { type: 'loose'; loose: Loose }
  | { type: 'piece'; piece: Piece }
  | { type: 'plan'; at: Vec2 }
  | { type: 'gate'; gate: Site }
  | { type: 'dock'; at: Vec2 }
  | { type: 'boat'; at: Vec2 }
  | { type: 'islet'; at: Vec2 }
  | { type: 'water'; at: Vec2 }
  | { type: 'fire'; at: Vec2 }
  | { type: 'person'; id: HelperId; at: Vec2 }
  | { type: 'place'; id: LandmarkId; at: Vec2 }
  | { type: 'wreck' | 'trader' | 'treasure'; at: Vec2 }
  /** Where something can be built. */
  | { type: 'camp'; at: Vec2 };

/** What to do next for the pinned quest, in a few words beside it. */
export type Step =
  | { do: 'get'; goods: Goods }
  | { do: 'build'; piece: PieceId }
  /** The player has what it takes, but nothing can be built where they are. */
  | { do: 'goHome' }
  | { do: 'bring'; to: 'furnace' | 'house' | 'gate' | 'dock' }
  /** In the menu of the furnace, which is open. */
  | { do: 'smelt'; bar: BarId }
  | { do: 'wait' }
  | { do: 'forge' };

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
    case 'gate':
      return landmark.gate;
    case 'plan':
    case 'water':
    case 'fire':
    case 'person':
    case 'dock':
    case 'boat':
    case 'islet':
    case 'place':
    case 'wreck':
    case 'trader':
    case 'treasure':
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
const isBar = (good: GoodId): good is BarId => (BAR_IDS as readonly GoodId[]).includes(good);
const isRock = (good: GoodId): good is RockKind => good in ROCKS;

/** What the player can only find on the ground. */
const ONLY_LOOSE: readonly LooseId[] = ['flint', 'string', 'seed'];

/** Works out where to go next for the pinned quest. */
export class Guide {
  private readonly home: HomeSim;
  /** Set on the way to the landmark, so that the words and the arrow always agree. */
  private step: Step | null = null;
  constructor(home: HomeSim) {
    this.home = home;
  }

  /** Where to go, and what to do. */
  next(): { landmark: Landmark | null; step: Step | null } {
    this.step = null;
    const landmark = this.find();
    return { landmark, step: this.step };
  }
  landmark(): Landmark | null {
    return this.next().landmark;
  }

  /** The piece that the pinned quest asks for, to put first in the build menu. */
  wantedPiece(): PieceId | null {
    const { pieces, player } = this.home;
    const missing = (id: PieceId) => (pieces.has(id) ? null : id);
    switch (player.quests.pinned) {
      case 'chest':
        return 'chest';
      case 'smelt':
        return missing('furnace');
      case 'forge':
        return missing('anvil');
      case 'furnish':
        return this.wantedFurniture();
      case 'bed':
        return 'bed';
      case 'room':
      case 'helper':
        return this.wantedForHouse();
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
    const { pieces, helpers, plan } = this.home;
    const empty = pieces.rooms.some((room) => stateOf(room, pieces.list) === 'empty');
    if (empty) return 'bed';
    if (plan.at) return null;
    if (!this.hasLooseWalls) return 'house';
    const lived = pieces.ownBeds.length + helpers.length;
    const count = (role: PieceRole) => pieces.list.filter((p) => roleOf(p.id) === role).length;
    return count('wall') >= 7 * lived + 5 && count('door') <= lived ? 'door' : 'wall';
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
  private toHouse(): Landmark | null {
    const { plan, player, hero } = this.home;
    const { stock } = player;
    if (!plan.at) return this.toBuild(this.wantedForHouse());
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
    const source = id === 'house' ? null : this.sourceOf(PIECES[id].cost);
    if (source) return source;
    this.step = { do: 'build', piece: id };
    const { camps, hero } = this.home;
    const { position } = hero;
    const isClose = id === 'house' && distance(camps.nearest(position), position) < FIELD;
    if (isClose || camps.allows(id, position)) return null;
    const [camp] = camps.used
      .filter(({ open }) => open || HOUSE_PIECES.includes(id))
      .sort((a, b) => distance(a, position) - distance(b, position));
    if (!camp) return null;
    this.step = { do: 'goHome' };
    return { type: 'camp', at: camp };
  }

  private find(): Landmark | null {
    const { player, gate, kitchen } = this.home;
    const { stock, gear } = player;
    switch (player.quests.pinned) {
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
      case 'gate':
        return this.sourceOf(gate.left) ?? this.bring('gate', { type: 'gate', gate });
      case 'wave2':
      case 'wave5':
      case 'wave10':
      case 'hunt':
      case 'golden':
      case 'beyond':
        return { type: 'gate', gate };
      case 'smelt': {
        const { count, of } = player.quests.current;
        return this.smelting('bar', of - count);
      }
      case 'forge':
        return this.piece('anvil') ? this.toForge(FORGE.axe.tiers[TIER.copper].cost) : this.toBuild('anvil');
      case 'string':
        return this.lying('string');
      case 'fish':
        return this.fish();
      case 'meal':
        if (kitchen.best) return null;
        return kitchen.hasFood ? { type: 'fire', at: kitchen.fire } : this.fish();
      case 'chef':
        return kitchen.hasFood ? { type: 'fire', at: kitchen.fire } : this.fish();
      case 'landmarks': {
        const id = this.home.explorer.missing[0];
        return id ? { type: 'place', id, at: LANDMARK_SPOTS[id] } : null;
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
      case 'restored': {
        const id = LANDMARK_IDS.find((l) => !this.home.repairs.isDone(l));
        return id ? this.ruin(id) : null;
      }
      case 'dock':
        return this.sourceOf(this.home.dock.left) ?? this.bring('dock', { type: 'dock', at: this.home.dock });
      case 'sail':
      case 'islets':
        return this.atSea() ?? { type: 'islet', at: this.home.boat.destination(isIslet) };
      case 'sailboat':
        return this.sourceOf(boatInfo('sailboat').cost) ?? { type: 'dock', at: this.home.dock };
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
      case 'sleep': {
        const bed = this.home.ownBed;
        return bed ? { type: 'piece', piece: bed } : null;
      }
      case 'meet': {
        const stranger = this.home.strangers.list[0];
        return stranger ? { type: 'person', id: stranger.id, at: stranger.body.position } : null;
      }
      case 'helper':
        return this.toHouse();
      case 'plant':
        if (stock.seeds) return this.toBuild('seed');
        return this.lying('seed') ?? this.tree();
      case 'bronze':
        return gear.pick < TIER.bronze
          ? this.better('pick')
          : this.toForge(FORGE.axe.tiers[TIER.bronze].cost);
      case 'iron':
        return this.mine('iron');
      case 'armor':
        return this.toForge(FORGE.armor.tiers[TIER.iron].cost);
      case 'blossom':
        return gear.axe < timberOf('blossomRound').tier ? this.better('axe') : this.abroad('blossom');
      case 'gold':
        return gear.pick < ROCKS.gold.tier ? this.better('pick') : this.abroad('gold');
      case 'gilded':
        return this.toForge(FORGE.pick.tiers[TIER.gold].cost);
      case 'crystal':
        return gear.pick < ROCKS.crystal.tier ? this.better('pick') : this.abroad('crystal');
      case 'frosted':
        return this.toForge(FORGE.pick.tiers[TIER.crystal].cost);
      case 'beach': {
        const { surprises } = this.home;
        return surprises.wreck && surprises.hasSalvage ? { type: 'wreck', at: surprises.wreck } : null;
      }
      case 'trade': {
        const { trader } = this.home.surprises;
        return trader.today ? { type: 'trader', at: trader.body.position } : null;
      }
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

  private bring(to: 'gate' | 'dock', landmark: Landmark): Landmark {
    this.step = { do: 'bring', to };
    return landmark;
  }
  /** What the anvil needs for something, and then the anvil. */
  private toForge(cost: Goods): Landmark | null {
    const source = this.sourceOf(cost);
    if (source) return source;
    this.step = { do: 'forge' };
    return this.piece('anvil');
  }

  /** What a ruin still needs, or the ruin itself when the player has all of it. */
  private ruin(id: LandmarkId): Landmark {
    const needed = this.sourceOf(this.home.repairs.needs(id));
    return needed ?? { type: 'place', id, at: LANDMARK_SPOTS[id] };
  }

  /** Where to find the first thing that is missing, or null when the player has it all. */
  private sourceOf(cost: Goods): Landmark | null {
    const { stock } = this.home.player;
    const missing = entries(stock.missing(cost));
    // Bars are made and not found, so what they are made of is shown instead.
    const goods = Object.fromEntries(missing.filter(([good]) => !isBar(good)));
    for (const [good, n] of missing) {
      this.step = { do: 'get', goods };
      const lying = this.lying(good);
      if (lying) return lying;
      if (good === 'wood') return this.tree();
      if (good === 'fish') return this.fish();
      if (isPart(good)) return { type: 'gate', gate: this.home.gate };
      if (isBar(good)) return this.smelting(good, n);
      if (ABROAD[good]) return this.abroad(good);
      return isRock(good) ? this.mine(good) : null;
    }
    return null;
  }
  /** Something of a far island: the boat, the island, and once there the thing itself. */
  private abroad(good: GoodId): Landmark | null {
    const isle = ABROAD[good];
    if (!isle) return null;
    const { hero, boat } = this.home;
    if (outerAt(hero.position) === isle && !boat.aboard)
      return this.lying(good) ?? (isRock(good) ? this.rock(good) : this.tree('blossom'));
    if (boat.id !== 'sailboat')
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
  private smelting(bar: BarId, bars: number): Landmark | null {
    const { pieces, hero, player } = this.home;
    const { stock } = player;
    const piece = pieces.nearest('furnace', hero.position);
    if (!piece) return this.toBuild('furnace');
    const { queue, out } = piece.furnace!;
    const coming =
      queue.filter((ore) => SMELT[ore].gives === bar).length + out.filter((b) => b === bar).length;
    if (coming >= bars) {
      this.step = { do: 'wait' };
      return { type: 'piece', piece };
    }
    const wanted = SMELT_ORDER.find((ore) => SMELT[ore].gives === bar)!;
    const { needs } = SMELT[wanted];
    const loads = entries(needs).map(([good, n]) => Math.floor(stock.limit(good) / n));
    const load = Math.min(bars - coming, ...loads);
    const all = Object.fromEntries(entries(needs).map(([good, n]) => [good, n * load]));
    if (stock.has(all) || (stock.has(needs) && distance(piece, hero.position) < AT_FURNACE)) {
      const isOpen = this.home.menu?.piece === piece;
      this.step = isOpen ? { do: 'smelt', bar } : { do: 'bring', to: 'furnace' };
      return { type: 'piece', piece };
    }
    return this.sourceOf(all);
  }

  /** Where to fish, and before that what the rod is made of. */
  private fish(): Landmark | null {
    const { player, fishing } = this.home;
    const at = fishing.next;
    return (player.rod ? null : this.sourceOf(ROD_COST)) ?? (at && { type: 'water', at });
  }
  private tree(gives: GoodId = 'wood'): Landmark | null {
    const { plants, hero } = this.home;
    const plant = plants.nearest(
      hero.position,
      (p) =>
        p.type === 'tree' &&
        p.index !== null &&
        timberOf(p.kind).gives === gives &&
        this.home.sameLand(p, hero.position) &&
        !HOME_RIVER.between(hero.position, p),
    );
    return plant?.type === 'tree' ? { type: 'plant', plant } : null;
  }
  /** What the next axe or pickaxe still needs, or the anvil. */
  private better(tool: 'axe' | 'pick'): Landmark | null {
    const next = Math.min(BEST_TIER, this.home.player.gear[tool] + 1) as Tier;
    return this.toForge(gearInfo(tool).tiers[next]?.cost ?? FLINT_PICK_COST);
  }
  /** A rock, or first the pickaxe that breaks it. */
  private mine(kind: RockKind): Landmark | null {
    return this.home.player.gear.pick < ROCKS[kind].tier ? this.better('pick') : this.rock(kind);
  }
  private rock(kind: RockKind): Landmark | null {
    const { plants, hero } = this.home;
    const wanted = (p: Plant) => p.type === 'rock' && p.kind === kind;
    const plant = plants.nearest(hero.position, (p) => wanted(p) && this.home.sameLand(p, hero.position));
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
