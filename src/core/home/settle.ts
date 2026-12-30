import { CELL, pieceInfo } from '../data';
import { distance } from '../math';
import { snap } from '../rules/grid';
import type { HomeSim } from './home';
import { START } from './island';
import type { Piece } from './pieces';
import { isOwn } from './plants';

/**
 * Makes an older home fit an island that has changed since: what now stands in the river or in the
 * camp is moved, or taken back for its full price, and no wild tree grows through a floor or a planted tree.
 */
export function settle(home: HomeSim): void {
  const { pieces, plants, player } = home;
  for (const plant of [...plants.list])
    if (
      plant.index !== null &&
      (pieces.list.some((p) => distance(p, plant) < plant.r + 0.8) ||
        plants.near.around(plant, 0.6).some((p) => p !== plant && isOwn(p)))
    )
      plants.remove(plant);
  for (const piece of [...pieces.list]) {
    if (!home.problemWith(piece.id, piece, piece)) continue;
    if (piece.id === 'chest' || piece.furnace) moveClose(home, piece);
    else {
      pieces.remove(piece);
      player.stock.refund(pieceInfo(piece.id).cost);
    }
  }
}
function moveClose(home: HomeSim, piece: Piece): void {
  for (let ring = 1; ring < 12; ring++)
    for (let i = -ring; i <= ring; i++)
      for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        const at = snap('thing', piece.x + i * CELL, piece.z + j * CELL, piece.turn);
        if (distance(at, START) < 2 || home.problemWith(piece.id, at, piece)) continue;
        home.pieces.move(piece, at);
        return;
      }
}
