import type { Theme } from '../core/dungeon/plan';

// What the player is told below the ground, by the kind of room.

/** As soon as somebody comes in: what a puzzle asks for. The first one of a dungeon also says how it works. */
export const PUZZLE_ASKS: Partial<Record<Theme, string>> = {
  racks: 'The plate needs a cask. Stand behind one, and strike when the plate shines',
  channel: 'A cask has to get onto every plate',
  glade: 'Walk up to the light, and carry it to the other flower',
  thicket: 'Both flowers at the door need a light. Thorns flee from it',
  hollow: 'Roots flee from light, and so does the bridge',
  chime: 'Strike the bells in the order of the windows, from left to right',
  cistern: 'The green bell moves the water. Then other ways are open',
  rose: 'Four windows, four bells, and water in between',
  prism: 'Strike a lens to turn it. Lead the sunlight to the crystal at the door',
  gallery: 'Sunlight melts amber. Make a way through, and lead it on to the crystal',
  shaft: 'One lens splits the light. Both crystals need some of it',
};
/** What Rattle says when nobody finds it. */
export const PUZZLE_HINTS: Partial<Record<Theme, string>> = {
  racks: 'Push or strike the cask along the arrows',
  channel: 'Push or strike the cask along the arrows',
  glade: 'Walk up to the flower where it waves',
  thicket: 'Walk up to the flower where it waves',
  hollow: 'Walk up to the flower where it waves',
  chime: 'Strike the bell where it waves',
  cistern: 'Strike the bell where it waves',
  rose: 'Strike the bell where it waves',
  prism: 'Turn the lens where it waves',
  gallery: 'Turn the lens where it waves',
  shaft: 'Turn the lens where it waves',
};
/** Who waits behind two doors, by the signs above them. */
export const CHOICES: Partial<Record<Theme, string>> = {
  racks: 'Guards behind the shield, archers behind the target',
  glade: 'Guards behind the shield, mages behind the book',
  chime: 'Guards behind the shield, archers behind the target',
  prism: 'Guards behind the shield, mages behind the book',
};
/** A puzzle that somebody solves again. */
export const SOLVED_AGAIN: Partial<Record<Theme, string>> = {
  racks: 'The plates gave you a little treasure',
  channel: 'The plates gave you a little treasure',
  chime: 'The bells gave you a little treasure',
  cistern: 'The bells gave you a little treasure',
  rose: 'The bells gave you a little treasure',
  prism: 'The sunlight gave you a little treasure',
  gallery: 'The sunlight gave you a little treasure',
  shaft: 'The sunlight gave you a little treasure',
};
/** The first time in a room where a fight is different. */
export const FIGHT_TIPS: Partial<Record<Theme, readonly [title: string, words: string]>> = {
  grove: ['It is dark here', 'Touch a bud. Its light stops everybody around it'],
  choir: ['Strike the large bell', 'Everybody stands still while it rings'],
  nave: ['Do you hear the drum?', 'It makes all others faster, until the drummer falls'],
  solar: ['Sunlight burns bones', 'Strike the large lens, and its light swings through them'],
};
/** What helps against a captain in its own hall, as long as the player did not beat it there. */
export const HALL_TIPS: Partial<Record<Theme, string>> = {
  heart: 'Touch a bud, and let it leap into the light. Then it sees nothing',
  scarab: 'Its coat of amber stops your blows. Strike a lens, and sunlight melts it',
  belfry: 'It makes copies. Only the real one has a shadow, and a bell ends them all',
};
