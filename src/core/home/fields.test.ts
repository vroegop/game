import { describe, expect, it } from 'vitest';
import {
  bedsAt,
  seedOf,
  CAN_HOLDS,
  CROP_IDS,
  CROPS,
  FIELD,
  MILLING,
  QUEST_IDS,
  questInfo,
  SKILLS,
  STATIONS,
  WORTH,
  PIECES,
  type CropId,
  type PieceId,
  type SkillId,
  type Tier,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { PLAYER } from './pieces';
import { newSoil, type Soil } from '../rules/fields';
import { snap } from '../rules/grid';
import { levelOf } from '../rules/skills';
import { helperRate } from '../rules/helpers';
import { wearing } from '../rules/items';

const DT = 1 / 60;
const AWAY = { x: -14, z: 1 };
const HOUSE: readonly [PieceId, number, number, number][] = [
  ['wall', -3, -4, 0],
  ['wall', -1, -4, 0],
  ['wall', -3, 0, 0],
  ['door', -1, 0, 0],
  ['wall', -4, -3, 1],
  ['wall', -4, -1, 1],
  ['wall', 0, -3, 1],
  ['wall', 0, -1, 1],
];
/** Three beds in a row beside the first fire, and a copper hoe. */
function start(change: (state: GameState) => void = () => undefined, soils: Partial<Soil>[] = [{}, {}, {}]) {
  const state = newGame();
  Object.assign(state.player.items.worn, wearing({ axe: 2, pick: 2, hoe: 2 }).worn);
  state.player.stock.hasChest = true;
  state.player.quests.done = QUEST_IDS.slice(0, QUEST_IDS.indexOf('sleep') + 1);
  state.player.quests.pinned = 'carrots';
  state.home.loose = [];
  state.home.fields.can = 12;
  state.player.stock.chest = Object.fromEntries(CROP_IDS.map((crop) => [seedOf(crop), 5]));
  // Nothing wild grows in the way.
  state.home.wild.first = [...CROP_IDS];
  state.home.pieces = soils.map((soil, i) => ({
    id: 'field',
    ...snap('thing', 2 * i - 9, 1, 0),
    soil: { ...newSoil(), ...soil },
  }));
  change(state);
  const { quests } = state.player;
  // Everything that comes before the quest of this test.
  for (let id = questInfo(quests.pinned).after; id; id = questInfo(id).after) quests.done.push(id);
  const events = new Emitter<GameEvents>();
  const heard: string[] = [];
  for (const type of ['refused', 'hint', 'canFilled', 'cropRipe', 'harvested'] as const)
    events.on(type, () => heard.push(type));
  const game = new Game(state, new Rng(1), events);
  const { home, player } = game;
  home.playing = true;
  const run = (seconds: number, until?: () => boolean) => {
    for (let t = 0; t < seconds && !until?.(); t += DT) game.step(DT);
  };
  const soilOf = (i: number) => home.fields.beds[i]!.soil;
  home.hero.place({ x: -9, z: 2.4 });
  return { game, home, player, run, soilOf, heard };
}
const skilled = (state: GameState, skill: SkillId, level: number) => {
  let xp = 0;
  while (levelOf(xp).level < level) xp += 5;
  state.player.xp[skill] = xp;
};
const ripe = (crop: CropId, perfect = false): Partial<Soil> => ({ tilled: true, crop, wet: true, perfect });

describe('working the land', () => {
  it('tills, sows and waters every bed around the hero without a tap', () => {
    const { home, run, player, soilOf } = start();
    home.fields.choose('carrot');
    run(25);
    for (let i = 0; i < 3; i++) expect(soilOf(i)).toMatchObject({ tilled: true, crop: 'carrot', wet: true });
    expect(home.fields.can).toBe(9);
    const { till, sow, water } = FIELD.xp;
    expect(player.xp.farming).toBe(3 * (till + sow + water));
    expect(soilOf(0).left).toBeLessThan(CROPS.carrot.seconds / 2);
  });

  it('does nothing without a hoe', () => {
    const { run, soilOf, home } = start((s) => void delete s.player.items.worn.hoe);
    run(8);
    expect(soilOf(0).tilled).toBe(false);
    expect(home.offer?.id).not.toBe('field');
  });

  it('stops when the player walks on, and a good hoe does more at a time', () => {
    const { home, run, soilOf } = start(
      (s) => void Object.assign(s.player.items.worn, wearing({ hoe: 4 }).worn),
    );
    run(5, () => soilOf(0).tilled);
    expect([0, 1, 2].filter((i) => soilOf(i).tilled).length).toBeGreaterThan(1);
    home.hero.place(AWAY);
    home.input.amount = 1;
    run(0.1);
    home.input.amount = 0;
    const before = JSON.stringify(home.fields.beds);
    run(1);
    expect(JSON.stringify(home.fields.beds)).toBe(before);
  });

  it('waits for the button or a tap when automatic work is off', () => {
    const { home, run, soilOf } = start((s) => void (s.home.autoWork = false));
    run(4);
    expect(soilOf(0).tilled).toBe(false);
    expect(home.offer).toMatchObject({ id: 'work', label: 'Work the field' });
    home.accept();
    run(6);
    home.fields.choose('carrot');
    run(20);
    expect(soilOf(2).crop).toBe('carrot');

    const other = start((s) => void (s.home.autoWork = false));
    other.run(1);
    other.home.tapAt({ x: -7, z: 1 }, { x: -7, z: 1 });
    other.home.fields.choose('carrot');
    other.run(20);
    expect(other.soilOf(1).crop).toBe('carrot');
  });

  it('sows nothing before the player picks, and asks again on every visit', () => {
    const { home, run, soilOf, player } = start();
    const { fields } = home;
    run(15);
    for (let i = 0; i < 3; i++) expect(soilOf(i)).toMatchObject({ tilled: true, crop: null });
    expect(home.menu).toMatchObject({ id: 'field' });
    expect(fields.asksForCrop).toBe(true);
    fields.choose('carrot', true);
    fields.choose('carrot', false);
    run(10, () => soilOf(0).crop !== null);
    // From bed to bed it stays, and away from the field it is gone.
    home.hero.place({ x: -5, z: 2.4 });
    run(0.1);
    expect(fields.crop).toBe('carrot');
    fields.choose('carrot', true);
    home.hero.place(AWAY);
    run(0.1);
    expect([fields.crop, fields.forSeeds]).toEqual([null, false]);
    const sown = fields.beds.filter(({ soil }) => soil.crop).length;
    const seeds = player.stock.count('carrotseed');
    home.hero.place({ x: -5, z: 2.4 });
    run(8);
    expect(fields.beds.filter(({ soil }) => soil.crop)).toHaveLength(sown);
    expect(player.stock.count('carrotseed')).toBe(seeds);
  });

  it('puts a wrong tap right for a moment, and later leaves what was sown', () => {
    const { home, run, soilOf } = start(
      (s) => skilled(s, 'farming', 4),
      [{ tilled: true }, { tilled: true }, { tilled: true }],
    );
    const { fields } = home;
    expect(fields.choices).toEqual(['carrot', 'potato', 'onion']);
    expect(fields.choose('onion')).toBe(false);
    fields.choose('carrot');
    run(4, () => soilOf(0).crop !== null);
    expect(fields.choose('potato')).toBe(true);
    expect(soilOf(0)).toMatchObject({ crop: 'potato', left: CROPS.potato.seconds });
    // A second tap on it stops the sowing, and takes back what was just sown.
    fields.choose(null);
    expect(soilOf(0).crop).toBeNull();
    fields.choose('potato');
    run(4, () => soilOf(0).crop !== null);
    run(FIELD.undo + 0.1);
    fields.choose('carrot');
    expect(soilOf(0).crop).toBe('potato');
  });

  it('puts its menu away until the hero has left the field', () => {
    const { home, run } = start();
    run(1);
    expect(home.closeMenu()).toBe(true);
    run(6);
    expect(home.menu).toBeNull();
    expect(home.shutMenu).toMatchObject({ id: 'field' });
    home.hero.place(AWAY);
    run(0.5);
    expect(home.shutMenu).toBeNull();
    home.hero.place({ x: -9, z: 2.4 });
    run(0.5);
    expect(home.menu).toMatchObject({ id: 'field' });
  });

  it('keeps the menu in place while the hero goes from bed to bed', () => {
    const { home, run } = start();
    run(1);
    let shut = 0;
    run(12, () => {
      if (!home.menu) shut += 1;
      return false;
    });
    expect(shut).toBe(0);
  });
});

describe('water', () => {
  it('runs out, says so once, and fills by the river', () => {
    const { home, run, soilOf, heard, player } = start((s) => void (s.home.fields.can = 1));
    home.fields.choose('carrot');
    run(25);
    expect([0, 1, 2].filter((i) => soilOf(i).wet)).toHaveLength(1);
    expect(heard.filter((h) => h === 'hint')).toHaveLength(1);
    expect(home.guide.next()).toMatchObject({ step: { do: 'fill' }, landmark: { type: 'water' } });
    home.hero.place(home.freeSpot(home.fields.waterPlace));
    run(0.1);
    expect(home.fields.can).toBe(CAN_HOLDS[player.gear.hoe]);
    expect(heard).toContain('canFilled');
  });
  it('is explained with the first bed ever, and never again', () => {
    const { game, home, run, soilOf } = start();
    const firsts: boolean[] = [];
    game.events.on('watered', ({ first }) => firsts.push(first));
    home.fields.choose('carrot');
    expect(home.fields.isThirsty).toBe(false);
    run(40, () => soilOf(0).wet && soilOf(1).wet && soilOf(2).wet);
    expect(firsts).toEqual([true, false, false]);
    expect(home.fields.isThirsty).toBe(false);
  });
  it('comes from a well as well, and from the rain', () => {
    const { home, run, soilOf } = start(
      (s) => {
        s.home.fields.can = 0;
        s.home.pieces.push({ id: 'well', ...snap('thing', -9, -3, 0) });
      },
      [{ tilled: true, crop: 'carrot', left: 200 }, { tilled: true }, {}],
    );
    home.fields.rain();
    expect([soilOf(0).left, soilOf(1).wet, soilOf(2).wet]).toEqual([100, true, false]);
    home.fields.can = 0;
    home.hero.place({ x: -9, z: -1.2 });
    run(0.05);
    expect(home.fields.can).toBe(12);
  });
});

describe('growing', () => {
  it('goes on while the game is closed, and the report counts it', () => {
    const { game, soilOf } = start(undefined, [
      { tilled: true, crop: 'wheat', left: 3000 },
      { tilled: true, crop: 'carrot', left: 100 },
      {},
    ]);
    expect(game.away(1000).crops).toBe(1);
    expect([soilOf(0).left, soilOf(1).left]).toEqual([2000, 0]);
    // Ripe crops wait for ever.
    game.away(1e6);
    expect(soilOf(1).crop).toBe('carrot');
  });

  it('grows perfect crops only with water, and more of them with a scarecrow', () => {
    const count = (wet: boolean, scarecrow: boolean) => {
      const { home } = start(
        (s) => {
          skilled(s, 'farming', 10);
          if (scarecrow) s.home.pieces.push({ id: 'scarecrow', ...snap('thing', -7, -1, 0) });
        },
        Array.from({ length: 3 }, () => ({ tilled: true })),
      );
      let n = 0;
      for (let i = 0; i < 400; i++)
        for (const { soil } of home.fields.beds) {
          Object.assign(soil, { crop: 'carrot', left: 1, wet });
          home.fields.pass(2);
          n += soil.perfect ? 1 : 0;
        }
      return n / 1200;
    };
    expect(count(false, false)).toBe(0);
    const usual = count(true, false);
    expect(usual).toBeGreaterThan(0.05);
    expect(usual).toBeLessThan(0.11);
    expect(count(true, true)).toBeGreaterThan(usual * 1.5);
  });

  it('is harvested by walking through, and a perfect crop gives twice as much', () => {
    const { home, player, run, soilOf } = start(undefined, [ripe('carrot'), ripe('onion', true), {}]);
    home.hero.place({ x: -10.4, z: 1 });
    home.hero.heading = Math.PI / 2;
    home.input.heading = Math.PI / 2;
    home.input.amount = 1;
    run(1.2, () => soilOf(1).crop === null);
    home.input.amount = 0;
    run(3);
    expect(player.stock.count('carrot')).toBe(2);
    expect(player.stock.count('onion')).toBe(4);
    expect(player.crops).toEqual({ carrot: { n: 2, perfect: 0 }, onion: { n: 4, perfect: 1 } });
    expect(player.quests.save().counts).toMatchObject({ harvest: 2, perfect: 1, 'grew:onion': 1 });
  });

  it('stays in the ground when the storage is full', () => {
    const { player, run, soilOf, heard } = start(
      (s) => void (s.player.stock.chest = { carrot: 20 }),
      [ripe('carrot')],
    );
    run(4);
    expect(soilOf(0).crop).toBe('carrot');
    expect(heard.filter((h) => h === 'refused')).toHaveLength(1);
    player.stock.pay({ carrot: 3 });
    run(4);
    expect(player.stock.count('carrot')).toBe(19);
  });
});

describe('field beds', () => {
  it('take a hoe, stay out of doors, and have a limit that grows with farming', () => {
    const { home, player } = start((s) => {
      const { pieces } = s.home;
      for (const [id, x, z, turn] of HOUSE) pieces.push({ id, ...snap(PIECES[id].kind, x, z, turn) });
      pieces.push({ id: 'bed', owner: PLAYER, ...snap('thing', -3, -3, 0) });
    });
    const at = snap('thing', -7, -1, 0);
    expect(home.fields.mostBeds).toBe(6);
    expect(home.problemWith('field', at)).toBe('');
    expect(home.problemWith('field', snap('thing', -1, -1, 0))).toMatch(/roof/);
    delete player.items.worn.hoe;
    expect(home.lockOn('field')).toMatch(/hoe/);
    player.items.receive({ id: 'hoe2' });
    for (let i = 0; i < 3; i++)
      home.pieces.add({ id: 'field', ...snap('thing', 2 * i - 3, 1, 0), soil: newSoil() });
    expect(home.problemWith('field', at)).toMatch(/limit/);
    expect(bedsAt(100)).toBe(FIELD.most);
  });
  it('can be walked over', () => {
    const { home, run } = start();
    home.hero.place({ x: -9, z: 1 });
    run(0.05);
    expect(home.hero.position).toMatchObject({ x: -9, z: 1 });
  });
});

describe('the mill', () => {
  const beside = (change?: (s: GameState) => void) => {
    const all = start((s) => {
      s.home.repairs.mill = { step: 4, left: {}, blows: 0 };
      s.player.stock.chest = { wheat: 5 };
      change?.(s);
    });
    const at = all.home.repairs.edgeOf('mill');
    all.home.hero.place(all.home.freeSpot(at));
    return all;
  };
  it('grinds what waits in line while the player is away, and brings the flour to the chest', () => {
    const { home, run, player } = beside();
    run(0.5);
    expect(home.menu).toMatchObject({ id: 'mill' });
    expect([home.works.add('flour'), home.works.add('flour'), home.works.add('flour')]).toEqual([
      true,
      true,
      false,
    ]);
    expect(home.works.add('ore')).toBe(false);
    expect([player.stock.count('wheat'), player.stock.count('flour')]).toEqual([1, 0]);
    home.hero.place(home.freeSpot({ x: 0, z: 4 }));
    run(MILLING.time + 1);
    expect(player.stock.count('flour')).toBe(1);
    expect(home.away(3600).flour).toBe(1);
    expect(player.stock.count('flour')).toBe(2);
  });
  it('finishes for gems, gives wheat back, and gets a longer queue', () => {
    const { home, run, player, game } = beside((s) => {
      Object.assign(s.player.stock.chest, STATIONS.mill.upgrades[0].cost);
      s.player.stock.gems = 5;
    });
    run(0.5);
    home.works.add('flour');
    home.works.add('flour');
    home.works.takeBack();
    expect(player.stock.count('wheat')).toBe(3);
    home.works.rush();
    expect([player.stock.count('flour'), player.stock.gems]).toEqual([1, 3]);
    expect(home.works.enlarge()).toBe(true);
    expect(game.save().home.works.levels).toEqual({ furnace: 0, mill: 1, loom: 0, anvil: 0 });
  });
  it('leaves people without wheat alone', () => {
    const { home, run } = beside((s) => (s.player.stock.chest = {}));
    run(0.5);
    expect(home.menu).toBeNull();
  });
});

describe('meals from the fields', () => {
  it('do something of their own until the player sleeps', () => {
    const { home, player } = start((s) => {
      s.player.xp.cooking = 0;
      s.player.quests.done.push('meal');
    });
    const { energy, hearts } = player;
    expect(energy.perk('feet')).toBe(1);
    energy.meals = ['carrotsoup', 'pumpkinpie'];
    expect(energy.perk('feet')).toBeGreaterThan(1);
    expect(player.hearts).toBe(hearts + 1);
    expect(helperRate('wood', player.levels)).toBeGreaterThan(0);
    expect(home.kitchen.dishes).toEqual([]);
    energy.meals = [];
    Object.assign(player.stock.chest, { carrotsoup: 1, grilled: 1 });
    expect(home.kitchen.dishes).toEqual(['grilled', 'carrotsoup']);
  });
});

describe('the data', () => {
  it('has crops that open one after the other, take longer and are worth more', () => {
    const crops = CROP_IDS.map((id) => ({ ...CROPS[id], worth: WORTH[id]! }));
    for (const key of ['level', 'seconds', 'xp', 'worth'] as const) {
      const row = crops.map((crop) => crop[key]);
      expect(row, key).toEqual([...row].sort((a, b) => a - b));
    }
    expect(SKILLS.farming.name).toBe('Farming');
  });
  it('fills a can for every bed that a hoe is made for', () => {
    for (const tier of [2, 3, 4, 5, 6] as Tier[]) expect(CAN_HOLDS[tier]).toBeGreaterThanOrEqual(12);
  });
});

describe('the way to a harvest', () => {
  it('leads from the hoe to the soup', () => {
    const { home, player } = start((s) => {
      delete s.player.items.worn.hoe;
      s.home.pieces = [];
      s.player.stock.chest = {};
      s.player.quests.pinned = 'hoe';
    });
    expect(home.guide.next().step).toMatchObject({ do: 'get' });
    const now = start((s) => void (s.player.quests.pinned = 'soup'));
    expect(now.home.guide.next()).toMatchObject({ step: { do: 'farm' }, landmark: { type: 'piece' } });
    now.run(15);
    expect(now.home.guide.next().step).toEqual({ do: 'sow', crop: 'carrot' });
    now.home.fields.choose('carrot');
    now.run(20);
    expect(now.home.guide.next().step).toEqual({ do: 'ripen' });
    Object.assign(now.player.stock.chest, { carrot: 3 });
    expect(now.home.guide.next()).toMatchObject({ step: { do: 'cook' }, landmark: { type: 'fire' } });
    Object.assign(now.player.stock.chest, { carrotsoup: 1 });
    expect(now.home.guide.next()).toMatchObject({ step: { do: 'eat' }, landmark: null });
    expect(player.gear.hoe).toBe(0);
  });
  it('shows the soup of the quest before better meals, also beside the fire', () => {
    const { home, player, run } = start((s) => void (s.player.quests.pinned = 'soup'));
    Object.assign(player.stock.chest, { carrotsoup: 1, grilled: 1, fish: 2 });
    expect(home.kitchen.dishes).toEqual(['carrotsoup', 'grilled']);
    const { fire } = home.kitchen;
    for (const at of [
      home.freeSpot({ x: fire.x, z: fire.z + 2 }),
      home.freeSpot({ x: fire.x + 9, z: fire.z }),
    ]) {
      home.hero.place(at);
      run(1.5);
      expect((home.beside ?? home.offer)?.label).toBe('Eat');
    }
    home.accept(home.beside ?? home.offer);
    expect(home.menu).toEqual({ id: 'dishes' });
    home.kitchen.eat('carrotsoup');
    expect(player.quests.did('soup')).toBe(true);
  });
  it('sends someone who already ate to bed first', () => {
    const { home, player } = start((s) => void (s.player.quests.pinned = 'soup'));
    Object.assign(player.stock.chest, { carrotsoup: 1 });
    while (home.kitchen.mealsLeft) player.energy.eat('grilled');
    expect(home.guide.next().step).toEqual({ do: 'full' });
  });
  it('shows the next quest while the carrots grow, and comes back for the harvest', () => {
    const { home, player, run, soilOf } = start(
      (s) => s.player.quests.done.push('forge', 'embers', 'hearth', 'meetPoppy', 'homePoppy'),
      [0, 1, 2].map(() => ({ tilled: true, crop: 'carrot' as const, left: 60, wet: true })),
    );
    run(0.5);
    expect(player.quests.pinned).toBe('favor');
    for (let i = 0; i < 3; i++) soilOf(i).left = 0.01;
    run(0.5);
    expect(player.quests.pinned).toBe('carrots');
    expect(home.guide.next().step).toEqual({ do: 'farm' });
  });
  it('goes past the chest first with a full backpack', () => {
    const { home, player } = start((s) => {
      s.player.quests.pinned = 'soup';
      s.home.pieces.push({ id: 'chest', ...snap('thing', -3, 5, 0) });
    });
    player.stock.pack.wood = player.stock.carry;
    expect(home.guide.next()).toMatchObject({ step: { do: 'stow' }, landmark: { type: 'piece' } });
  });
  it('says which level a crop takes, and what to choose', () => {
    const { home } = start((s) => void (s.player.quests.pinned = 'pumpkin'));
    expect(home.guide.next().step).toEqual({ do: 'learn', crop: 'pumpkin' });
    const old = start(
      (s) => {
        skilled(s, 'farming', 20);
        s.player.quests.pinned = 'pumpkin';
      },
      [{ tilled: true }],
    );
    expect(old.home.guide.next().step).toEqual({ do: 'sow', crop: 'pumpkin' });
  });
});
