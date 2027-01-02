import { describe, expect, it } from 'vitest';
import { ENTRY_IDS, GREAT_FIRES, itemInfo, TIER, WORLD, type QuestId } from '../data';
import { Game } from '../game';
import { CHART_CELLS } from '../home/explore';
import { newHelper } from '../home/helpers';
import { CAMP } from '../home/island';
import type { PlayerState } from '../player';
import { Rng } from '../rng';
import { wearing } from '../rules/items';
import { Quests } from '../rules/quests';
import { levelOf } from '../rules/skills';
import { Stock } from '../rules/stock';
import { defaultSave, migrations, parseSave, SAVE_VERSION, type SaveData } from './schema';
import { SaveStore, type KeyValueStorage, type SaveOptions } from './store';

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const storage: KeyValueStorage = {
    get: (k) => Promise.resolve(map.get(k) ?? null),
    set: (k, v) => Promise.resolve(void map.set(k, v)),
  };
  return { map, storage };
}

const NO_GEAR = { axe: 0, pick: 0, hoe: 0, sword: 0, armor: 0 };
/** Runs all migrations from a version on. */
const fromVersion = (version: number, old: unknown) => {
  // Every save from before version 44 had these, whatever else a test puts in it.
  const { player } = old as { player: object };
  let data: unknown = { ...(old as object), player: { gear: { ...NO_GEAR }, ...player } };
  for (; version < SAVE_VERSION; version++) data = migrations[version]!(data);
  return parseSave(data);
};

