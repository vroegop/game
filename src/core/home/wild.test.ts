import { describe, expect, it } from 'vitest';
import { Emitter } from '../events';
import {
  CROP_IDS,
  FIRST_WILD,
  HARVEST,
  ISLE_IDS,
  ISLET_IDS,
  OUTER_IDS,
  seedOf,
  STORAGE,
  WILD,
  type CropId,
} from '../data';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { Rng } from '../rng';
import { newSoil, type Soil } from '../rules/fields';
import { snap } from '../rules/grid';
import { Stock } from '../rules/stock';
import { levelOf } from '../rules/skills';
import { outerAt } from './sea';
import { wearing } from '../rules/items';

const DT = 1 / 60;
function start(change: (s: GameState) => void = () => undefined, soils: Partial<Soil>[] = []) {
  const state = newGame();
  Object.assign(state.player.items.worn, wearing({ axe: 2, pick: 2, hoe: 2 }).worn);
  state.player.stock.hasChest = true;
  state.home.loose = [];
  state.home.fields.can = 12;
  state.home.pieces = soils.map((soil, i) => ({
    id: 'field',
    ...snap('thing', 2 * i - 9, 1, 0),
    soil: { ...newSoil(), ...soil },
  }));
  change(state);
  const events = new Emitter<GameEvents>();
  const heard: (keyof GameEvents)[] = [];
  for (const type of ['wildCame', 'wildPicked', 'hint'] as const) events.on(type, () => heard.push(type));
  const game = new Game(state, new Rng(5), events);
  const { home, player } = game;
  home.playing = true;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) game.step(DT);
  };
  return { game, home, player, heard, run };
}
const atLevel = (s: GameState, level: number) => {
  while (levelOf(s.player.xp.farming).level < level) s.player.xp.farming += 5;
};

describe('wild crops', () => {
  it('wait for the first hoe, and then the first seeds are free and close to home', () => {
    const before = start((s) => void delete s.player.items.worn.hoe);
    before.run(2);
    expect(before.home.wild.plants).toEqual([]);

    const { home, heard, run } = start();
    run(1.2);
    const mine = home.wild.plants.filter((plant) => !outerAt(plant));
    expect(mine.map((plant) => plant.crop)).toEqual(Array(FIRST_WILD.plants).fill('carrot'));
    for (const { x, z } of mine) expect(Math.hypot(x, z)).toBeLessThan(30);
    expect(heard).toEqual(['wildCame']);
  });

  it('bring the first seeds of every crop with the level that opens it', () => {
    const { home, run } = start((s) => atLevel(s, 20));
    run(1.2);
    for (const crop of CROP_IDS) {
      const mine = home.wild.plants.filter((plant) => plant.crop === crop && !outerAt(plant));
      expect(mine.length, crop).toBe(FIRST_WILD.plants);
    }
  });

  it('stand on every land across the water, with more seeds the further out it is', () => {
    const { home, run } = start();
    run(1.2);
    for (const id of OUTER_IDS) {
      const there = home.wild.plants.filter((plant) => outerAt(plant) === id);
      expect(there.length, id).toBe(WILD[id].plants);
      for (const { crop } of there) expect(WILD[id].crops).toContain(crop);
    }
    const most = Math.max(...ISLET_IDS.map((id) => WILD[id].plants * WILD[id].gives[1]));
    const least = Math.min(...ISLE_IDS.map((id) => WILD[id].plants * WILD[id].gives[0]));
    expect(least).toBeGreaterThan(most);
    for (const crop of CROP_IDS)
      expect(
        ISLE_IDS.some((id) => WILD[id].crops.includes(crop)),
        crop,
      ).toBe(true);
  });

  it('are picked on the way past, and come back across the water after some nights', () => {
    const { home, player, run, heard } = start();
    run(1.2);
    const [plant] = home.wild.plants.filter((p) => !outerAt(p));
    home.hero.place(plant!);
    home.input.amount = 0.3;
    run(0.05);
    home.input.amount = 0;
    run(3);
    expect(heard).toContain('wildPicked');
    expect(player.stock.count('carrotseed')).toBe(FIRST_WILD.gives);
    expect(player.quests.times('wild')).toBe(1);

    const count = () => home.wild.plants.filter((p) => outerAt(p) === 'golden').length;
    home.wild.plants.splice(0, home.wild.plants.length, ...home.wild.plants.filter((p) => !outerAt(p)));
    home.wild.dawn();
    expect(count()).toBe(WILD.golden.back);
    for (let i = 0; i < 9; i++) home.wild.dawn();
    expect(count()).toBe(WILD.golden.plants);
  });

  it('come back at home only for someone who has nothing left of a crop', () => {
    const { home, player, run } = start();
    run(1.2);
    const atHome = () => home.wild.plants.filter((p) => !outerAt(p)).length;
    home.wild.plants.splice(0, home.wild.plants.length);
    player.stock.chest.carrotseed = 1;
    expect(home.wild.dawn()).toEqual([]);
    player.stock.chest.carrotseed = 0;
    expect(home.wild.dawn()).toEqual(['carrot']);
    expect(atHome()).toBe(FIRST_WILD.plants);
  });

  it('are still there after loading', () => {
    const { game, home, run } = start();
    run(1.2);
    const again = new Game(game.save(), new Rng(9));
    expect(again.home.wild.plants).toEqual(home.wild.plants);
  });
});

