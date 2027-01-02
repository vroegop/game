import { describe, expect, it } from 'vitest';
import { DEER, entries, FEATHERED, HUNT, QUARRIES, SHOT, STEALTH, WHITE_STAG } from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { angleDelta, distance, headingTo, type Vec2 } from '../math';
import { Rng } from '../rng';
import { wearing } from '../rules/items';
import { WildHen } from './catching';
import type { Deer } from './deer';
import { HOME_RIVER } from './island';
import { companiesOf, type Prey } from './prey';
import { inlandAt } from './sea';

const DT = 1 / 60;
/** Far from the first camp, by the river. */
const WILD = { x: 70, z: -60 };
type Seen = { [K in keyof GameEvents]: { type: K; event: GameEvents[K] } }[keyof GameEvents];

function start(change: (s: GameState) => void = () => undefined) {
  const state = newGame();
  Object.assign(state.player.items.worn, wearing({ axe: 2, bow: 2 }).worn);
  state.player.stock.pack.arrow = 20;
  state.home.loose = [];
  change(state);
  const events = new Emitter<GameEvents>();
  const heard: Seen[] = [];
  for (const type of [
    'huntRefused',
    'huntEnds',
    'preyHeard',
    'twigSnaps',
    'hunterSteps',
    'preyLooks',
    'huntNoticed',
    'preyFlees',
    'preyFell',
    'arrowMissed',
    'whiteStagBows',
    'bowSteady',
  ] as const)
    events.on(type, (event) => heard.push({ type, event } as Seen));
  const game = new Game(state, new Rng(5), events);
  const { home, player } = game;
  home.playing = true;
  home.hero.place(home.freeSpot(WILD));
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += DT) game.step(DT);
  };
  const of = (type: keyof GameEvents) => heard.filter((e) => e.type === type);
  /** Puts a deer in the open with the hero at a distance, at an angle from where it looks. */
  const meet = (away: number, angle = Math.PI, deer: Deer = home.deer.list[0]!.deer[0]!) => {
    const { x, z } = home.hero.position;
    for (const plant of [...home.plants.near.around({ x, z }, 30)])
      if (plant.type !== 'sapling') home.plants.remove(plant);
    for (const group of home.deer.list) if (group !== deer.group) group.at = { x: -400, z: 0 };
    for (const other of home.deer.all) if (other !== deer) other.body.place({ x: -400, z: 0 });
    deer.group.at = { x, z: z + away };
    deer.group.staysFor = 1e6;
    deer.body.place(deer.group.at, Math.PI + angle);
    deer.goal = null;
    deer.pose = 'idle';
    deer.stays = 1e6;
    home.stalk.turn(headingTo({ x, z }, deer.group.at) - home.stalk.look);
    return deer;
  };
  const push = (amount: number, heading: number) => Object.assign(home.input, { amount, heading });
  return { game, home, player, run, of, meet, push, stalk: home.stalk };
}

