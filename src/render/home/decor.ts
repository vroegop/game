import { CAMP, HOME_ISLAND, SEAT, TENT } from '../../core/home/island';
import { GATE } from '../../core/data';
import { Rng } from '../../core/rng';
import { flower, hearth, toadstool, Flame } from '../craft/nature';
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
        HOME_ISLAND.contains(x, z, 0.885) &&
        Math.hypot(x - CAMP.x, z - CAMP.z) > 1.6 &&
        Math.hypot(x - GATE.x, z - GATE.z) > 2;
      if (open) list.push([x, 0, z, rng.range(0, Math.PI * 2), rng.range(smallest, largest)]);
    }
    return list;
  };
  const scatter = (parts: readonly Part[], list: Spot[], cast = false) => {
    const flock = stage.flock(parts, { room: list.length, cast });
    for (const spot of list) flock.add(...spot);
  };
  scatter(models.parts('grass'), spots(230, 0.55, 1.05));
  scatter(models.parts('grassTall'), spots(80, 0.45, 0.8));
  scatter(models.parts('bush'), spots(16, 1, 1.7), true);
  scatter(models.parts('pebble'), spots(18, 0.4, 0.9), true);
  scatter(toadstool(), spots(16, 0.7, 1.3));
  // Flowers grow in patches.
  for (const petal of palette.petals) {
    const list: Spot[] = [];
    for (const [x, , z] of spots(6, 1, 1))
      for (let i = 0; i < 7; i++) {
        const [angle, d] = [rng.range(0, Math.PI * 2), rng.range(0, 1.6)];
        const [u, v] = [x + Math.cos(angle) * d, z + Math.sin(angle) * d];
        if (HOME_ISLAND.contains(u, v, 0.88)) list.push([u, 0, v, rng.range(0, 6.28), rng.range(0.8, 1.3)]);
      }
    scatter(flower(petal), list);
  }

  const fire = build(hearth());
  fire.position.set(CAMP.x, 0, CAMP.z);
  const flame = new Flame();
  flame.object.position.set(CAMP.x, 0.25, CAMP.z);
  flame.object.scale.setScalar(1.05);
  stage.halo({ x: CAMP.x, y: 0.8, z: CAMP.z }, palette.fire, 5.5, true);
  const tent = models.make('tent', 5.4);
  tent.position.set(TENT.x, 0, TENT.z);
  tent.rotation.y = 0.9;
  const seat = models.make('woodLog', 1.05);
  seat.position.set(SEAT.x, 0, SEAT.z);
  seat.rotation.y = 1.4;
  const boat = models.make('boat', 6);
  const off = HOME_ISLAND.coast(0.82) + 1.6;
  boat.position.set(Math.cos(0.82) * off, -0.6, Math.sin(0.82) * off);
  boat.rotation.y = 0.6;
  root.add(fire, flame.object, tent, seat, boat);

  return {
    update() {
      const { time } = frame;
      flame.update();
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