describe('seeds', () => {
  const has = (goods: object) => (s: GameState) => {
    s.player.stock.chest = goods;
    s.home.wild.first = [...CROP_IDS];
  };
  it('are used up, and the hero stops when they are gone', () => {
    const { home, player, run, heard } = start(has({ carrotseed: 2 }), [{}, {}, {}]);
    home.hero.place({ x: -9, z: 2.4 });
    home.fields.choose('carrot');
    run(30);
    expect(home.fields.beds.filter(({ soil }) => soil.crop === 'carrot')).toHaveLength(2);
    expect(player.stock.count('carrotseed')).toBe(0);
    expect(heard).toEqual(['hint']);
  });

  it.each([
    [false, 'carrot', HARVEST.crops],
    [true, 'carrotseed', HARVEST.seeds],
  ] as const)('one of them gives crops, and a crop gives seeds (%s)', (forSeeds, what, n) => {
    const { home, player, run } = start(has({ carrotseed: 1, carrot: 1 }), [{}]);
    home.hero.place({ x: -9, z: 2.4 });
    home.fields.choose('carrot', forSeeds);
    run(12);
    const [bed] = home.fields.beds;
    expect(bed!.soil).toMatchObject({ crop: 'carrot', seeds: forSeeds });
    const before = player.stock.count(what);
    Object.assign(bed!.soil, { left: 0, perfect: false });
    // One seed or crop of the other kind is still there, so stop before the bed is sown again.
    for (let i = 0; i < 400 && bed!.soil.crop; i++) run(DT);
    home.hero.place({ x: -9, z: 1 });
    for (let i = 0; i < 60 && player.stock.count(what) < before + n; i++) run(DT);
    expect(player.stock.count(what)).toBe(before + n);
  });

  it('come back when the player picks something else a moment later', () => {
    const { home, player, run } = start(
      (s) => {
        has({ carrotseed: 1, potatoseed: 1 })(s);
        atLevel(s, 4);
      },
      [{ tilled: true }],
    );
    home.hero.place({ x: -9, z: 2.4 });
    home.fields.choose('carrot');
    for (let i = 0; i < 600 && !home.fields.beds[0]!.soil.crop; i++) run(DT);
    expect(player.stock.count('carrotseed')).toBe(0);
    home.fields.choose('potato');
    expect([player.stock.count('carrotseed'), player.stock.count('potatoseed')]).toEqual([1, 0]);
    // Without seeds the bed is empty again.
    home.fields.choose('carrot', true);
    expect(home.fields.beds[0]!.soil).toMatchObject({ crop: null, tilled: true });
    expect(player.stock.count('potatoseed')).toBe(1);
  });

  it('have twice the room of their crop, which grows with it', () => {
    const stock = new Stock({ hasChest: true, chest: { carrot: 20 }, gems: 10 });
    const limits = (crop: CropId) => [stock.limit(crop), stock.limit(seedOf(crop))];
    expect(limits('carrot')).toEqual([STORAGE[0], STORAGE[0] * 2]);
    expect(stock.nextUpgrade('carrotseed')).toBeNull();
    expect(stock.upgrade('carrot')).toBe(true);
    expect(limits('carrot')).toEqual([STORAGE[1], STORAGE[1] * 2]);
  });
});

describe('the way to seeds', () => {
  it('leads to the wild carrots, and to planting a crop for whoever has one', () => {
    const { home, player, run } = start(
      (s) => {
        s.player.quests.done = ['flint', 'tree', 'pick', 'stone', 'room', 'bed', 'chest', 'sleep'];
        s.player.quests.done.push('smelt', 'forge', 'hoe', 'field', 'wild');
        s.player.quests.pinned = 'carrots';
      },
      [{ tilled: true }],
    );
    run(1.2);
    expect(home.guide.next()).toMatchObject({
      step: { do: 'wild', crop: 'carrot' },
      landmark: { type: 'wild' },
    });
    player.stock.chest.carrot = 1;
    expect(home.guide.next().step).toEqual({ do: 'replant', crop: 'carrot' });
    player.stock.chest.carrotseed = 1;
    expect(home.guide.next().step).toEqual({ do: 'sow', crop: 'carrot' });
  });
});