describe('deer', () => {
  it('live by the water, far from every campfire', () => {
    const { home } = start();
    for (const { at } of home.deer.list) {
      expect(inlandAt(at.x, at.z)).toBeGreaterThan(3);
      expect(HOME_RIVER.edge(at.x, at.z)).toBeLessThan(DEER.byWater + 4);
      for (const camp of home.camps.used) expect(distance(at, camp)).toBeGreaterThan(DEER.shy);
    }
  });
  it('run from a hero who comes close, faster than anybody can follow', () => {
    const { home, run, meet, of } = start();
    const deer = meet(DEER.startle - 1);
    home.input.amount = 0.5;
    run(0.1);
    home.input.amount = 0;
    expect(of('preyFlees')).toHaveLength(1);
    const from = { ...deer.body.position };
    run(2);
    expect(distance(from, deer.body.position)).toBeGreaterThan(6 * 2);
    run(20);
    expect(deer.flees).toBe(false);
    expect(distance(from, deer.body.position)).toBeGreaterThan(18);
  });
  it('wade slowly through the river', () => {
    const { home, run } = start();
    const deer = home.deer.list[0]!.deer[0]!;
    const point = HOME_RIVER.points.findLast((p) => distance(p, home.hero.position) < 45)!;
    const [a, b] = [1, -1].map((side) => HOME_RIVER.bank(point, side, 3)) as [Vec2, Vec2];
    deer.group.at = b;
    deer.body.place(a);
    deer.goal = b;
    deer.pose = 'walk';
    deer.stays = 60;
    let deepest = 0;
    for (let i = 0; i < 40; i++) {
      run(0.5);
      deepest = Math.max(deepest, deer.depth);
    }
    expect(deepest).toBeGreaterThan(0.9);
    expect(distance(deer.body.position, b)).toBeLessThan(DEER.roams + 4);
    expect(deer.depth).toBeLessThan(0.1);
  });
  it('are remembered until the morning, and then everybody is back', () => {
    const { game, home } = start();
    home.deer.list[1]!.deer[0]!.gone = true;
    const again = new Game(game.save(), new Rng(1), new Emitter<GameEvents>()).home.deer;
    expect(again.list[1]!.deer[0]!.gone).toBe(true);
    again.dawn();
    expect(again.list[1]!.deer[0]!.stands).toBe(true);
    expect(again.white.deer[0]!.stands).toBe(false);
  });
});

describe('a hunt', () => {
  it('needs a bow, arrows and some distance from home', () => {
    const { home, stalk, player } = start();
    home.hero.place({ x: 3, z: 3 });
    expect(stalk.start()).toBe('home');
    home.hero.place(WILD);
    player.stock.use('arrow', 20);
    expect(stalk.start()).toBe('arrows');
    const bare = start((s) => delete s.player.items.worn.bow);
    expect(bare.stalk.start()).toBe('bow');
  });
  it('always starts with somebody within earshot', () => {
    const { home, stalk, run, of } = start();
    expect(stalk.start()).toBeNull();
    const [nearest] = home.deer.by(home.hero.position);
    expect(distance(nearest!.at, home.hero.position)).toBeLessThan(HUNT.near[1] + 9);
    run(6);
    expect(of('preyHeard').length).toBeGreaterThan(0);
  });
  it('costs no time of the day, and ends on the way home', () => {
    const { home, stalk, run, player, push, of } = start();
    stalk.start();
    const { left } = player.energy;
    push(1, headingTo(home.hero.position, { x: 0, z: 0 }));
    run(4);
    expect(player.energy.left).toBe(left);
    home.hero.place({ x: 8, z: 3 });
    run(0.1);
    expect(stalk.active).toBe(false);
    expect(of('huntEnds')).toHaveLength(1);
  });
  it('goes wrong for who runs, and who sneaks up from behind gets close', () => {
    const loud = start();
    loud.stalk.start();
    loud.meet(16);
    loud.push(1, 0);
    loud.run(1.5);
    expect(loud.of('huntNoticed')).toHaveLength(1);

    const quiet = start();
    quiet.stalk.start();
    const deer = quiet.meet(13);
    quiet.home.wind.heading = Math.PI;
    quiet.push(0.35, 0);
    quiet.run(4);
    expect(quiet.of('huntNoticed')).toHaveLength(0);
    expect(distance(deer.body.position, quiet.home.hero.position)).toBeLessThan(8.5);
  });
  it('goes wrong in front of a deer where it is fine behind it', () => {
    const notices = (angle: number) => {
      const { stalk, meet, run, push, home } = start();
      stalk.start();
      const deer = meet(9, angle);
      home.wind.heading = Math.PI;
      push(0.3, 0);
      run(1.5);
      return deer.alarm;
    };
    expect(notices(Math.PI)).toBe(0);
    expect(notices(0)).toBeGreaterThan(0.5);
  });
  it('gives a second chance: who stands still is forgotten', () => {
    const { stalk, meet, run, push, of } = start();
    stalk.start();
    const deer = meet(11, 0);
    push(0.3, 0);
    for (let i = 0; i < 300 && !of('preyLooks').length; i++) run(DT);
    run(DT);
    expect(deer.pose).toBe('look');
    push(0, 0);
    run(8);
    expect(of('huntNoticed')).toHaveLength(0);
    expect(deer.alarm).toBe(0);
  });
  it('begins with a look at the closest deer', () => {
    const { home, stalk } = start();
    stalk.start();
    const { position } = home.hero;
    const way = headingTo(position, home.deer.by(position)[0]!.at);
    expect(angleDelta(stalk.look, way)).toBeCloseTo(0);
  });
  it('turns to where the thumb pushes, and a finger turns it at once', () => {
    const { home, stalk, run, push } = start();
    stalk.start();
    const before = stalk.look;
    home.input.across = 1;
    run(0.5);
    // Nobody turns who stands still.
    expect(stalk.look).toBe(before);
    push(0.4, before);
    run(0.5);
    // To the right is clockwise from above.
    expect(stalk.look).toBeCloseTo(before - STEALTH.turns / 2, 1);
    const { look, lookedAt } = stalk;
    stalk.turn(0.3);
    expect(stalk.look - look).toBeCloseTo(0.3);
    expect(stalk.lookedAt - lookedAt).toBeCloseTo(0.3);
  });
  it('has steps that are louder for who runs', () => {
    const steps = (amount: number) => {
      const { stalk, run, push, of } = start();
      stalk.start();
      push(amount, 0);
      run(1.5);
      return of('hunterSteps').map(({ event }) => (event as GameEvents['hunterSteps']).loud);
    };
    const [soft, loud] = [steps(0.3), steps(1)];
    expect(soft.length).toBeGreaterThan(0);
    expect(loud.length).toBeGreaterThan(soft.length);
    expect(Math.max(...soft)).toBeLessThan(Math.min(...loud) / 2);
  });
  it('has twigs that snap once', () => {
    const { stalk, home, run, push, of } = start();
    stalk.start();
    const [twig] = stalk.cover.twigs(home.hero.position, 30);
    home.hero.place({ x: twig!.x, z: twig!.z - 0.8 });
    push(0.4, 0);
    run(1.5);
    expect(of('twigSnaps')).toHaveLength(1);
    expect(stalk.cover.twigs(home.hero.position, 30)).not.toContain(twig);
  });
});

