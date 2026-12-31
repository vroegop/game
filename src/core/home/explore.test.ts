import { describe, expect, it } from 'vitest';
import {
  HOME_REGIONS,
  LANDMARK_IDS,
  ROCKS,
  VEIN,
  VILLAGE_GROUND,
  WAYSTONE,
  WAYSTONE_IDS,
  waystoneAt,
} from '../data';
import { Emitter } from '../events';
import { Game, newGame, type GameState } from '../game';
import type { GameEvents } from '../gameEvents';
import { distance, type Vec2 } from '../math';
import { Rng } from '../rng';
import { findPath } from '../rules/path';
import { HOME_ISLAND, HOME_RIVER, settledInland, START } from './island';
import { footprint, homeLayout, layHome, LANDMARK_SPOTS, regionAt } from './layout';

const layout = homeLayout();
function start(state: GameState = newGame()) {
  const events = new Emitter<GameEvents>();
  const game = new Game(state, new Rng(1), events);
  game.home.playing = true;
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) game.step(1 / 60);
  };
  const go = (to: Vec2, seconds = 0.1) => {
    game.home.hero.place(to);
    run(seconds);
  };
  return { game, home: game.home, events, run, go };
}

describe('Homestead Isle', () => {
  it('is the same every time', () => {
    expect(layHome()).toEqual(layout);
  });

  it('has trees and rocks on dry land, and nothing inside a hill', () => {
    const { trees, rocks, scenery } = layout;
    const hills = scenery.flatMap(footprint);
    for (const thing of [...trees, ...rocks]) {
      expect(HOME_ISLAND.inland(thing.x, thing.z)).toBeGreaterThan(2);
      expect(HOME_RIVER.edge(thing.x, thing.z)).toBeGreaterThan(0);
      expect(hills.every((hill) => distance(hill, thing) > hill.r)).toBe(true);
    }
  });

  it('keeps the old part as it was, because saves count its trees and rocks', () => {
    // A changed number here means that trees come back or disappear in the saves of players.
    const sum = (list: readonly { x: number; z: number }[]) =>
      list.reduce((all, { x, z }) => (all * 31 + Math.round(x * 100) * 7 + Math.round(z * 100)) % 1e9, 0);
    expect([sum(layout.trees.slice(0, 1033)), sum(layout.rocks.slice(0, 168))]).toEqual([
      84697977, -815979451,
    ]);
    expect([sum(layout.trees.slice(0, 2500)), sum(layout.rocks.slice(0, 377))]).toEqual([
      768369256, -203199122,
    ]);
  });

  it('holds enough ore for everything there is to forge, and more', () => {
    const { trees, rocks } = layout;
    const holds = (kind: keyof typeof ROCKS) =>
      rocks
        .filter((r) => r.kind === kind)
        .reduce((sum, r) => sum + ROCKS[kind].yields * (r.size > 1 ? VEIN.yields : 1), 0);
    expect(trees.length).toBeGreaterThan(800);
    expect(holds('ore')).toBeGreaterThan(200);
    expect(holds('iron')).toBeGreaterThan(120);
    expect(holds('tin')).toBeGreaterThan(60);
    const regions = new Set(rocks.map((r) => regionAt(r.x, r.z)));
    expect([...regions].sort()).toEqual([...HOME_REGIONS].sort());
  });

  it('has tin around the camp, and iron only on the outskirts', () => {
    const away = (kind: string) =>
      Math.min(...layout.rocks.filter((r) => r.kind === kind).map((r) => distance(r, START)));
    expect(away('ore')).toBeLessThan(25);
    expect(away('tin')).toBeLessThan(35);
    expect(away('iron')).toBeGreaterThan(90);
  });

  it('lets the player walk to every landmark', () => {
    const { ground } = start().home;
    for (const { fire } of Object.values(LANDMARK_SPOTS)) {
      const to = ground.freeSpot({ x: fire.x, z: fire.z + 1.6 }, 4)!;
      expect(findPath(ground, START, to, 400_000), `to ${fire.x}, ${fire.z}`).not.toBeNull();
    }
  });
});

describe('exploring', () => {
  it('fills in the map around the player, and saves it', () => {
    const { game, home, go } = start();
    const count = () => home.explorer.seen.reduce((sum, seen) => sum + seen, 0);
    const before = count();
    expect(before).toBeGreaterThan(5);
    go(LANDMARK_SPOTS.oak.fire);
    expect(count()).toBeGreaterThan(before * 1.7);

    const { map } = game.save().home;
    expect(map.seen).toHaveLength(home.explorer.seen.length / 4);
    const again = start({ ...newGame(), home: { ...newGame().home, map } });
    expect([...again.home.explorer.seen]).toEqual([...home.explorer.seen]);
  });

  it('counts every landmark once, and pays for all of them', () => {
    const { game, home, events, go } = start();
    const found: string[] = [];
    events.on('landmarkFound', ({ id }) => found.push(id));
    expect(home.explorer.missing[0]).toBe('lighthouse');
    for (const id of [...LANDMARK_IDS, 'mill', 'oak'] as const) go(LANDMARK_SPOTS[id].fire);
    expect(found).toEqual(LANDMARK_IDS);
    expect(home.explorer.missing).toEqual([]);
    expect(game.player.quests.quest('landmarks').count).toBe(5);
  });

  it('wakes an old stone once, which shows the land around it', () => {
    const { game, home, events, go } = start();
    const at = waystoneAt('fjord');
    const beyond = { x: at.x + 60, z: at.z };
    const found: string[] = [];
    events.on('waystoneFound', ({ id }) => found.push(id));
    expect(home.explorer.knows(beyond)).toBe(false);
    for (const to of [at, START, at]) go({ x: to.x + 2, z: to.z + 2 });
    expect(found).toEqual(['fjord']);
    expect(home.explorer.knows(beyond)).toBe(true);
    expect(home.explorer.asleep).not.toContain('fjord');
    expect(game.player.stock.gems).toBe(WAYSTONE.gems);
    expect(game.save().home.map.stones).toEqual(['fjord']);
  });
  it('keeps the ground of the village open and dry', () => {
    const { x, z, radius } = VILLAGE_GROUND;
    for (const thing of [...layout.trees, ...layout.rocks, ...layout.scenery.flatMap(footprint)])
      expect(distance(thing, VILLAGE_GROUND)).toBeGreaterThan(radius);
    for (let a = 0; a < Math.PI * 2; a += 0.1) {
      const at = [x + Math.cos(a) * 40, z + Math.sin(a) * 40] as const;
      expect(settledInland(...at)).toBeGreaterThan(1);
      expect(HOME_RIVER.edge(...at)).toBeGreaterThan(5);
    }
  });
  it('has old stones on open ground, far inland', () => {
    const { ground } = start().home;
    for (const id of WAYSTONE_IDS) {
      const { x, z } = waystoneAt(id);
      expect(settledInland(x, z), id).toBeGreaterThan(8);
      expect(ground.freeSpot({ x: x + 1.7, z: z + 1.7 }, 3), id).not.toBeNull();
    }
  });

  it('names a new region once, after a few steps in it', () => {
    const { events, go } = start();
    const names: [string, boolean][] = [];
    events.on('regionEntered', ({ region, isNew }) => names.push([region, isNew]));
    go({ x: -14, z: -64 }, 0.5);
    expect(names).toEqual([]);
    go({ x: -14, z: -64 }, 2);
    expect(names).toEqual([['pines', true]]);
    go(START, 3);
    go({ x: -14, z: -64 }, 3);
    expect(names.filter(([region]) => region === 'pines')).toHaveLength(1);
  });
});
