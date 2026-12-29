import * as z from 'zod/mini';
import type { Migrations } from './store';

/**
 * To change the save format: raise SAVE_VERSION, change the schema, and add a migration keyed by
 * the old version. Never edit a migration that has shipped.
 */
export const SAVE_VERSION = 1;

const settings = z.object({
  music: z.boolean(),
  sound: z.boolean(),
  haptics: z.boolean(),
  quality: z.enum(['auto', 'high', 'low']),
});

const saveSchema = z.object({
  settings,
  camp: z.object({
    sparks: z.int().check(z.nonnegative()),
    bestCombo: z.int().check(z.nonnegative()),
  }),
});

export type SaveData = z.infer<typeof saveSchema>;
export type Settings = z.infer<typeof settings>;
export type Quality = Settings['quality'];

export const parseSave = (data: unknown): SaveData => saveSchema.parse(data);

export const defaultSave = (): SaveData => ({
  settings: { music: true, sound: true, haptics: true, quality: 'auto' },
  camp: { sparks: 0, bestCombo: 0 },
});

export const migrations: Migrations = {};
