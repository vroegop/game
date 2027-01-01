import type { ScreenDef } from '../core/screens';

/** Add a screen here, give it a UI in screens/ScreenLayer.tsx, and a world in render/worlds.ts if it is new. */
export const screenDefs = {
  title: { world: 'home' },
  home: { world: 'home' },
  dungeon: { world: 'dungeon' },
} as const satisfies Record<string, ScreenDef<string>>;

export type ScreenId = keyof typeof screenDefs;
export type WorldId = (typeof screenDefs)[ScreenId]['world'];
