interface HelperInfo {
  name: string;
  /** Where the player finds them, until they have a home. Nobody new can be found without a camp. */
  camp?: { x: number; z: number };
  /** What they say before the player promises anything. */
  hello?: string;
  /** Instead, when a house with a spare bed is ready. */
  sees?: string;
  /** While the player still has to build. */
  waits?: string;
}
/** Everyone who can come to live with the player. The order numbers their beds, so new ones go last. */
export const HELPERS = {
  fern: {
    name: 'Fern',
    camp: { x: -4, z: -35 },
    hello:
      'Oh, a visitor! I am Fern. I know every tree here, but the nights are cold without a roof. Would you build me a house with a bed? Then I will fetch things for you, and help you rebuild.',
    sees: 'Oh, a visitor! I am Fern. The nights are cold here without a roof. You have a house with a bed that nobody sleeps in. Could I live there? Then I will fetch things for you, and help you rebuild.',
    waits: 'I packed my things already. I will come as soon as there is a house for me.',
  },
  bram: { name: 'Bram' },
} as const satisfies Record<string, HelperInfo>;
export type HelperId = keyof typeof HELPERS;
export const HELPER_IDS = Object.keys(HELPERS) as HelperId[];
export const helperInfo = (id: HelperId): HelperInfo => HELPERS[id];

/** Helpers never fell a tree or break a rock where the player sees it: only the player changes the world. */
export const HELPER = {
  speed: 2.5,
  /** Homes from before campfires get a chest when the bed of a helper is further than this from one. */
  toChest: 32,
  /** They stop and turn to the player from this close, and from this close the player can ask something. */
  notices: 5,
  asks: 2.7,
  /** Paces between the campfire and where they wait, so that nobody is in the way of the fire. */
  porch: [4.8, 7],
  /** And from anything that has a menu or a button of its own. */
  clear: 3.9,
  /** How far they stroll from there. */
  strolls: 3,
  /** Seconds that they walk away while the player follows them. */
  leaves: 14,
} as const;
