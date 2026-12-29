import type { ScreenDef } from '../core/screens';

/** Add a screen here, give it a UI in screens/index.tsx, and a world in render/worlds.tsx if it is new. */
export const screenDefs = {
  title: { world: 'camp' },
  camp: { world: 'camp', back: 'title' },
} as const satisfies Record<string, ScreenDef<string>>;

export type ScreenId = keyof typeof screenDefs;
export type WorldId = (typeof screenDefs)[ScreenId]['world'];
