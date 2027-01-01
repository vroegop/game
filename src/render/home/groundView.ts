import {
  DUNGEON_IDS,
  dungeonAt,
  pieceInfo,
  roleOf,
  WAYSTONE_IDS,
  waystoneAt,
  type RegionId,
} from '../../core/data';
import { doorstepOf, rubbleAt } from '../../core/home/dungeons';
import { CAMP, HOME_RIVER } from '../../core/home/island';
import { FIRES, footprint, regionAt } from '../../core/home/layout';
import { PAVED, SQUARE, VILLAGE_BEDS, VILLAGE_ROADS, villageObstacles } from '../../core/home/villageLayout';
import type { Vec2 } from '../../core/math';
import { hollowAt } from './hollows';
import type { Wear } from '../engine/land';
import type { Stage, View } from '../engine/stage';

/** Where people walk to from the fire, so a path wears in. */
const VISITED = ['chest', 'greatchest', 'gearchest', 'furnace', 'greatfurnace', 'anvil'];

/** Snow and sand cover most of the bare earth. */
export const PALE: readonly RegionId[] = ['frost', 'glacier', 'golden', 'dunes'];

/**
 * The ground tells what happens on it: bare earth around fires and inside houses, paths between them, and
 * darker grass beneath trees and beside walls.
 */
export class GroundView implements View {
  private readonly stage: Stage;
  private readonly wear: Wear;
  private version = -1;
  private fenced = -1;
  private plants = -1;
  private open = '';

  constructor(stage: Stage, wear: Wear) {
    this.stage = stage;
    this.wear = wear;
  }

  /** Whether the ground opened or closed somewhere. */
  private dug(): boolean {
    const { plants } = this.stage.game.home;
    if (plants.version === this.plants) return false;
    this.plants = plants.version;
    const open = plants.deposits.map(({ x, z, loads }) => (loads > 0 ? `${x},${z}` : '')).join(' ');
    if (open === this.open) return false;
    this.open = open;
    return true;
  }
  /** What stays the same, whatever the player builds. */
  private paint(isEmpty: boolean): void {
    const { stage, wear } = this;
    const { plants } = stage.game.home;
    if (!isEmpty) wear.clear();
    for (const rock of plants.deposits) {
      wear.dig(rock, rock.r * 1.7, PALE.includes(regionAt(rock.x, rock.z)) ? 0.45 : 1);
      const hollow = hollowAt(rock);
      if (hollow) wear.open(rock, rock.r * 1.3, hollow);
    }
    for (const { x, z, size, type } of plants.list)
      wear.shade({ x, z }, type === 'rock' ? 1.7 * size : 2 * size, type === 'rock' ? 0.9 : 0.75);
    for (const thing of plants.scenery) for (const c of footprint(thing)) wear.shade(c, c.r + 1.3, 1);
    for (const site of plants.sites) {
      const amount = PALE.includes(regionAt(site.x, site.z)) ? 0.45 : 0.9;
      for (const round of site.earth) wear.dig(round, round.r, amount);
    }
    for (const fire of FIRES) wear.dig(fire, 2.7, 1);
    // Nothing grows before the old crypts.
    for (const id of DUNGEON_IDS) {
      wear.dig(dungeonAt(id), 3, 0.9);
      wear.dig(rubbleAt(id), 2.5, 0.95);
    }
    for (const id of WAYSTONE_IDS) wear.dig(waystoneAt(id), 2.4, 0.9);
    // People danced around the Great Fires once.
    for (const fire of stage.game.home.greatFires.list) wear.dig(fire, 6.2, 0.95);
    // The village: bare earth under the square and the fields, roads, and shade beside everything.
    wear.dig(SQUARE, PAVED + 1, 1);
    for (const { half, line } of VILLAGE_ROADS)
      line.slice(1).forEach((to, i) => wear.path(line[i]!, to, half, 0.95));
    for (const bed of VILLAGE_BEDS) wear.dig(bed, 1.6, 0.8);
    for (const at of villageObstacles(0)) wear.shade(at, at.r + 1, 0.7);
    // The one below the first camp has a path to it, as its cellar.
    const cellar = doorstepOf('cellar');
    if (!HOME_RIVER.between(CAMP, cellar)) wear.path(CAMP, cellar, 0.75, 0.7);
    wear.keep();
  }

  update(): void {
    const { pieces, camps, pens } = this.stage.game.home;
    const { left, right, top, bottom } = this.stage.close ?? this.stage.ground;
    const moved = this.wear.follow((left + right) / 2, (top + bottom) / 2);
    const isDug = this.dug();
    if (moved || isDug) this.paint(moved);
    else if (pieces.version === this.version && pens.version === this.fenced) return;
    this.version = pieces.version;
    this.fenced = pens.version;
    const { wear } = this;
    wear.reset();
    for (const room of pieces.rooms) for (const [x, z] of room.squares) wear.dig({ x, z }, 1.7, 1);
    for (const piece of pieces.list) {
      const { kind } = pieceInfo(piece.id);
      if (kind === 'floor' || kind === 'hung') continue;
      if (piece.id === 'campfire') wear.dig(piece, 2.7, 1);
      else if (piece.id === 'field') wear.dig(piece, 1.5, 0.85);
      else if (kind === 'edge') {
        const [dx, dz] = piece.turn % 2 ? [0, 1] : [1, 0];
        const end = (k: number): Vec2 => ({ x: piece.x + dx * k, z: piece.z + dz * k });
        if (roleOf(piece.id)) wear.shadeAlong(end(-1), end(1), 0.95, 0.9);
      } else wear.shade(piece, 1.4, 0.8);
      if (roleOf(piece.id) !== 'door' && !VISITED.includes(piece.id)) continue;
      const camp = camps.of(piece);
      if (!camp || HOME_RIVER.between(camp, piece)) continue;
      wear.dig(piece, 1.5, 0.8);
      wear.path(camp, piece, 0.8, 0.75);
    }
    for (const barn of pieces.barns) {
      const gate = pens.of(barn)?.gate;
      const camp = camps.of(barn);
      if (!gate) continue;
      wear.dig(gate, 1.3, 0.8);
      const before = { x: gate.x + gate.out.x * 1.6, z: gate.z + gate.out.z * 1.6 };
      wear.path(gate, before, 0.7, 0.75);
      if (camp && !HOME_RIVER.between(camp, before)) wear.path(before, camp, 0.7, 0.6);
    }
    wear.done();
  }
}
