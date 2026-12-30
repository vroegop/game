import {
  CELL,
  entries,
  FLINT_PICK_COST,
  FORGE,
  FURNITURE,
  LANDMARK_IDS,
  PIECES,
  BAR_IDS,
  boatInfo,
  ISLE_IDS,
  isIslet,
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
  type PieceId,
  type PieceRole,
  type RockKind,
  type Tier,
} from '../data';
import type { HomeSim, Site } from './home';
import type { Vec2 } from '../math';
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
  | { type: 'place'; id: LandmarkId; at: Vec2 };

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

/** Works out where to go next for the pinned quest. */
export class Guide {
  private readonly home: HomeSim;
  constructor(home: HomeSim) {
    this.home = home;
  }

  /** The piece that the pinned quest asks for, to put first in the build menu. */
  wantedPiece(): PieceId | null {
    const { pieces, player } = this.home;
    const missing = (id: PieceId) => (pieces.list.some((p) => p.id === id) ? null : id);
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
    if (wood >= plan.woodLeft || (canGoOn && (plan.isNear(hero.position) || !stock.room('wood'))))
      return { type: 'plan', at: plan.at };
    return this.lying('wood') ?? this.tree();
  }

  /** Furniture that the player's house does not have yet, the cheapest first. */
  private wantedFurniture(): PieceId | null {
    const has = this.home.night.furniture;
    return FURNITURE.find((id) => !has.includes(id) && this.home.player.meets(pieceInfo(id).needs)) ?? null;
  }
  /** What a piece still needs. When it can be built, the player's own house is the place to be. */
  private toBuild(id: PieceId | null): Landmark | null {
    // A house gets its place first, and the wood comes later.
    return id && id !== 'house' ? this.sourceOf(PIECES[id].cost) : null;
  }

  landmark(): Landmark | null {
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
        return this.sourceOf(PIECES.chest.cost);
      case 'stone':
        return this.rock('stone');
      case 'gate':
        return this.sourceOf(gate.left) ?? { type: 'gate', gate };
      case 'wave2':
      case 'wave5':
      case 'wave10':
      case 'beyond':
        return { type: 'gate', gate };
      case 'smelt':
        return this.piece('furnace') ? this.smelting('bar') : this.toBuild('furnace');
      case 'forge':
        if (!this.piece('anvil')) return this.toBuild('anvil');
        return this.sourceOf(FORGE.axe.tiers[TIER.copper].cost) ?? this.piece('anvil');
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
        return this.sourceOf(this.home.dock.left) ?? { type: 'dock', at: this.home.dock };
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
        return this.sourceOf(PIECES.bed.cost);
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
        return stock.seeds ? null : (this.lying('seed') ?? this.tree());
      case 'bronze':
        return gear.pick < TIER.bronze
          ? this.better('pick')
          : (this.sourceOf(FORGE.axe.tiers[TIER.bronze].cost) ?? this.piece('anvil'));
      case 'iron':
        return this.mine('iron');
      case 'armor':
        return this.sourceOf(FORGE.armor.tiers[TIER.iron].cost) ?? this.piece('anvil');
      case 'blossom':
        return gear.axe < timberOf('blossomRound').tier ? this.better('axe') : this.abroad('blossom');
      case 'gold':
        return gear.pick < ROCKS.gold.tier ? this.better('pick') : this.abroad('gold');
      case 'gilded':
        return this.sourceOf(FORGE.pick.tiers[TIER.gold].cost) ?? this.piece('anvil');
      case 'crystal':
        return gear.pick < ROCKS.crystal.tier ? this.better('pick') : this.abroad('crystal');
      case 'frosted':
        return this.sourceOf(FORGE.pick.tiers[TIER.crystal].cost) ?? this.piece('anvil');
      case 'restyle':
        return this.toBuild('wallStone');
    }
  }

  /** What a ruin still needs, or the ruin itself when the player has all of it. */
  private ruin(id: LandmarkId): Landmark {
    const needed = this.sourceOf(this.home.repairs.needs(id));
    return needed ?? { type: 'place', id, at: LANDMARK_SPOTS[id] };
  }

  /** Where to find the first thing that is missing, or null when the player has it all. */
  private sourceOf(cost: Goods): Landmark | null {
    const { stock } = this.home.player;
    for (const [good, n] of entries(cost)) {
      if (stock.count(good) >= n) continue;
      const lying = this.lying(good);
      if (lying) return lying;
      if (good === 'wood') return this.tree();
      if (good === 'fish') return this.fish();
      if (isBar(good)) return this.smelting(good);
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
  private smelting(bar: BarId): Landmark | null {
    const { pieces, hero, player } = this.home;
    const furnace = pieces.nearest('furnace', hero.position);
    if (!furnace) return null;
    const { needs } = SMELT[SMELT_ORDER.find((ore) => SMELT[ore].gives === bar)!];
    if (furnace.furnace?.queue.length || player.stock.has(needs)) return { type: 'piece', piece: furnace };
    return this.sourceOf(needs);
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
    return this.sourceOf(gearInfo(tool).tiers[next]?.cost ?? FLINT_PICK_COST) ?? this.piece('anvil');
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
    return loose && { type: 'loose', loose };
  }
  private piece(id: PieceId): Landmark | null {
    const piece = this.home.pieces.nearest(id, this.home.hero.position);
    return piece && { type: 'piece', piece };
  }
}
