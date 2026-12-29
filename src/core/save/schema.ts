import * as z from 'zod/mini';
import { GOOD_IDS, PIECE_IDS, SKILL_IDS, type GoodId, type Goods, type Tier } from '../data';
import { newGame, type GameState } from '../game';
import type { Migrations } from './store';

/**
 * To change the save format: raise SAVE_VERSION, change the schema, and add a migration keyed by
 * the old version. Never edit a migration that has shipped.
 */
export const SAVE_VERSION = 2;

const count = z.int().check(z.nonnegative());
const amount = z.number().check(z.nonnegative());
const place = z.number().check(z.gte(-200), z.lte(200));
const tier = z.int().check(z.gte(0), z.lte(3)) as unknown as z.ZodMiniType<Tier>;
const good = z.enum(GOOD_IDS as [GoodId, ...GoodId[]]);
const goods = z.partialRecord(good, count) as z.ZodMiniType<Goods>;
const treeKind = z.enum(['pine', 'pineTall', 'round', 'block', 'cone']);

const settings = z.object({
  music: z.boolean(),
  sound: z.boolean(),
  haptics: z.boolean(),
  quality: z.enum(['auto', 'high', 'low']),
});

const player = z.object({
  stock: z.object({ pack: goods, chest: goods, chestLevel: count, seeds: count, gems: count }),
  gear: z.object({ axe: tier, pick: tier, sword: tier, armor: tier }),
  xp: z.record(z.enum(SKILL_IDS), amount),
  best: count,
  clock: amount,
  goals: z.object({ index: count, count, early: z.record(z.string(), count) }),
});

const home = z.object({
  felled: z.array(count),
  mined: z.array(count),
  planted: z.array(
    z.object({ x: place, z: place, kind: treeKind, size: amount, turn: z.number(), left: amount }),
  ),
  gate: goods,
  pieces: z.array(
    z.object({
      id: z.enum(PIECE_IDS),
      key: z.string(),
      x: place,
      z: place,
      turn: count,
      furnace: z.optional(
        z.object({ queue: z.array(z.enum(['ore', 'iron'])), left: amount, out: z.array(good) }),
      ),
    }),
  ),
  loose: z.array(z.object({ what: z.enum([...GOOD_IDS, 'seed']), x: place, z: place })),
  helpers: count,
  logsWaiting: amount,
});

const saveSchema = z.object({ settings, player, home });

export type Settings = z.infer<typeof settings>;
export type Quality = Settings['quality'];
export interface SaveData extends GameState {
  settings: Settings;
}

export const parseSave = (data: unknown): SaveData => saveSchema.parse(data);

export const defaultSave = (): SaveData => ({
  settings: { music: true, sound: true, haptics: true, quality: 'auto' },
  ...newGame(),
});

export const migrations: Migrations = {
  // Version 1 was the campfire demo. Its settings still make sense; the game itself is new.
  1: (data) => ({ ...newGame(), settings: (data as { settings: Settings }).settings }),
};