/** A new save as it was before version 44, when the player had tiers instead of items. */
function beforeItems() {
  const { player, home, settings } = defaultSave();
  const gear: Record<string, number> = { ...NO_GEAR };
  const old = { ...player, items: undefined, gear, rod: 0 };
  delete old.items;
  return { settings, home, player: old };
}
const wornBy = ({ items }: PlayerState) =>
  Object.fromEntries(Object.entries(items.worn).map(([slot, { id }]) => [slot, itemInfo(id).tier]));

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
  it('writes a backup that another device can go on with, and keeps what was there', async () => {
    const here = new SaveStore(options(memory().storage));
    const file = here.write({ gold: 7, name: 'Ada' });
    const { storage, map } = memory();
    const there = new SaveStore(options(storage));
    await there.save({ gold: 1, name: 'Bo' });
    expect(there.read(file)).toEqual({ data: { gold: 7, name: 'Ada' }, status: 'ok', savedAt: 1000 });
    const old = map.get('save');
    await there.replace(file);
    // Until the game starts again it still has the old state, which may not be written over the new one.
    await there.save({ gold: 1, name: 'Bo' });
    expect(map.get('save')).toBe(file);
    expect(map.get('save.before')).toBe(old);
  });
  it('tells a broken backup from one of a newer version, and changes nothing', async () => {
    const { storage, map } = memory();
    const store = new SaveStore(options(storage));
    await store.save({ gold: 1, name: 'Bo' });
    expect(store.read('a photo').status).toBe('corrupt');
    expect(store.read(JSON.stringify({ version: 9, savedAt: 1, data: {} })).status).toBe(
      'from-newer-version',
    );
    await store.save({ gold: 2, name: 'Bo' });
    expect(map.get('save')).toContain('"gold":2');
  });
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
    expect(loaded.data).toEqual({
      ...defaultSave(),
      settings: { ...defaultSave().settings, music: 0, sound: 7, haptics: false, quality: 'low' },
    });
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
    const loaded = parseSave(
      migrations[61]!(migrations[54]!(migrations[43]!(migrations[26]!(migrations[2]!(old))))),
    );
    expect(loaded.player.stock).toMatchObject({ hasChest: true, gems: 7, chest: { wood: 50, stone: 10 } });
    const now = new Stock(loaded.player.stock);
    expect([now.limit('wood'), now.limit('stone'), now.count('wood')]).toEqual([80, 40, 50]);
  });

  it('takes the sticks out of version 3, and keeps what the player reached', () => {
    const { player, home, settings } = beforeItems();
    const old = (index: number, gear: object, more: object = {}) => ({
      settings,
      home: {
        ...home,
        helpers: 0,
        logsWaiting: 0,
        brought: 0,
        felled: [3],
        loose: [{ what: 'stick', x: 1, z: 1 }],
      },
      player: {
        ...player,
        best: 0,
        gear: { ...player.gear, ...gear },
        stock: { ...player.stock, pack: { stick: 1, wood: 3 }, hasChest: false },
        goals: { index, count: 0, early: {} },
        ...more,
      },
    });
    const latest = (data: unknown) => fromVersion(3, data);
    const questsOf = (data: unknown) => new Quests(latest(data).player.quests);
    const fresh = latest(old(0, {}));
    expect(fresh.player.stock.pack).toEqual({ wood: 3 });
    expect(fresh.home).toMatchObject({ felled: [], loose: [] });
    expect(questsOf(old(0, {})).pinned).toBe('flint');
    expect(questsOf(old(2, { axe: 1 })).pinned).toBe('pick');

    // Halfway: the house comes first now. The furnace counts when its turn comes.
    const halfway = questsOf(
      old(9, { axe: 1, pick: 1 }, { best: 2, stock: { ...player.stock, hasChest: true } }),
    );
    expect(halfway.pinned).toBe('room');
    for (const id of ['room', 'bed', 'sleep'] as const) halfway.finish(id);
    expect(halfway.open).toContain('rubble');

    const far = questsOf(old(14, { axe: 2, pick: 2 }, { best: 4 }));
    expect(far.isDone('forge')).toBe(true);
    expect(far.open).toEqual(expect.arrayContaining(['meet', 'furnish', 'bronze', 'dungeon1']));
  });

  it('moves a home from the small island of version 8 to the large one', () => {
    const { player, home, settings } = defaultSave();
    const small: Partial<typeof home> = { ...home, felled: [1, 2], mined: [4] };
    delete small.map;
    const now = parseSave(migrations[37]!(migrations[8]!({ player, settings, home: small })));
    expect(now.home).toMatchObject({ felled: [], mined: [], map: { seen: '', found: [], regions: [] } });
    expect(now.home.pieces).toEqual(home.pieces);
  });

  it('gives the helpers of version 10 a name, and nothing to do yet', () => {
    const { player, home, settings } = defaultSave();
    const old = { player, settings, home: { ...home, helpers: 2, logsWaiting: 2.5, brought: 7 } };
    const now = fromVersion(10, old);
    expect(now.home.helpers).toEqual([newHelper('fern'), newHelper('bram')]);
    expect(now.home).not.toHaveProperty('brought');
    expect(now.home).not.toHaveProperty('logsWaiting');
  });

  it('puts what the helpers of version 58 had ready in the chest', () => {
    const { player, home, settings } = defaultSave();
    const ready = { wood: 3.7, ore: 0.9 };
    const now = fromVersion(58, {
      settings,
      player: { ...player, stock: { ...player.stock, hasChest: true, chest: { wood: 5 } } },
      home: { ...home, brought: { wood: 7 }, helpers: [{ id: 'fern', duties: ['wood'], ready }] },
    });
    expect(now.player.stock.chest).toEqual({ wood: 8 });
    expect(now.home.helpers).toEqual([newHelper('fern')]);
  });

  it('lets landmarks that were found before version 12 be repaired', () => {
    const { player, home, settings } = defaultSave();
    const old: Partial<typeof home> = { ...home, map: { ...home.map, found: ['mill'] } };
    delete old.repairs;
    const now = parseSave(migrations[11]!({ player, settings, home: old }));
    expect(now.home.repairs).toEqual({});
    expect(now.player.quests.counts['found:mill']).toBe(1);
  });

  it('keeps the helpers of version 13, and lets everyone else go and find Fern', () => {
    const { player, home, settings } = defaultSave();
    const done = ['flint', 'tree', 'pick', 'stone', 'chest', 'room', 'bed', 'sleep'];
    const old = (helpers: number, more: string[]) => ({
      settings,
      home: {
        ...home,
        promised: undefined,
        helpers: Array.from({ length: helpers }, () => ({ duties: ['wood'], ready: {} })),
      },
      player: {
        ...player,
        quests: {
          counts: { helper: helpers },
          done: [...done, ...more],
          pinned: helpers ? 'helper2' : 'helper',
        },
      },
    });
    const without = fromVersion(13, old(0, []));
    expect(new Quests(without.player.quests).pinned).toBe('meet');
    const one = fromVersion(13, old(1, ['helper']));
    expect(one.home.helpers).toMatchObject([{ id: 'fern' }]);
    expect(new Quests(one.player.quests).pinned).toBe('smelt');
    const both = fromVersion(13, old(2, ['helper', 'helper2']));
    expect(both.home.helpers.map(({ id }) => id)).toEqual(['fern', 'bram']);
    expect(both.home.promised).toEqual([]);
  });

  it('puts the raft, the islets and the map of version 12 in one large world', () => {
    const { player, home, settings } = defaultSave();
    const old = {
      ...home,
      raft: true,
      islets: { copper: { round: 2, felled: [], mined: [1], known: true } },
    } as Record<string, unknown>;
    for (const key of ['boat', 'hero', 'outer']) delete old[key];
    // One clear square: the one with the camp in it, of the 50 by 50 that there were.
    const [column, row] = [21, 28];
    const digits = Array.from({ length: 625 }, () => '0');
    digits[(row * 50 + column) >> 2] = (1 << ((row * 50 + column) & 3)).toString(16);
    old.map = { ...home.map, seen: digits.join('') };

    const now = fromVersion(12, { player, settings, home: old });
    expect(now.home.boat?.id).toBe('raft');
    expect(now.home.outer.copper).toMatchObject({ round: 2, mined: [1], known: true });
    expect(now.home.hero).toBeNull();
    const seen = [...now.home.map.seen].flatMap((d) =>
      [0, 1, 2, 3].map((bit) => (parseInt(d, 16) >> bit) & 1),
    );
    expect(seen).toHaveLength(CHART_CELLS ** 2);
    expect(seen.indexOf(1)).toBe((row + 26 + 45) * CHART_CELLS + column + 30 + 39);
    expect(seen.filter(Boolean)).toHaveLength(1);
  });

  it('gives homes from before the islands grew quick moves, and nothing moves on their map', () => {
    const { player, home, settings } = defaultSave();
    const old: Partial<typeof home> = { ...home };
    delete old.quickMoves;
    const seen = new Uint8Array(110 ** 2);
    // The square with the camp in it, where the map started 410 paces west and 438 north of the middle.
    const camp = Math.floor((CAMP.z + 438) / 8) * 110 + Math.floor((CAMP.x + 410) / 8);
    seen[camp] = 1;
    const digits = Array.from({ length: seen.length / 4 }, (_, i) =>
      [0, 1, 2, 3].reduce((all, bit) => all + (seen[i * 4 + bit]! << bit), 0).toString(16),
    );
    const map = { seen: digits.join(''), found: ['mill'], regions: ['vale'] };
    const now = fromVersion(37, { player, settings, home: { ...old, map, felled: [3, 2400] } });
    expect(now.home).toMatchObject({
      quickMoves: { moves: 0, left: 0 },
      map: { found: ['mill'], stones: [], regions: ['vale'] },
      felled: [3, 2400],
    });
    const squares = [...now.home.map.seen].flatMap((d) =>
      [0, 1, 2, 3].map((bit) => (parseInt(d, 16) >> bit) & 1),
    );
    const { x, z, cell } = WORLD;
    expect(squares.indexOf(1)).toBe(
      Math.floor((CAMP.z - z) / cell) * CHART_CELLS + Math.floor((CAMP.x - x) / cell),
    );
    expect(squares.filter(Boolean)).toHaveLength(1);
  });

  it('keeps the tools of version 18, where iron came right after copper', () => {
    const { player, home, settings } = beforeItems();
    const old = (gear: object, pinned = 'iron') => {
      const done = ['flint', 'tree', 'pick', 'stone', 'room', 'bed', 'chest', 'sleep', 'smelt', 'forge'];
      // Who knows farming gets no new quest from version 29.
      const quests = { counts: { forge: 1 }, done: [...done, 'hoe', 'field', 'carrots'], pinned };
      const stock = { ...player.stock, chest: { iron: 7, ironbar: 4 } };
      return fromVersion(18, { settings, home, player: { ...player, stock, gear, quests } }).player;
    };
    const smith = old({ axe: 2, pick: 3, hoe: 0, sword: 4, armor: 5 });
    expect(smith.items).toEqual(wearing({ axe: 2, pick: 4, sword: 5, suit: 6 }));
    expect(smith.stock.chest).toEqual({ iron: 7, ironbar: 4 });
    expect(smith.quests).toMatchObject({ pinned: 'iron', counts: { 'forge:bronze': 1 } });
    expect(new Quests(smith.quests).pinned).toBe('iron');
    // With a copper pickaxe bronze comes first now.
    const beginner = old({ axe: 2, pick: 2, hoe: 0, sword: 0, armor: 0 });
    expect(wornBy(beginner)).toEqual({ axe: 2, pick: 2 });
    expect(new Quests(beginner.quests).pinned).toBe('bronze');
  });

  it('keeps everything of version 16, and has room for the best tools and new walls', () => {
    const old = beforeItems();
    Object.assign(old.player.gear, { axe: 3, armor: 3 });
    old.player.xp.mining = 900;
    const now = defaultSave();
    // Bronze came between copper and iron since.
    now.player.items = wearing({ axe: 4, suit: 4 });
    now.player.quests.counts = { armor: 5 };
    now.home.knownPieces = null;
    now.player.quests.free = now.player.quests.done.includes('forge');
    // Levels take more XP since, so the same level is a higher number.
    now.player.xp.mining = 1479;
    // And iron takes a level at every step since, which they have.
    Object.assign(now.player.xp, { smelting: 4808, smithing: 8552, carrying: 1039 });
    expect(fromVersion(16, structuredClone(old))).toEqual(now);
    now.player.items = wearing({ axe: 6, suit: 5 });
    now.player.stock.chest = { gold: 3, crystal: 2 };
    now.home.pieces = [{ id: 'wallIce', key: 'e1,0', x: 1, z: 0, turn: 0 }];
    expect(parseSave(now)).toEqual(now);
  });
  it('gives saves of version 35 the levels for the metals that they use already', () => {
    const { player, home, settings } = beforeItems();
    const xp: Partial<typeof player.xp> = { ...player.xp };
    delete xp.smelting;
    const of = (gear: object, chest: object = {}, more: object = {}) => {
      const old = { settings, home, player: { ...player, xp: { ...xp, ...more } } };
      const save = structuredClone(old);
      Object.assign(save.player.gear, gear);
      Object.assign(save.player.stock.chest, chest);
      const { xp: now } = fromVersion(35, save).player;
      return (['smelting', 'smithing', 'carrying'] as const).map((skill) => levelOf(now[skill]).level);
    };
    expect(of({})).toEqual([1, 1, 1]);
    expect(of({ axe: TIER.bronze })).toEqual([10, 13, 5]);
    expect(of({ sword: TIER.steel })).toEqual([30, 35, 15]);
    // Iron took no level, so who has a bar could forge everything of it.
    expect(of({ axe: TIER.copper }, { ironbar: 2 })).toEqual([20, 25, 10]);
    // Gold did, so a bar alone says that they can melt it.
    expect(of({ axe: TIER.iron }, { goldbar: 2 })).toEqual([30, 25, 10]);
    // Smelting was a part of smithing, so nobody loses what they learned.
    expect(of({}, {}, { smithing: 90000 }).slice(0, 2)).toEqual(Array(2).fill(levelOf(90000).level));
  });
  it('turns the quests for gold and crystal gear of version 35 into steel and froststeel', () => {
    const old = beforeItems() as unknown as {
      player: { quests: object; gear: Record<string, number> };
    };
    old.player.quests = { counts: { 'forge:gold': 2 }, done: ['gilded'], pinned: 'frosted' };
    old.player.gear.axe = 5;
    const { quests, items } = fromVersion(35, old).player;
    expect(quests).toEqual({
      counts: { 'forge:steel': 2 },
      done: ['steel'],
      pinned: 'froststeel',
      free: false,
    });
    expect(items).toEqual(wearing({ axe: TIER.steel }));
  });
  it('lays out the mining sites of version 44 again, and keeps stars and islets', () => {
    const { player, home, settings } = defaultSave();
    const land = () => ({ round: 0, felled: [5], mined: [30], veins: { 7: 2 }, known: true });
    const old = {
      ...home,
      felled: [2],
      mined: [3, 200],
      veins: { 5: 4, 90: 1 },
      outer: { frost: land(), copper: { ...land(), round: 2 } },
    };
    const now = fromVersion(44, { player, settings, home: old });
    expect(now.home).toMatchObject({ felled: [2], mined: [3], veins: { 5: 4 } });
    expect(now.home.outer.frost).toEqual({ ...land(), mined: [], veins: {} });
    expect(now.home.outer.copper).toEqual({ ...land(), round: 2 });
  });

  it('leaves the choice of quests to whoever had it in version 40, and halves what the hearth still takes', () => {
    const load = (done: string[]) => {
      const old = structuredClone(defaultSave());
      Object.assign(old.player.quests, { done, pinned: 'smelt' });
      (old.home as object as { greatFire: object }).greatFire = {
        x: 1,
        z: 2,
        step: 1,
        left: { stone: 25, wood: 20 },
        blows: 0,
      };
      return fromVersion(40, old);
    };
    expect(load(['sleep', 'forge']).player.quests.free).toBe(true);
    expect(load(['sleep']).player.quests.free).toBe(false);
    expect(load(['sleep']).home.greatFires.home!.left).toEqual({ stone: 13, wood: 10 });
  });
  it('makes items of the tools of version 43, and five pieces of one armour', () => {
    const { player, home, settings } = beforeItems();
    const old = {
      settings,
      home,
      player: { ...player, gear: { axe: 5, pick: 4, hoe: 0, sword: 4, armor: 4 }, rod: 2 },
    };
    const now = fromVersion(43, old).player;
    expect(now.items).toEqual(wearing({ axe: 5, pick: 4, sword: 4, suit: 4, rod: 2 }));
    expect(now.items.worn.helmet).toEqual({ id: 'helmet4' });
    expect(now.stock.coins).toBe(0);
    expect(now.quests.counts.armor).toBe(5);
    expect(new Game(fromVersion(43, old), new Rng(1)).player.hearts).toBe(8);
  });
  it('starts a fresh, shorter day in saves of version 15', () => {
    const { player, home, settings } = defaultSave();
    const old = { settings, home, player: { ...player, energy: { left: 700, nights: 4, meals: 2 } } };
    expect((migrations[15]!(old) as SaveData).player.energy).toEqual({ left: 240, nights: 4, meals: [] });
  });

  it('lets whoever had a rod in version 19 keep it, and sends the others out for string', () => {
    const old = (rod: boolean) => {
      const { player, home, settings } = defaultSave();
      const quests = { counts: {}, done: ['sleep'], pinned: 'fish' };
      return { settings, home, player: { ...player, rod, fish: undefined, quests } };
    };
    const angler = fromVersion(19, old(true)).player;
    expect([wornBy(angler), angler.fish]).toEqual([{ rod: 1 }, {}]);
    expect(new Quests(angler.quests).pinned).toBe('fish');
    const other = fromVersion(19, old(false)).player;
    expect(wornBy(other)).toEqual({});
    expect(new Quests(other.quests).pinned).toBe('string');
  });

  it('keeps the rod of version 25 as the first of its kind', () => {
    const old = (rod: boolean) => {
      const { player, home, settings } = defaultSave();
      return { settings, home, player: { ...player, rod } };
    };
    expect(wornBy(fromVersion(25, old(true)).player)).toEqual({ rod: 1 });
    expect(wornBy(fromVersion(25, old(false)).player)).toEqual({});
  });

  it('gives whoever beat captains in version 21 the trophy of Grumm', () => {
    const old = (wave: number) => {
      const { player, home, settings } = defaultSave();
      const quests = { counts: { wave }, done: ['sleep'], pinned: 'smelt' };
      return { settings, home, player: { ...player, hunts: undefined, quests } };
    };
    expect(fromVersion(21, old(4)).player.hunts).toEqual({ beaten: {}, won: {}, camps: [] });
    expect(fromVersion(21, old(12)).player.hunts.beaten).toEqual({ grumm: { n: 2, rank: 2 } });
    const best = fromVersion(21, old(23)).player;
    expect(best.hunts.beaten).toEqual({ grumm: { n: 4, rank: 3 } });
    expect(best.quests.counts).toMatchObject({ captains: 1, golden: 1 });
  });

  it('keeps what is in a furnace of version 23, which fed itself', () => {
    const { player, home, settings } = defaultSave();
    const furnace = { queue: ['ore', 'tin'], left: 5, out: [], makes: 'tin' };
    const pieces = [{ id: 'furnace', key: 'c0,0', x: 1, z: 1, turn: 0, furnace }];
    const now = fromVersion(23, { settings, player, home: { ...home, pieces } });
    expect(now.home.pieces[0]!.furnace).toEqual({ queue: ['ore', 'tin'], left: 5, out: [], overdue: true });
  });

  it('lets whoever has two furnaces in version 34 keep them', () => {
    const { player, home, settings } = defaultSave();
    const furnace = { queue: [], left: 0, out: [] };
    const old = (n: number) => {
      const pieces = [1, 5, 9]
        .slice(0, n)
        .map((x) => ({ id: 'furnace', key: `c${x},1`, x, z: 1, turn: 0, furnace }));
      return { settings, player, home: { ...home, pieces, works: undefined } };
    };
    expect(fromVersion(34, old(0)).home.works.furnaces).toBe(1);
    const two = fromVersion(34, old(2));
    expect(two.home.works).toMatchObject({ furnaces: 2, levels: { furnace: 0, mill: 0 } });
    expect(two.player.quests.counts.secondfurnace).toBe(1);
    expect(new Game(two, new Rng(1)).home.pieces.furnaces).toHaveLength(2);
  });

  it('finishes what was in a furnace of version 41, when bars took seconds', () => {
    const { player, home, settings } = defaultSave();
    const furnace = { queue: ['ore', 'iron'], left: 3, out: [] };
    const pieces = [{ id: 'furnace', key: 'c1,1', x: 1, z: 1, turn: 0, furnace }];
    const stock = { ...player.stock, hasChest: true };
    const now = fromVersion(41, { settings, player: { ...player, stock }, home: { ...home, pieces } });
    const game = new Game(now, new Rng(1));
    expect(game.away(1).bars).toBe(2);
    expect(game.save().home.pieces[0]!.furnace).toEqual({ queue: [], left: 0, out: [] });
    expect(game.player.quests.quest('smelt').count).toBe(1);
  });

  it('gives a home of version 42 the anvil as it was', () => {
    const { player, home, settings } = defaultSave();
    const works = { ...home.works, levels: { furnace: 2, mill: 1 } };
    const now = fromVersion(42, { settings, player, home: { ...home, works } });
    expect(now.home.works.levels).toEqual({ furnace: 2, mill: 1, loom: 0, anvil: 0 });
  });

  it('brings the Great Fire to a home of version 24, away from what stands there', () => {
    const { player, home, settings } = defaultSave();
    const first = GREAT_FIRES.home.spots[0]!;
    const pieces = [{ id: 'stool', key: 'c-4,20', x: first.x, z: first.z, turn: 0 }];
    const old = { settings, player, home: { ...home, pieces, greatFire: undefined, folk: undefined } };
    const now = fromVersion(24, old);
    expect([now.home.greatFires, now.home.folk]).toEqual([{}, { promised: [], living: [] }]);
    const { greatFire } = new Game(now, new Rng(1)).home;
    expect([greatFire.x, greatFire.z]).not.toEqual([first.x, first.z]);
    expect(greatFire.step).toBe(0);
  });
  it('gives a farmer of version 27 empty hands, and keeps a field', () => {
    const { player, home, settings } = beforeItems();
    const gear = { ...player.gear, hoe: undefined };
    const xp = { ...player.xp, farming: undefined };
    const old = {
      settings,
      player: { ...player, gear, xp, crops: undefined },
      home: { ...home, fields: undefined },
    };
    const now = fromVersion(27, old);
    expect([wornBy(now.player), now.player.xp.farming, now.player.crops]).toEqual([{}, 0, {}]);
    expect(now.home.fields).toEqual({ crop: 'carrot', can: 0, forSeeds: false });

    const soil = {
      tilled: true,
      crop: 'onion' as const,
      left: 12.5,
      wet: true,
      seeds: false,
      perfect: false,
    };
    now.home.pieces.push({ id: 'field', key: 'c1,1', x: 3, z: 3, turn: 0, soil });
    const game = new Game(now, new Rng(1));
    game.home.fields.beds[0]!.soil.left = 7;
    expect(game.save().home.pieces.at(-1)!.soil).toEqual({ ...soil, left: 7 });
    expect(soil.left).toBe(12.5);
  });

  it('has no news in the build menu for a home of version 32, also for what opened before', () => {
    const { player, home, settings } = defaultSave();
    const xp = { ...player.xp, building: 2500 };
    const old = {
      settings,
      player: { ...player, xp, quests: { counts: {}, done: ['sleep'], pinned: 'smelt' } },
      home: { ...home, knownPieces: undefined },
    };
    const now = fromVersion(32, old);
    expect(now.home.knownPieces).toBeNull();
    const game = new Game(now, new Rng(1));
    expect(game.save().home.knownPieces).toBeNull();
    game.home.openBuilder();
    expect(game.home.lockOn('sofa')).toBe('');
    expect(game.home.builder.menu.isNew('sofa')).toBe(false);
    expect(game.save().home.knownPieces).toContain('sofa');
  });

  it('shows farming once to whoever was past it in version 28', () => {
    const pinnedWith = (...done: QuestId[]) => {
      const save = defaultSave();
      const quests = { counts: {}, done, pinned: 'armor' };
      return fromVersion(28, { ...save, player: { ...save.player, quests } }).player.quests.pinned;
    };
    expect(pinnedWith('forge', 'iron')).toBe('hoe');
    expect(pinnedWith('forge', 'iron', 'hoe')).toBe('field');
    expect(pinnedWith('forge', 'iron', 'hoe', 'field', 'carrots')).toBe('armor');
    expect(pinnedWith('flint')).toBe('armor');
  });

  it('puts a heavy backpack of version 26 in the chest, and gives boats and harbors their place', () => {
    const { player, home, settings } = defaultSave();
    const old = (hasChest: boolean) => ({
      settings: { ...settings, seaMap: undefined },
      player: {
        ...player,
        xp: { ...player.xp, carrying: undefined },
        stock: {
          ...player.stock,
          hasChest,
          pack: { wood: 18, ore: 15 },
          chest: { wood: 10 },
          isles: undefined,
        },
      },
      home: { ...home, harbor: undefined, boat: { id: 'raft', x: -40, z: 30, heading: 0 } },
    });
    const now = fromVersion(26, old(true));
    expect(now.player.stock).toMatchObject({ pack: {}, chest: { wood: 28, ore: 15 }, isles: {}, hold: {} });
    expect(now.home).toMatchObject({ harbor: 0, boat: { id: 'raft', level: 0, damaged: false } });
    expect([now.settings.seaMap, now.player.xp.carrying]).toEqual([true, 0]);
    expect(fromVersion(26, old(false)).player.stock.pack).toEqual({ wood: 18, ore: 15 });
  });

  it('lets everyone of version 29 keep their levels, just as far along the next one', () => {
    const { player, home, settings } = defaultSave();
    // 50 and 55 XP were the first two levels, and 4920 was level 26.
    const xp = { ...player.xp, smithing: 50, mining: 104, woodcutting: 4920, building: 77.5 };
    const now = fromVersion(29, { settings, player: { ...player, xp }, home }).player.xp;
    expect(levelOf(now.combat)).toEqual({ level: 1, progress: 0 });
    expect(levelOf(now.smithing)).toEqual({ level: 2, progress: 0 });
    expect(levelOf(now.building).level).toBe(2);
    expect(levelOf(now.building).progress).toBeCloseTo(0.5, 1);
    expect(levelOf(now.mining).level).toBe(2);
    expect(levelOf(now.mining).progress).toBeGreaterThan(0.95);
    expect(levelOf(now.woodcutting).level).toBe(26);
  });

  it('makes whoever fought well in version 46 as good with a sword', () => {
    const { player, home, settings } = defaultSave();
    const xp = { ...player.xp, combat: 900, swords: undefined, archery: undefined, crafting: undefined };
    const now = fromVersion(46, { settings, player: { ...player, xp }, home }).player.xp;
    expect(now).toMatchObject({ combat: 900, swords: 900, archery: 0, crafting: 0 });
  });

  it('gives a home of version 47 magic to learn, and looms as they come', () => {
    const { player, home, settings } = defaultSave();
    const { levels } = home.works;
    const now = fromVersion(47, {
      settings,
      player: { ...player, xp: { ...player.xp, magic: undefined } },
      home: { ...home, works: { ...home.works, levels: { ...levels, loom: undefined } } },
    });
    expect([now.player.xp.magic, now.home.works.levels.loom]).toEqual([0, 0]);
  });

  it('gives a home of version 48 a mine where nobody has dug yet', () => {
    const { player, home, settings } = defaultSave();
    const { mine } = fromVersion(48, { settings, player, home: { ...home, mine: undefined } }).home;
    expect(mine).toEqual(home.mine);
  });
  it('keeps the Great Fire of a home of version 49', () => {
    const { player, home, settings } = defaultSave();
    const fire = { x: 4, z: -6, step: 3, left: { oak: 2 }, blows: 0 };
    const old = { ...home, greatFires: undefined, greatFire: fire };
    expect(fromVersion(49, { settings, player, home: old }).home.greatFires).toEqual({ home: fire });
    expect(fromVersion(49, { settings, player, home: { ...old, greatFire: null } }).home.greatFires).toEqual(
      {},
    );
  });
  it('takes a home of version 50 as it is, without any animals', () => {
    const { player, home, settings } = defaultSave();
    expect(fromVersion(50, { settings, player, home }).home).toEqual(home);
  });
  it('gives who played version 52 both short rests of the day', () => {
    const { player, home, settings } = defaultSave();
    const energy = { left: 100, nights: 4, meals: [] };
    expect(fromVersion(52, { settings, player: { ...player, energy }, home }).player.energy).toEqual({
      ...energy,
      rests: 0,
    });
  });
  it('keeps the stones in jewelry and the crew of the mine', () => {
    const save = defaultSave();
    save.player.items.worn.ring = { id: 'plainring', stone: { id: 'jade', size: 2 } };
    save.home.mine = { ...save.home.mine, crew: ['fern', 'poppy'], cart: { ore: 3, amber: 1 }, wall: 4 };
    expect(parseSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
  });
  it('gives a home of version 54 an empty book, and counts what is certain', () => {
    const { player, home, settings } = defaultSave();
    const items = { ...player.items, cape: undefined };
    const quests = { ...player.quests, counts: { stone: 7, star: 2, bar: 4, eat: 3 } };
    const now = fromVersion(54, { settings, player: { ...player, items, quests, book: undefined }, home });
    expect(now.player.book).toEqual({ found: [], taken: [], full: [], stage: 0 });
    expect(now.player.items.cape).toBeNull();
    expect(now.player.quests.counts).toEqual({
      stone: 7,
      star: 2,
      bar: 4,
      eat: 3,
      load: 9,
      bars: 4,
      cooked: 3,
    });
  });
  it('gives the animals of version 56 an age, and who has some did not catch them for nothing', () => {
    const { player, home, settings } = defaultSave();
    const animal = { name: 'Pip', coat: 0, pets: 7, petted: false, left: 0, ready: 1, born: false };
    const place = { z: 1, turn: 0, key: 't5,1' };
    const old = {
      ...home,
      catching: undefined,
      pieces: [
        {
          id: 'henhouse',
          x: 5,
          ...place,
          barn: {
            feed: 4,
            animals: [
              { ...animal, grows: 0 },
              { ...animal, grows: 900 },
            ],
          },
        },
        { id: 'cowshed', x: 9, ...place, key: 't9,1', barn: { feed: 0, animals: [] } },
      ],
    };
    const now = fromVersion(56, { settings, player, home: old as never });
    const [hen, chick] = now.home.pieces[0]!.barn!.animals;
    expect(hen).toMatchObject({ name: 'Pip', pets: 7, ready: 1, age: 4, mother: false });
    expect(chick).toMatchObject({ age: 2, mother: true });
    expect(now.player.quests.counts).toMatchObject({ catchhen: 1 });
    expect(now.player.quests.counts.catchsheep).toBeUndefined();
    expect(now.home.catching).toEqual({ hens: [], sheep: [] });
  });
  it('gives the coins of version 57 the worth that they had, and the stall new prices', () => {
    const { player, home, settings } = defaultSave();
    const trader = { deals: [], wares: [{ get: { seeds: 3 }, coins: 20, left: 2 }], order: null, gift: null };
    const stock = { ...player.stock, coins: 30 };
    const old = { ...home, surprises: { ...home.surprises, trader } };
    const now = fromVersion(57, { settings, player: { ...player, stock }, home: old as never });
    expect(now.player.stock.coins).toBe(120);
    expect(now.home.surprises.trader).toMatchObject({ wares: null, market: { bought: {}, wanted: [] } });
  });
  it('turns the waves of version 58 into dungeons that were beaten', () => {
    const old = (change: {
      gate?: object;
      beaten?: Record<string, { n: number; rank: number }>;
      wave?: number;
      done?: string[];
      pinned?: string;
    }) => {
      const { player, home, settings } = defaultSave();
      const { gate = {}, beaten = {}, wave = 0, done = [], pinned = 'smelt' } = change;
      const quests = { ...player.quests, counts: { wave, gate: 1 }, done: ['sleep', ...done], pinned };
      const rest: Partial<typeof home> = { ...home };
      delete rest.dungeons;
      const builds = [{ id: 'gate', by: null, time: 60, left: 5, meanwhile: null }];
      return fromVersion(59, {
        settings,
        player: { ...player, quests, hunts: { prey: 'whisper', beaten } } as never,
        home: { ...rest, gate, builds: Object.keys(gate).length ? builds : [] } as never,
      });
    };
    const fresh = old({ gate: { wood: 6 }, pinned: 'gate' });
    expect(fresh.home).toMatchObject({ builds: [], dungeons: { open: [], found: [], marked: [] } });
    expect(fresh.player.quests.pinned).toBe('rubble');
    // An open gate is an open cellar.
    expect(old({}).home.dungeons.open).toEqual(['cellar']);
    const beaten = { grumm: { n: 3, rank: 2 }, skitter: { n: 1, rank: 1 } };
    const far = old({ beaten, wave: 16, done: ['gate', 'wave2', 'wave5', 'hang', 'wave10'] });
    expect(far.player.hunts).toEqual({ beaten, won: { cellar: 1, roots: 1, amber: 1 }, camps: [] });
    expect(far.home.dungeons.open).toEqual(['cellar', 'roots', 'amber']);
    expect(far.player.quests.done).toEqual(['sleep', 'rubble', 'dungeon1', 'dungeon2', 'hang', 'dungeon5']);
    // Wave 16 was a star of mastery, and still is one.
    expect(far.player.quests.counts).toMatchObject({ dungeon: 8, dungeons: 3, cleared: 3 });
  });
  it('keeps full pages full when there is more to find, and turns fish in a pot into what fills it', () => {
    const { player, home, settings } = defaultSave();
    const meals = ENTRY_IDS.filter((id) => /^meals:(?!mushroomsoup|honeycake|waffles)/.test(id));
    expect(meals).toHaveLength(22);
    const book = { found: [...meals, 'fish:carp'], taken: ['book:0'] };
    const pieces = [{ id: 'fishpot', key: 'f4:4', x: 8, z: 8, turn: 0, pot: { fish: 3, left: 20 } }];
    const old = { ...player, book, finds: undefined } as never;
    const save = fromVersion(61, { settings, player: old, home: { ...home, pieces } });
    expect(save.player.book).toMatchObject({ full: ['meals'], stage: 1 });
    expect(save.player.finds).toEqual({ curios: [], minerals: {} });
    expect(save.home).toMatchObject({
      elders: {},
      bones: {},
      kegs: 0,
      pieces: [{ pot: { n: 3, left: 20 } }],
    });
  });
  it('hides every circle in version 60, and keeps the other settings', () => {
    const { settings, ...game } = defaultSave();
    const { circles, ...before } = { ...settings, largeText: true, music: 3 };
    const now = fromVersion(60, { settings: before, ...game });
    expect(now.settings).toEqual({ ...before, circles });
    expect(Object.values(now.settings.circles)).not.toContain(true);
  });
  it('keeps the book, its prizes and the cape', () => {
    const save = defaultSave();
    save.player.book = {
      found: ['fish:carp', 'animals:hen-3'],
      taken: ['page:fish', 'book:0', 'mining:3'],
      full: ['fish'],
      stage: 1,
    };
    save.player.items.cape = 'keeper';
    expect(parseSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
  });
});