describe('a shot', () => {
  const aimed = (change?: (s: GameState) => void) => {
    const all = start(change);
    all.stalk.start();
    const deer = all.meet(7, Math.PI, all.home.deer.list[1]!.deer[0]);
    all.run(0.1);
    return { ...all, deer };
  };
  it('on the gold brings a stag down at once, and the others run', () => {
    const { stalk, run, deer, player, of, home } = aimed();
    expect(stalk.target).toBe(deer);
    expect(stalk.draw()).toBe(true);
    run(SHOT.draw + SHOT.swing / 2);
    stalk.loose();
    run(0.5);
    expect(of('preyFell')).toHaveLength(1);
    expect(deer.fallen).not.toBeNull();
    expect(player.xp.hunting).toBe(QUARRIES.stag.xp);
    expect(player.stock.count('arrow')).toBe(19);
    expect(player.quests.did('stag')).toBeTruthy();
    run(3);
    expect(deer.gone).toBe(true);
    const has = (good: 'venison' | 'hide' | 'antler') =>
      player.stock.count(good) + home.loose.filter((l) => l.what === good).length;
    expect([has('venison'), has('hide'), has('antler')]).toEqual([3, 1, 1]);
  });
  it('holds the bow still exactly while an arrow would hit, and says when that begins', () => {
    const { stalk, run, of } = aimed();
    stalk.draw();
    run(SHOT.draw + 0.05);
    expect(stalk.isSteady).toBe(false);
    expect(of('bowSteady')).toHaveLength(0);
    run(SHOT.swing / 2 - 0.05);
    expect(stalk.isSteady).toBe(true);
    expect(of('bowSteady')).toHaveLength(1);
    run(SHOT.swing / 2);
    expect(stalk.isSteady).toBe(false);
  });
  it('goes to the deer in the middle of the view', () => {
    const { stalk, run, deer, home } = aimed();
    stalk.turn(1);
    run(0.1);
    expect(stalk.target).toBeNull();
    const other = home.deer.list[0]!.deer[0]!;
    const { x, z } = home.hero.position;
    other.body.place({ x: x + Math.sin(0.9) * 6, z: z + Math.cos(0.9) * 6 }, 0.9);
    Object.assign(other, { goal: null, pose: 'idle', stays: 1e6 });
    run(0.1);
    expect(stalk.target).toBe(other);
    stalk.turn(-0.95);
    run(0.1);
    expect(stalk.target).toBe(deer);
  });
  it('finds the deer by itself once the string is pulled', () => {
    const { stalk, run, deer, home } = aimed();
    stalk.turn(SHOT.cone * 0.9);
    run(0.1);
    expect(stalk.draw()).toBe(true);
    run(1);
    const way = headingTo(home.hero.position, deer.body.position);
    expect(angleDelta(stalk.look, way)).toBeCloseTo(0, 1);
  });
  it('without a deer in view never leaves the string', () => {
    const { stalk, run, player } = aimed();
    stalk.turn(Math.PI);
    run(0.1);
    expect(stalk.canDraw).toBe(false);
    expect(stalk.draw()).toBe(true);
    run(SHOT.draw + SHOT.swing / 2);
    stalk.loose();
    run(0.2);
    expect(player.stock.count('arrow')).toBe(20);
  });
  it('beside the gold misses, and nobody is hurt', () => {
    const { stalk, run, deer, of, home, player } = aimed();
    stalk.draw();
    run(SHOT.draw + 0.05);
    stalk.loose();
    run(1);
    expect(of('arrowMissed')).toHaveLength(1);
    expect(deer.flees).toBe(true);
    expect(deer.stands).toBe(true);
    // The arrow broke.
    expect(player.stock.count('arrow')).toBe(19);
    expect(home.loose.some((l) => l.what === 'arrow')).toBe(false);
  });
  it('that is let go too soon costs nothing', () => {
    const { stalk, run, player, deer } = aimed();
    stalk.draw();
    run(SHOT.draw / 2);
    stalk.loose();
    run(0.5);
    expect(player.stock.count('arrow')).toBe(20);
    expect(deer.flees).toBe(false);
  });
});

