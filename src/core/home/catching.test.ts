import { describe, expect, it } from 'vitest';
import { HEN, LASSO, LIVESTOCK, SHEEP, WILD_HENS, WILD_SHEEP, type LivestockId } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, headingTo, type Vec2 } from '../math';
import { Rng } from '../rng';
import { snap } from '../rules/grid';
import { newAnimal, newBarn } from '../rules/livestock';
import { findPath } from '../rules/path';
import { defaultSave, parseSave } from '../save/schema';
import type { WildHen } from './catching';
import { whoIn } from './livestock';
import { settledInland } from './island';

const DT = 1 / 60;
function start(homes: readonly LivestockId[] = [], change: (s: GameState) => void = () => undefined) {
  const state = newGame();
  state.home.loose = [];
  state.player.xp.farming = 6000;
  const spots = { hen: [-7, -5], sheep: [7, -3], cow: [-9, 7] } as const;
  for (const who of homes)
    state.home.pieces.push({
      id: LIVESTOCK[who].home,
      ...snap('thing', spots[who][0], spots[who][1], 0),
      barn: newBarn(),
    });
  change(state);
  const events = new Emitter<GameEvents>();
  const heard: (keyof GameEvents)[] = [];
  for (const type of [
    'henCaught',
    'henSlips',
    'henEscapes',
    'animalCaught',
    'ropeSlips',
    'cowStays',
    'catchRefused',
  ] as const)
    events.on(type, () => heard.push(type));
  const game = new Game(state, new Rng(5), events);
  const { home, player } = game;
  home.playing = true;
  const { catching, hero, pens, livestock } = home;
  const run = (seconds: number, each: () => void = () => undefined) => {
    for (let t = 0; t < seconds; t += DT) {
      each();
      game.step(DT);
    }
  };
  /** Steers the hero, as a thumb would. */
  const walk = (to: Vec2 | null, amount = 1) => {
    home.input.amount = to ? amount : 0;
    if (to) home.input.heading = headingTo(hero.position, to);
  };
  const rest = () => walk(null);
  const gapTo = (hen: WildHen) => distance(hen.body.position, hero.position);
  /** Runs after the closest hen of a flock, and grabs at the right moment, or `early`. Returns the seconds. */
  const chase = (most: number, early = false): number => {
    const hens = catching.hens.filter(({ flock }) => flock === 0);
    const at = hens[0]!.at;
    hero.place({ x: at.x + 1, z: at.z + 6 });
    let t = 0;
    for (; t < most && !catching.carried; t += DT) {
      const [hen] = hens.filter(({ gone }) => !gone).sort((a, b) => gapTo(a) - gapTo(b));
      walk(catching.ring?.hen.body.position ?? catching.chased?.body.position ?? hen!.body.position);
      if (catching.ring && (early ? catching.ring.left < 0.8 : catching.isRight)) home.accept();
      game.step(DT);
    }
    rest();
    return t;
  };
  const barnOf = (who: LivestockId) => livestock.barns.find((barn) => whoIn(barn) === who)!;
  return { game, home, player, catching, hero, pens, livestock, heard, run, walk, rest, chase, barnOf };
}

describe('wild animals', () => {
  it('live on open dry land', () => {
    const { catching, home } = start();
    expect(catching.hens).toHaveLength(WILD_HENS.reduce((sum, { hens }) => sum + hens, 0));
    for (const { body } of [...catching.hens, ...catching.pairs.flatMap(({ sheep }) => sheep)]) {
      expect(home.isBlocked(body.position, 0.25)).toBe(false);
      expect(settledInland(body.position.x, body.position.z)).toBeGreaterThan(1.9);
    }
    catching.pairs.forEach(({ sheep }, i) => {
      const [x, z] = WILD_SHEEP[i]!;
      expect(distance(sheep[0].body.position, { x, z })).toBeLessThan(4);
    });
  });
});

