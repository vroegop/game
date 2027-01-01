import type { MinerId } from './deepMine';
import type { LivestockId } from './livestock';

/** Who can care for the animals of the player: helpers, and neighbours who live on the same isle. */
export type KeeperId = MinerId;

/** The animals that everyone likes best. They get more from those. */
const FOND: Record<KeeperId, LivestockId> = {
  fern: 'cow',
  bram: 'sheep',
  poppy: 'hen',
  torben: 'cow',
  wren: 'sheep',
  kiri: 'hen',
  idris: 'sheep',
  hana: 'sheep',
  moss: 'cow',
  nils: 'hen',
  runa: 'cow',
};
export const fondOf = (id: KeeperId): LivestockId => FOND[id];

export const KEEPER = {
  /** How likely an animal gives twice as much to somebody who likes that kind best. */
  fond: 0.25,
  /** Pieces of every crop that they leave in the chest, for cooking and for seeds. */
  spares: 6,
  /** They fill a trough when it is emptier than this. */
  refill: 0.5,
  /** Seconds between two rounds while the game is closed. */
  round: 300,
  /** Something that waits for so many seconds is done, also when nobody sees them walk there. */
  late: 60,
};