describe('cows, sheep and hens in the wild', () => {
  const KINDS = ['cow', 'sheep', 'hen'] as const;
  const firstOf = (home: Game['home'], who: (typeof KINDS)[number]): readonly Prey[] =>
    who === 'cow'
      ? home.herds.list[0]!.cows
      : who === 'sheep'
        ? home.catching.pairs[0]!.sheep
        : home.catching.flocks[0]!;
  /** A hunter in an empty wood with one of them, and the rest of its company beside it. */
  const before = (who: (typeof KINDS)[number], away = 6, change?: (s: GameState) => void) => {
    const all = start(change);
    const { home, stalk, run, meet } = all;
    stalk.start();
    meet(300);
    const members = firstOf(home, who);
    for (const { members: others } of companiesOf(home))
      if (!others.includes(members[0]!)) for (const other of others) other.body.place({ x: -400, z: 0 });
    const { x, z } = home.hero.position;
    for (const [i, one] of members.entries()) {
      one.body.place({ x: x + i * 1.5, z: z + away }, 0);
      if (one instanceof WildHen) one.at = { x, z: z + away };
      Object.assign(one, { goal: null, pose: 'idle', stays: 1e6 });
    }
    stalk.turn(-stalk.look);
    run(1 / 30);
    return { ...all, one: members[0]!, members };
  };
  const shoot = ({ stalk, run }: ReturnType<typeof before>) => {
    expect(stalk.draw()).toBe(true);
    run(SHOT.draw + SHOT.swing / 2);
    stalk.loose();
    run(0.5);
  };
  it.each(KINDS)('fall at once (%s), leave what they give, and the others run', (who) => {
    const all = before(who);
    const { stalk, home, player, one, members, of, run } = all;
    expect(stalk.target).toBe(one);
    shoot(all);
    expect(of('preyFell')).toHaveLength(1);
    expect(one.fallen).not.toBeNull();
    expect(members.slice(1).every((other) => other.stands)).toBe(true);
    expect(of('preyFlees').some(({ event }) => (event as GameEvents['preyFlees']).who === who)).toBe(true);
    expect(player.xp.hunting).toBe(QUARRIES[who].xp);
    expect(player.quests.did(QUARRIES[who].deed)).toBeTruthy();
    run(3);
    expect(one.stands).toBe(false);
    for (const [good, n] of entries(QUARRIES[who].gives))
      expect(player.stock.count(good) + home.loose.filter((l) => l.what === good).length, good).toBe(n);
  });
  it.each(KINDS)('run from who comes too close and too loud (%s)', (who) => {
    const { push, run, of } = before(who, 9);
    push(1, 0);
    run(3);
    expect(of('preyFlees').some(({ event }) => (event as GameEvents['preyFlees']).who === who)).toBe(true);
  });
  it('notice a hunter later than deer do', () => {
    const wait = (who: 'hen' | 'deer') => {
      const all = who === 'hen' ? before('hen', 10) : start();
      if (who === 'deer') {
        all.stalk.start();
        all.meet(10, 0);
      } else for (const hen of all.home.catching.flocks[0]!) hen.body.place(hen.body.position, Math.PI);
      let seconds = 0;
      all.push(0.4, 0);
      while (!all.of('preyFlees').length && seconds < 20) {
        all.run(0.1);
        seconds += 0.1;
      }
      return seconds;
    };
    expect(wait('hen')).toBeGreaterThan(wait('deer'));
  });
  it('are shot from further away with feathered arrows, which go first', () => {
    const away = SHOT.reach * ((1 + FEATHERED.further) / 2);
    const plain = before('cow', away);
    expect(plain.stalk.canDraw).toBe(false);
    const all = before('cow', away, (s) => (s.player.stock.pack.featherarrow = 2));
    expect(all.stalk.canDraw).toBe(true);
    shoot(all);
    expect(all.of('preyFell')).toHaveLength(1);
    expect([all.player.stock.count('featherarrow'), all.player.stock.count('arrow')]).toEqual([1, 20]);
  });
});

describe('the white stag', () => {
  it('comes on some mornings to who knows how to hunt, and is never a target', () => {
    const { home, player, stalk, run, of } = start();
    const isThere = () => {
      let mornings = 0;
      for (let day = 0; day < 40; day++) {
        player.energy.nights += 1;
        home.deer.dawn();
        if (home.deer.white.deer[0]!.stands) mornings += 1;
      }
      return mornings;
    };
    expect(isThere()).toBe(0);
    player.gain('hunting', 20_000);
    const mornings = isThere();
    expect(mornings).toBeGreaterThan(3);
    expect(mornings).toBeLessThan(20);

    const [stag] = home.deer.white.deer;
    stag!.gone = false;
    stalk.start();
    const { x, z } = home.hero.position;
    stag!.body.place({ x, z: z + WHITE_STAG.bows - 0.5 }, 0);
    run(0.1);
    expect(stalk.target?.isWhite).not.toBe(true);
    expect(of('whiteStagBows')).toHaveLength(1);
    run(4);
    expect(stag!.gone).toBe(true);
    expect(
      player.stock.count('silverantler') + home.loose.filter((l) => l.what === 'silverantler').length,
    ).toBe(1);
  });
});