describe('a wild hen', () => {
  it('beats its wings first, and hops once for as long as a tap is right', () => {
    const { catching, hero, home, run, walk, rest } = start();
    const hen = catching.hens[0]!;
    const seen: string[] = [];
    home.events.on('henHops', () => seen.push('hops'));
    hero.place({ x: hen.body.position.x + 1, z: hen.body.position.z + 1 });
    run(6, () => {
      if (seen.includes('over')) return rest();
      walk(catching.ring?.hen.body.position ?? hen.body.position);
      const now = catching.isRight ? 'right' : catching.isNearlyRight ? 'flutters' : null;
      if (now && seen.at(-1) !== now) seen.push(now);
      if (!catching.ring && seen.length) seen.push('over');
    });
    expect(seen.slice(0, 4)).toEqual(['flutters', 'hops', 'right', 'over']);
  });
  it('is caught by who stays behind it and taps at the right moment', () => {
    const { chase, catching, heard } = start(['hen']);
    const seconds = chase(40);
    expect(catching.carried).not.toBeNull();
    expect(seconds).toBeGreaterThan(2);
    expect(seconds).toBeLessThan(20);
    expect(heard).toEqual(['henCaught']);
  });
  it('gets away from who taps too early, and the hero lies down for a moment', () => {
    const { chase, catching, heard, home } = start(['hen']);
    chase(15, true);
    expect(catching.carried).toBeNull();
    expect(heard.filter((type) => type === 'henSlips').length).toBeGreaterThan(0);
    expect(home.player.xp.farming).toBe(6000);
  });
  it('jumps out of the arms when the hero catches another one, and runs', () => {
    const { catching, hero, run, heard } = start(['hen']);
    const [one, other] = catching.hens;
    one!.gone = true;
    catching.carried = one!;
    hero.place({ x: other!.body.position.x + 1, z: other!.body.position.z });
    catching.ring = { hen: other!, left: 0 };
    catching.grab();
    expect([catching.carried, other!.gone, one!.gone]).toEqual([other, true, false]);
    expect(distance(one!.body.position, hero.position)).toBeLessThan(2);
    run(1.5);
    expect(distance(one!.body.position, hero.position)).toBeGreaterThan(4);
    expect(catching.carried).toBe(other);
    expect(heard).toContain('henEscapes');
  });
  it('runs around its own place, and calms down when nobody is after it', () => {
    const { catching, hero, walk, run, rest } = start();
    const hen = catching.hens[0]!;
    hero.place({ x: hen.body.position.x + 2, z: hen.body.position.z });
    let far = 0;
    run(20, () => {
      walk(hen.body.position, 0.75);
      far = Math.max(far, distance(hen.body.position, hen.at));
    });
    expect(far).toBeGreaterThan(HEN.circle - 3);
    expect(far).toBeLessThan(HEN.circle + 5);
    hero.place({ x: hen.at.x + 25, z: hen.at.z });
    rest();
    run(9);
    expect(hen.ran).toBeNull();
    expect(catching.isGoing).toBe(false);
  });
  it('lets somebody close who walks slowly', () => {
    const far = (amount: number) => {
      const { catching, hero, walk, run } = start();
      const hen = catching.hens[0]!;
      hero.place({ x: hen.body.position.x, z: hen.body.position.z + 6 });
      let gap = 0;
      run(12, () => {
        walk(hen.body.position, amount);
        if (hen.ran === null) gap = distance(hero.position, hen.body.position);
      });
      return gap;
    };
    expect(far(0.35)).toBeLessThan(far(1) - 1);
  });
  it('keeps both hands full until it is down, in its pen or anywhere', () => {
    const { chase, catching, home, run, hero, pens, barnOf, livestock } = start(['hen']);
    chase(40);
    const hen = catching.carried!;
    expect(home.offer).toMatchObject({ id: 'setdown' });
    home.openBuilder();
    expect(home.builder.active).toBe(false);
    run(3);
    expect(home.target).toBeNull();
    home.accept();
    expect([catching.carried, hen.gone]).toEqual([null, false]);
    expect(distance(hen.body.position, hero.position)).toBeLessThan(1);
    // Once more, and then into the pen, where it gets down by itself.
    catching.carried = hen;
    hen.gone = true;
    const barn = barnOf('hen');
    const [x, z] = pens.of(barn)!.squares[1]!;
    hero.place({ x, z });
    run(1);
    expect(catching.carried).toBeNull();
    expect(livestock.of(barn)).toHaveLength(1);
    expect(distance(livestock.of(barn)[0]!.body.position, { x, z })).toBeLessThan(2.5);
    expect(hen.gone).toBe(true);
  });
  it('goes into a full pen too, until that holds twice as many', () => {
    const { catching, pens, hero, run, barnOf, livestock, heard, home } = start(['hen']);
    const barn = barnOf('hen');
    const { room, most } = pens.roomOf(barn);
    const rng = new Rng(1);
    while (barn.barn.animals.length < room)
      barn.barn.animals.push(newAnimal('hen', 0, barn.barn.animals, rng));
    livestock.version += 1;
    const [x, z] = pens.of(barn)!.squares[1]!;
    hero.place({ x, z });
    for (const hen of catching.hens.slice(0, most - room)) {
      catching.carried = hen;
      hen.gone = true;
      run(0.6);
    }
    expect(barn.barn.animals).toHaveLength(most);
    catching.carried = catching.hens.at(-1)!;
    catching.carried.gone = true;
    run(1);
    home.accept();
    expect(catching.carried).not.toBeNull();
    expect(heard.at(-1)).toBe('catchRefused');
  });
});

