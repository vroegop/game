import {
  entries,
  FORGE,
  PIECES,
  ROCKS,
  SMELT,
  SMELT_ORDER,
  type GoodId,
  type Goods,
  type LooseId,
  type PieceId,
  type RockKind,
} from '../data';
import type { Gate, HomeSim } from './home';
import type { Loose } from './loose';
import type { Piece } from './pieces';
import type { Rock, Tree } from './plants';

/** Something in the world that the arrow can point at. */
export type Landmark =
  | { type: 'plant'; plant: Tree | Rock }
  | { type: 'loose'; loose: Loose }
  | { type: 'piece'; piece: Piece }
  | { type: 'gate'; gate: Gate };

const isRock = (good: GoodId): good is RockKind => good in ROCKS;

/** Works out where to go next for the current goal. */
export class Guide {
  private readonly home: HomeSim;
  constructor(home: HomeSim) {
    this.home = home;
  }

  /** The piece that the current goal asks for, to put first in the build menu. */
  wantedPiece(): PieceId | null {
    const { goals } = this.home.player;
    switch (goals.current.id) {
      case 'chest':
      case 'furnace':
      case 'anvil':
        return goals.current.id;
      case 'room': {
        const { walls } = this.home.pieces;
        const enough = walls.filter((w) => w.id === 'wall').length >= 5;
        return enough && !walls.some((w) => w.id === 'door') ? 'door' : 'wall';
      }
      case 'helper':
        return 'bed';
      case 'plant':
        return 'seed';
      default:
        return null;
    }
  }

  landmark(): Landmark | null {
    const { player, gate } = this.home;
    const { stock, gear } = player;
    if (stock.packFull && stock.chestLevel) return this.piece('chest');
    switch (player.goals.current.id) {
      case 'axe':
      case 'pick':
        return !stock.count('stick')
          ? this.lying('stick')
          : !stock.count('flint')
            ? this.lying('flint')
            : null;
      case 'tree':
        return this.tree();
      case 'chest':
        return this.sourceOf(PIECES.chest.cost);
      case 'stone':
        return this.rock('stone');
      case 'gate':
        return this.sourceOf(gate.left) ?? { type: 'gate', gate };
      case 'wave':
        return { type: 'gate', gate };
      case 'furnace':
        return this.sourceOf(PIECES.furnace.cost);
      case 'bar':
        return this.smelting('bar');
      case 'anvil':
        return this.sourceOf(PIECES.anvil.cost);
      case 'forge':
        return this.sourceOf(FORGE.axe.cost[2]) ?? this.piece('anvil');
      case 'room':
        return this.sourceOf(PIECES.wall.cost);
      case 'helper':
        return this.sourceOf(PIECES.bed.cost);
      case 'plant':
        return stock.seeds ? null : (this.lying('seed') ?? this.tree());
      case 'iron':
        return gear.pick >= ROCKS.iron.tier
          ? this.rock('iron')
          : (this.sourceOf(FORGE.pick.cost[2]) ?? this.piece('anvil'));
      case 'armor':
        return this.sourceOf(FORGE.armor.cost[3]) ?? this.piece('anvil');
    }
  }

  /** Where to find the first thing that is missing, or null when the player has it all. */
  private sourceOf(cost: Goods): Landmark | null {
    const { stock } = this.home.player;
    for (const [good, n] of entries(cost)) {
      if (stock.count(good) >= n) continue;
      const lying = this.lying(good);
      if (lying) return lying;
      if (good === 'wood') return this.tree();
      if (good === 'bar' || good === 'ironbar') return this.smelting(good);
      return isRock(good) ? this.rock(good) : null;
    }
    return null;
  }
  private smelting(bar: 'bar' | 'ironbar'): Landmark | null {
    const { pieces, hero, player } = this.home;
    const furnace = pieces.nearest('furnace', hero.position);
    if (!furnace) return null;
    const { needs } = SMELT[SMELT_ORDER.find((ore) => SMELT[ore].gives === bar)!];
    if (furnace.furnace?.queue.length || player.stock.has(needs)) return { type: 'piece', piece: furnace };
    return this.sourceOf(needs);
  }

  private tree(): Landmark | null {
    const { plants, hero } = this.home;
    const plant = plants.nearest(hero.position, (p) => p.type === 'tree' && p.index !== null);
    return plant?.type === 'tree' ? { type: 'plant', plant } : null;
  }
  private rock(kind: RockKind): Landmark | null {
    const { plants, hero } = this.home;
    const plant = plants.nearest(hero.position, (p) => p.type === 'rock' && p.kind === kind);
    return plant?.type === 'rock' ? { type: 'plant', plant } : null;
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
