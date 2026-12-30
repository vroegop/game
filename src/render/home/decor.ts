import { CAMP, HOME_ISLAND, HOME_RIVER, onLand, SEAT } from '../../core/home/island';
import { FORD_LENGTH } from '../../core/home/river';
import { GATE } from '../../core/data';
import { Rng } from '../../core/rng';
import { inRoom, snap } from '../../core/rules/grid';
import { flower, hearth, toadstool, Flame } from '../craft/nature';
import type { Flock } from '../engine/flock';
import { frame, now, random } from '../engine/frame';
import { build, type Part } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

type Spot = [x: number, y: number, z: number, turn: number, size: number];

/** Grass, flowers, the camp and the boat: everything that is only there to look nice. */
export function decor(stage: Stage): View {
  const { models, root } = stage;
  const rng = new Rng(77);
  const spots = (count: number, smallest: number, largest: number): Spot[] => {
    const list: Spot[] = [];
    for (let i = 0; i < count * 6 && list.length < count; i++) {
      const [x, z] = [rng.range(-28, 28), rng.range(-28, 28)];
      const open =
        onLand(x, z, 0.885, 0.4) &&
        Math.hypot(x - CAMP.x, z - CAMP.z) > 1.6 &&
        Math.hypot(x - GATE.x, z - GATE.z) > 2;
      if (open) list.push([x, 0, z, rng.range(0, Math.PI * 2), rng.range(smallest, largest)]);
    }
    return list;
  };
  const plants: { flock: Flock; spot: Spot; slot: number }[] = [];
  const scatter = (parts: readonly Part[], list: Spot[], cast = false) => {
    const flock = stage.flock(parts, { room: list.length, cast });
    for (const spot of list) plants.push({ flock, spot, slot: flock.add(...spot) });
  };
  /** Nothing grows through a floor or a bed. */
  let mown = -1;
  const mow = () => {
    const { pieces } = stage.game.home;
    if (pieces.version === mown) return;
    mown = pieces.version;
    for (const { flock, spot, slot } of plants) {
      const [x, , z] = spot;
      const covered =
        (['floor', 'thing'] as const).some((kind) => pieces.at(snap(kind, x, z, 0).key)) ||
        pieces.rooms.some((room) => inRoom(room, { x, z }));
      if (covered) flock.hide(slot);
      else flock.set(slot, ...spot);
    }
  };
  /** Along the water, where more grows. */
  const banks = (count: number, off: number, smallest: number, largest: number): Spot[] =>
    Array.from({ length: count }, () => {
      const point = rng.pick(HOME_RIVER.points);
      const { x, z } = HOME_RIVER.bank(point, rng.chance(0.5) ? 1 : -1, rng.range(0.08, off));
      return [x, 0, z, rng.range(0, Math.PI * 2), rng.range(smallest, largest)] satisfies Spot;
    }).filter(
      ([x, , z]) =>
        HOME_ISLAND.contains(x, z, 0.885) &&
        HOME_RIVER.fords.every((f) => Math.hypot(f.x - x, f.z - z) > FORD_LENGTH / 2 + f.half * 0.8),
    );
  scatter(models.parts('grass'), spots(180, 0.55, 1.05));
  scatter(models.parts('grassTall'), [...spots(56, 0.45, 0.8), ...banks(56, 0.5, 0.5, 0.95)]);
  scatter(models.parts('bush'), spots(16, 1, 1.7), true);
  scatter(models.parts('pebble'), [...spots(18, 0.4, 0.9), ...banks(46, 0.35, 0.3, 0.75)], true);
  scatter(toadstool(), spots(16, 0.7, 1.3));
  // Flowers grow in patches.
  for (const petal of palette.petals) {
    const list: Spot[] = [];
    for (const [x, , z] of spots(6, 1, 1))
      for (let i = 0; i < 7; i++) {
        const [angle, d] = [rng.range(0, Math.PI * 2), rng.range(0, 1.6)];
        const [u, v] = [x + Math.cos(angle) * d, z + Math.sin(angle) * d];
        if (onLand(u, v, 0.88, 0.3)) list.push([u, 0, v, rng.range(0, 6.28), rng.range(0.8, 1.3)]);
      }
    scatter(flower(petal), list);
  }

  const fire = build(hearth());
  fire.position.set(CAMP.x, 0, CAMP.z);
  const flame = new Flame();
  flame.object.position.set(CAMP.x, 0.25, CAMP.z);
  flame.object.scale.setScalar(1.05);
  stage.halo({ x: CAMP.x, y: 0.8, z: CAMP.z }, palette.fire, 5.5, true);
  const seat = models.make('woodLog', 1.05);
  seat.position.set(SEAT.x, 0, SEAT.z);
  seat.rotation.y = 0.2;
  const boat = models.make('boat', 6);
  const off = HOME_ISLAND.coast(0.82) + 1.6;
  boat.position.set(Math.cos(0.82) * off, -0.6, Math.sin(0.82) * off);
  boat.rotation.y = 0.6;
  root.add(fire, flame.object, seat, boat);

  return {
    update() {
      const { time } = frame;
      flame.update();
      mow();
      boat.position.y = -0.62 + Math.sin(time * 1.2) * 0.06;
      boat.rotation.z = Math.sin(time * 0.9) * 0.03;
      if (now(9)) {
        const at = { x: CAMP.x + random(-0.2, 0.2), y: 0.9, z: CAMP.z + random(-0.2, 0.2) };
        const velocity = [random(-0.3, 0.3), random(1, 2.2), random(-0.3, 0.3)] as const;
        stage.sparks.add(at, palette.embers, { velocity, size: 0.15, life: 1.5, wander: 0.4 });
      }
      // Pollen by day, fireflies when it gets dark.
      if (now(5)) {
        const { x, z } = stage.game.home.hero.position;
        const at = { x: x + random(-9, 9), y: random(0.4, 2.6), z: z + random(-9, 9) };
        const life = random(3, 6);
        if (stage.glow > 0.6) stage.sparks.add(at, palette.firefly, { size: 0.34, life, wander: 0.9 });
        else
          stage.sparks.add(at, palette.pollen, {
            velocity: [0.4, 0.1, 0.2],
            size: 0.13,
            life,
            wander: 0.6,
          });
      }
    },
  };
}