describe('a cow on a rope', () => {
  /** The hero stands beside a cow in front of the gate of the cow shed. */
  function beside() {
    const all = start(['cow']);
    const { home, pens, barnOf, hero } = all;
    const cow = home.herds.list[0]!.cows[0]!;
    const gate = pens.of(barnOf('cow'))!.gate!;
    const out = (k: number) => ({ x: gate.x + gate.out.x * k, z: gate.z + gate.out.z * k });
    const at = out(5);
    cow.body.place(at);
    hero.place({ x: at.x - gate.out.z * 2, z: at.z + gate.out.x * 2 });
    return { ...all, cow, gate, out };
  }
  it('follows the hero through the gate, and lives there', () => {
    const { catching, cow, run, walk, rest, out, hero, livestock, barnOf, player, heard, home } = beside();
    expect(catching.throwAt(cow)).toBe(true);
    run(LASSO.flies + 0.1);
    // Whatever the quest is, the arrow shows the way to the pen.
    expect(home.guide.next()).toMatchObject({
      landmark: { type: 'pen', at: { x: out(0).x, z: out(0).z } },
      step: { do: 'bringin', who: 'cow' },
    });
    const way = [out(4), out(1.2), out(-3)];
    run(14, () => {
      if (way.length > 1 && distance(hero.position, way[0]!) < 0.4) way.shift();
      if (!catching.led || distance(hero.position, way[0]!) < 0.4) rest();
      else walk(way[0]!, 0.8);
    });
    expect(catching.led).toBeNull();
    expect(livestock.of(barnOf('cow'))).toHaveLength(1);
    expect(cow.gone).toBe(true);
    expect(barnOf('cow').barn.animals[0]!.coat).toBe(cow.coat);
    expect(player.quests.did('homecow')).toBeTruthy();
    expect(heard).toEqual(['animalCaught']);
  });
  it('walks in by itself once the hero stands in the pen', () => {
    const { catching, cow, run, out, hero, home, livestock, barnOf } = beside();
    catching.throwAt(cow);
    run(LASSO.flies + 0.1);
    for (let k = 3; k >= -0.5; k -= 0.25) {
      hero.place(out(k));
      run(0.1);
    }
    expect(home.pens.inside).toBe(barnOf('cow'));
    run(3);
    expect(livestock.of(barnOf('cow'))).toHaveLength(1);
  });
  it('stays close behind, and the rope only slips when they are far apart', () => {
    const { catching, cow, run, walk, hero, heard, home } = beside();
    catching.throwAt(cow);
    const from = { ...hero.position };
    const way = findPath(home.ground, home.freeSpot(from), home.freeSpot({ x: from.x + 24, z: from.z + 6 }))!;
    run(6, () => {
      while (way.length > 1 && distance(way[0]!, hero.position) < 0.6) way.shift();
      walk(way[0]!);
    });
    expect(distance(hero.position, from)).toBeGreaterThan(12);
    expect(distance(hero.position, cow.body.position)).toBeLessThan(LASSO.rope + 2.5);
    hero.place({ x: hero.position.x + 30, z: hero.position.z });
    run(0.1);
    expect(catching.led).toBeNull();
    expect(heard).toEqual(['ropeSlips']);
    expect(cow.stands).toBe(true);
  });
  it('stays in the wild without a cow shed, and says why', () => {
    const { home, catching, heard } = start();
    expect(catching.throwAt(home.herds.list[0]!.cows[0]!)).toBe(false);
    expect(heard).toEqual(['cowStays']);
  });
});

