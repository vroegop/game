import { CAMPFIRE, CELL, HELPER, pieceInfo, roleOf, worksAs, type PieceId } from '../data';
import { distance, type Vec2 } from '../math';
import { snap } from '../rules/grid';
import type { HomeSim } from './home';
import { START } from './island';
import { isBarn } from './livestock';
import { PLAYER, type Piece } from './pieces';
import { isOwn } from './plants';

/**
 * Makes an older home fit an island that has changed since: what now stands in the river or in the
 * camp is moved, or taken back for its full price, and no wild tree grows through a floor or a planted tree.
 */
export function settle(home: HomeSim): void {
  const { pieces, plants, player } = home;
  for (const plant of [...plants.list])
    if (plant.index !== null && plants.near.around(plant, 0.6).some((p) => p !== plant && isOwn(p)))
      plants.remove(plant);
  for (const piece of [...pieces.list]) {
    if (pieceInfo(piece.id).kind === 'hung') continue;
    if (!home.problemOnGround(piece.id, piece, piece)) continue;
    if (holdsSomething(piece)) moveClose(home, piece);
    else {
      pieces.remove(piece);
      player.stock.refund(pieceInfo(piece.id).cost);
    }
  }
}
/** What is in it would be lost with it. */
const holdsSomething = ({ id, furnace, loom, barn, suit, pot }: Piece): boolean =>
  worksAs(id, 'chest') || id === 'gearchest' || !!(furnace ?? loom ?? barn ?? suit ?? pot);
function moveClose(home: HomeSim, piece: Piece): void {
  for (let ring = 1; ring < 12; ring++)
    for (let i = -ring; i <= ring; i++)
      for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        const at = snap('thing', piece.x + i * CELL, piece.z + j * CELL, piece.turn);
        if (distance(at, START) < 2 || home.problemOnSite(piece.id, at, piece)) continue;
        const from = { x: piece.x, z: piece.z };
        home.pieces.move(piece, at);
        if (isBarn(piece)) home.pens.follow(piece, from);
        return;
      }
}

/**
 * For a home from before campfires. A house of the player that no campfire reaches gets one, and a helper
 * who lives far from the chest gets a chest, so that everything goes on as it was.
 */
export function settleCamps(home: HomeSim): void {
  const { pieces, camps } = home;
  for (const bed of pieces.homes)
    if (bed.owner === PLAYER && !camps.of(bed)) addClose(home, 'campfire', bed, CAMPFIRE.radius);
  if (!home.player.stock.hasChest) return;
  for (const helper of home.helpers) {
    const { bed } = helper;
    const chest = pieces.nearest('chest', bed);
    if (!chest || distance(chest, bed) >= HELPER.toChest) addClose(home, 'chest', bed, HELPER.toChest / 2);
  }
}
/** Puts something on the nearest open spot, without blocking a doorway. */
function addClose(home: HomeSim, id: PieceId, near: Vec2, most: number): void {
  const doors = home.pieces.list.filter((p) => roleOf(p.id) === 'door');
  const reach = Math.floor(most / CELL);
  const spots = [];
  for (let i = -reach; i <= reach; i++)
    for (let j = -reach; j <= reach; j++) spots.push(snap('thing', near.x + i * CELL, near.z + j * CELL, 0));
  const best = spots
    .filter((at) => distance(at, near) < most && doors.every((door) => distance(door, at) > 2.5))
    .sort((a, b) => distance(a, near) - distance(b, near))
    .find((at) => !(id === 'campfire' ? home.problemWith(id, at) : home.problemOnSite(id, at)));
  if (best) home.pieces.add({ id, ...best });
}
