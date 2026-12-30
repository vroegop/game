import { describe, expect, it } from 'vitest';
import { Goals } from '../rules/goals';
import { Stock } from '../rules/stock';
import { defaultSave, migrations, parseSave, SAVE_VERSION } from './schema';
import { SaveStore, type KeyValueStorage, type SaveOptions } from './store';

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const storage: KeyValueStorage = {
    get: (k) => Promise.resolve(map.get(k) ?? null),
    set: (k, v) => Promise.resolve(void map.set(k, v)),
  };
  return { map, storage };
}

interface V3 {
  gold: number;
  name: string;
}
const options = (storage: KeyValueStorage): SaveOptions<V3> => ({
  storage,
  key: 'save',
  version: 3,
  migrations: {
    1: (d) => ({ gold: (d as { coins: number }).coins }),
    2: (d) => ({ ...(d as { gold: number }), name: 'Hero' }),
  },
  parse: (d) => {
    const v = d as V3;
    if (typeof v.gold !== 'number' || typeof v.name !== 'string') throw new Error('bad');
    return v;
  },
  defaults: () => ({ gold: 0, name: 'New' }),
  now: () => 1000,
});

describe('SaveStore', () => {
  it('starts with defaults and reads back what it wrote', async () => {
    const { storage } = memory();
    const store = new SaveStore(options(storage));
    expect(await store.load()).toEqual({ data: { gold: 0, name: 'New' }, status: 'new', savedAt: null });
    await store.save({ gold: 5, name: 'Ada' });
    expect(await store.load()).toEqual({ data: { gold: 5, name: 'Ada' }, status: 'ok', savedAt: 1000 });
  });

  it('runs every migration in order', async () => {
    const { storage } = memory({ save: JSON.stringify({ version: 1, savedAt: 0, data: { coins: 9 } }) });
    expect(await new SaveStore(options(storage)).load()).toEqual({
      data: { gold: 9, name: 'Hero' },
      status: 'migrated',
      savedAt: 0,
    });
  });

  it.each(['{oops', 'null', '{"version":3,"savedAt":1,"data":{"gold":"lots"}}', '{"gold":1}'])(
    'keeps a copy of an unreadable save: %s',
    async (raw) => {
      const { storage, map } = memory({ save: raw });
      expect((await new SaveStore(options(storage)).load()).status).toBe('corrupt');
      expect(map.get('save.corrupt')).toBe(raw);
    },
  );

  it('never overwrites a save from a newer version', async () => {
    const raw = JSON.stringify({ version: 4, savedAt: 0, data: { gems: 1 } });
    const { storage, map } = memory({ save: raw });
    const store = new SaveStore(options(storage));
    expect((await store.load()).status).toBe('from-newer-version');
    await store.save({ gold: 0, name: 'x' });
    expect(map.get('save')).toBe(raw);
  });

  it('writes in order even when storage is slow, and recovers from a failed write', async () => {
    const written: string[] = [];
    let calls = 0;
    const storage: KeyValueStorage = {
      get: () => Promise.resolve(null),
      set: async (_, v) => {
        const call = calls++;
        await new Promise((r) => setTimeout(r, call === 0 ? 20 : 0));
        if (call === 1) throw new Error('disk full');
        written.push((JSON.parse(v) as { data: V3 }).data.name);
      },
    };
    const store = new SaveStore(options(storage));
    const writes = ['a', 'b', 'c'].map((name) => store.save({ gold: 0, name }));
    expect((await Promise.allSettled(writes)).map((w) => w.status)).toEqual([
      'fulfilled',
      'rejected',
      'fulfilled',
    ]);
    expect(written).toEqual(['a', 'c']);
  });

  it('refuses to start with a gap in the migrations', () => {
    expect(() => new SaveStore({ ...options(memory().storage), migrations: {} })).toThrow(/version 1/);
  });
});

describe('game save', () => {
  it('has valid defaults and a complete migration chain', () => {
    expect(parseSave(defaultSave())).toEqual(defaultSave());
    for (let v = 1; v < SAVE_VERSION; v++) expect(migrations[v]).toBeTypeOf('function');
  });

  it('rejects impossible values', () => {
    const save = defaultSave();
    save.player.stock.gems = -1;
    expect(() => parseSave(save)).toThrow();
  });
  it('keeps the settings of the campfire demo', async () => {
    const settings = { music: false, sound: true, haptics: false, quality: 'low' };
    const data = { settings, camp: { sparks: 9, bestCombo: 2 } };
    const { storage } = memory({ save: JSON.stringify({ version: 1, savedAt: 0, data }) });
    const store = new SaveStore({
      storage,
      key: 'save',
      version: SAVE_VERSION,
      migrations,
      parse: parseSave,
      defaults: defaultSave,
      now: () => 0,
    });
    const loaded = await store.load();
    expect(loaded.status).toBe('migrated');
    expect(loaded.data).toEqual({ ...defaultSave(), settings });
  });

  it('turns the shared storage of version 2 into room for everything the player had', () => {
    const { player, home, settings } = defaultSave();
    const old = {
      settings,
      home,
      player: {
        ...player,
        stock: { chestLevel: 2, pack: { wood: 5 }, chest: { wood: 45, stone: 10 }, seeds: 0, gems: 7 },
      },
    };
    const loaded = parseSave(migrations[2]!(old));
    expect(loaded.player.stock).toMatchObject({ hasChest: true, gems: 7, chest: { wood: 45, stone: 10 } });
    const now = new Stock(loaded.player.stock);
    expect([now.limit('wood'), now.limit('stone'), now.count('wood')]).toEqual([80, 40, 50]);
  });

  it('takes the sticks out of version 3, and keeps what the player reached', () => {
    const { player, home, settings } = defaultSave();
    const old = (index: number, gear: object, chest = false) => ({
      settings,
      home: { ...home, felled: [3], loose: [{ what: 'stick', x: 1, z: 1 }] },
      player: {
        ...player,
        gear: { ...player.gear, ...gear },
        stock: { ...player.stock, pack: { stick: 1, wood: 3 }, hasChest: chest },
        goals: { index, count: 0, early: {} },
      },
    });
    const latest = (data: unknown) => parseSave(migrations[5]!(migrations[4]!(migrations[3]!(data))));
    const goalOf = (data: unknown) => new Goals(latest(data).player.goals);
    const fresh = latest(old(0, {}));
    expect(fresh.player.stock.pack).toEqual({ wood: 3 });
    expect(fresh.home).toMatchObject({ felled: [], loose: [] });
    expect(goalOf(old(0, {})).current.id).toBe('flint');
    expect(goalOf(old(2, { axe: 1 })).current.id).toBe('pick');
    // Halfway: the house comes first now, and everything after it was done before.
    const goals = goalOf(old(9, { axe: 1, pick: 1 }, true));
    expect(goals.current.id).toBe('room');
    // Gate, wave 2, helper, furnace and anvil.
    const done = [8, 9, 10, 11, 13].map((before) => {
      goals.index = before - 1;
      goals.next();
      return goals.done;
    });
    expect(done).toEqual([true, false, false, true, false]);
    expect(goalOf(old(14, { axe: 2, pick: 2 }, true)).current.id).toBe('wave');
  });
});