describe('wild sheep', () => {
  it('walk straight away from the hero, stop when nobody is close, and stay there', () => {
    const { game, catching, hero, run, walk, rest } = start();
    const pair = catching.pairs[1]!;
    const [a] = pair.sheep;
    const before = { ...a.body.position };
    hero.place({ x: before.x, z: before.z + SHEEP.starts - 0.3 });
    run(4, () => walk(a.body.position, 0.7));
    rest();
    expect(distance(a.body.position, before)).toBeGreaterThan(5);
    hero.place({ x: 0, z: 6 });
    run(3);
    expect(pair.goes).toBe('no');
    const save = defaultSave();
    Object.assign(save, game.save());
    const again = new Game(parseSave(JSON.parse(JSON.stringify(save))), new Rng(1));
    expect(distance(again.home.catching.pairs[1]!.sheep[0].body.position, a.body.position)).toBeLessThan(0.1);
    again.home.catching.dawn();
    expect(distance(again.home.catching.pairs[1]!.sheep[0].body.position, a.body.position)).toBeLessThan(0.1);
  });
  it('run ahead when somebody comes too close', () => {
    const { catching, hero, run } = start();
    const pair = catching.pairs[1]!;
    const { position } = pair.sheep[0].body;
    hero.place({ x: position.x + 1, z: position.z + 1.1 });
    run(0.5);
    expect(pair.goes).toBe('runs');
    run(2);
    expect(distance(hero.position, position)).toBeGreaterThan(5);
  });
  it.each([
    [0, -3, -9],
    [1, -3, -9],
    [0, 9, -1],
    [1, 9, -1],
  ])('pair %i goes home with who stays behind it, to a pen at %i, %i', (number, x, z) => {
    const { catching, home, hero, pens, run, walk, rest, livestock, player } = start([], ({ home: state }) =>
      state.pieces.push({ id: 'sheepfold', ...snap('thing', x, z, 0), barn: newBarn() }),
    );
    const barn = livestock.barns[0]!;
    const gate = pens.of(barn)!.gate!;
    const beyond = (k: number) => ({ x: gate.x + gate.out.x * k, z: gate.z + gate.out.z * k });
    const pair = catching.pairs[number]!;
    const middle = () => {
      const left = pair.sheep.filter(({ gone }) => !gone).map(({ body }) => body.position);
      return {
        x: left.reduce((sum, at) => sum + at.x, 0) / left.length,
        z: left.reduce((sum, at) => sum + at.z, 0) / left.length,
      };
    };
    const first = middle();
    hero.place({ x: first.x - 4, z: first.z });
    let [way, mine]: Vec2[][] = [[], []];
    let steps = 0;
    run(40, () => {
      if (pair.sheep.every(({ gone }) => gone)) return rest();
      const now = middle();
      const isClose = distance(now, beyond(1.5)) < 2.5;
      if (steps % 40 === 0) way = findPath(home.ground, home.freeSpot(now), home.freeSpot(beyond(1.5))) ?? [];
      const to = isClose ? beyond(-2) : (way!.find((at) => distance(at, now) > 2.5) ?? beyond(1.5));
      // Behind them, and a bit further away when they have to go slowly.
      const back = headingTo(to, now);
      const gap = isClose ? 4.2 : 3.4;
      const spot = home.freeSpot({ x: now.x + Math.sin(back) * gap, z: now.z + Math.cos(back) * gap });
      const off = distance(spot, hero.position);
      if (steps++ % 20 === 0) mine = findPath(home.ground, home.freeSpot(hero.position), spot) ?? [];
      while (mine!.length > 1 && distance(mine![0]!, hero.position) < 0.6) mine!.shift();
      if (off < 0.15) rest();
      else walk(off > 2 && mine!.length > 1 ? mine![0]! : spot, Math.min(1, 0.3 + off * 0.5));
    });
    expect(livestock.of(barn)).toHaveLength(2);
    expect(player.quests.did('catchsheep')).toBeTruthy();
  });
  it('come back to where they lived some nights after they moved in', () => {
    const { catching } = start();
    const pair = catching.pairs[0]!;
    for (const sheep of pair.sheep) sheep.gone = SHEEP.returns;
    for (let night = 1; night < SHEEP.returns; night++) catching.dawn();
    expect(pair.sheep.every(({ gone }) => gone > 0)).toBe(true);
    catching.dawn();
    for (const { gone, body } of pair.sheep) {
      expect(gone).toBe(0);
      expect(distance(body.position, pair.home)).toBeLessThan(5);
    }
  });
});
