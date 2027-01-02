import type { Theme } from '../core/dungeon/plan';

// What the player is told below the ground, by the kind of room.

/** As soon as somebody comes in: what a puzzle asks for. The first one of a dungeon also says how it works. */
export const PUZZLE_ASKS: Partial<Record<Theme, string>> = {
  racks: 'The plate needs a cask. Stand behind one, and strike when the plate shines',
  channel: 'A cask has to get onto every plate',
  glade: 'Walk up to the light, and carry it to the other flower',
  thicket: 'Both flowers at the door need a light. Thorns flee from it',
  hollow: 'Roots flee from light, and so does the bridge',
};
/** What Rattle says when nobody finds it. */
export const PUZZLE_HINTS: Partial<Record<Theme, string>> = {
  racks: 'Push or strike the cask along the arrows',
  channel: 'Push or strike the cask along the arrows',
  glade: 'Walk up to the flower where it waves',
  thicket: 'Walk up to the flower where it waves',
  hollow: 'Walk up to the flower where it waves',
};
/** Who waits behind two doors, by the signs above them. */
export const CHOICES: Partial<Record<Theme, string>> = {
  racks: 'Guards behind the shield, archers behind the target',
  glade: 'Guards behind the shield, mages behind the book',
};
/** A puzzle that somebody solves again. */
export const SOLVED_AGAIN: Partial<Record<Theme, string>> = {
  racks: 'The plates gave you a little treasure',
  channel: 'The plates gave you a little treasure',
};
/** The first time in a room where a fight is different. */
export const FIGHT_TIPS: Partial<Record<Theme, readonly [title: string, words: string]>> = {
  grove: ['It is dark here', 'Touch a bud. Its light stops everybody around it'],
};
/** What helps against a captain in its own hall, as long as the player did not beat it there. */
export const HALL_TIPS: Partial<Record<Theme, string>> = {
  heart: 'Touch a bud, and let it leap into the light. Then it sees nothing',
};
