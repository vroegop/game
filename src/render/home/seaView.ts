import type { Group } from 'three';
import { BOATS, ISLET_IDS, isletInfo, type BoatId } from '../../core/data';
import { delivered } from '../../core/home/home';
import { DOCK, ISLET_LANDS, onDock } from '../../core/home/sea';
import { angleDelta, lerp } from '../../core/math';
import { Rng } from '../../core/rng';
import { Near, type Round } from '../../core/rules/near';
import { harbor, LAMP, plank, plankHeight, PLANK, PLANKS, posts } from '../craft/dock';
import { flower } from '../craft/nature';
import { raft, RAFT_TOP } from '../craft/raft';
import { sailboat, SAILBOAT_DECK } from '../craft/sailboat';
import type { Flock } from '../engine/flock';
import { ease, frame, now, random, shaderStorm, smooth } from '../engine/frame';
import { build, type Part } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { HullWater } from './hullWater';

const SEA = -0.52;
const FOAM = [palette.homeSea.foam, palette.homeSea.shallow];

/** The dock, the boats, and what grows on the islets. */
export class SeaView implements View {
  private readonly stage: Stage;
  private readonly planks: Flock;
  private laid = 0;
  private readonly harbor: Group;
  private readonly boats: Record<BoatId, Group>;
  private readonly water: HullWater;
  private lean = 0;
  private yaw = 0;

  constructor(stage: Stage) {
    this.stage = stage;
    const { home } = stage.game;
    const { dock } = home;
    const old = build(posts());
    this.harbor = build(harbor());
    for (const part of [old, this.harbor]) {
      part.position.set(DOCK.x, 0, DOCK.z);
      part.rotation.y = DOCK.heading;
    }
    this.harbor.visible = dock.open;
    this.planks = stage.flock(plank(), { room: PLANKS });
    this.boats = { raft: build(raft()), sailboat: build(sailboat()) };
    this.water = new HullWater(stage);
    stage.root.add(old, this.harbor, ...Object.values(this.boats), this.water.mesh);
    this.moor();

    const count = (part: number) => Math.floor(part * PLANKS + 0.001);
    while (this.laid < count(delivered(dock))) this.lay(this.laid++, 1);
    if (dock.open) this.light();
    stage.on('dockFed', ({ delivered: part }) => {
      for (; this.laid < count(part); this.laid++) {
        const i = this.laid;
        const slot = this.lay(i, 0);
        stage.tween(
          0.45,
          (k) => this.put(slot, i, ease.back(k)),
          () => stage.dust({ ...onDock((i + 0.5) * PLANK), y: 0.3 }, 3, 0.16),
        );
      }
    });
    stage.on('dockBuilt', () => {
      this.harbor.visible = true;
      this.light();
      stage.shake(0.2);
      for (let along = 1; along < DOCK.length; along += 2)
        stage.sparks.burst({ ...onDock(along), y: 0.8 }, [palette.gold, palette.goldLight], 9, { up: 5 });
    });
    stage.on('boatBuilt', ({ boat }) => {
      this.moor();
      stage.pop(this.boats[boat]);
      this.splash(home.boat.body.position, 30);
    });
    stage.on('boatFetched', () => {
      this.moor();
      this.splash(home.boat.body.position, 20);
    });
    stage.on('boarded', () => this.splash(home.boat.body.position, 12));
    stage.on('landed', ({ at }) => stage.dust({ x: at.x, y: 0.2, z: at.z }, 8, 0.2));
    this.grow();
  }

  update(): void {
    const { boat } = this.stage.game.home;
    const { id, info } = boat;
    this.boats.raft.visible = id === 'raft';
    this.boats.sailboat.visible = id === 'sailboat';
    this.water.mesh.visible = id !== null;
    if (!id) return;
    this.move(id, boat.aboard ? 1 : smooth(5));
    this.water.follow(id, this.boats[id].position, this.yaw, boat.speed);
    if (boat.speed < 1.5) return;
    // Foam along the sides and a wake behind it.
    const { position, heading } = boat.body;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const share = boat.speed / 8;
    const [half, stern, bow] = [info.berth - 1.25, id === 'raft' ? -2 : -2.3, id === 'raft' ? 2.1 : 4.6];
    for (const side of [-1, 1])
      if (now(16 * share)) {
        const z = random(stern, bow);
        const at = {
          x: position.x + sin * z + cos * side * half,
          z: position.z + cos * z - sin * side * half,
        };
        this.stage.chips.burst({ ...at, y: SEA + 0.06 }, FOAM, 1, {
          speed: 0.7,
          up: 0.7 + share,
          size: 0.16,
          life: 0.6,
          gravity: 5,
        });
      }
  }

  dispose(): void {
    this.water.dispose();
  }

  /** Puts the boat where the simulation has it, at once. */
  private moor(): void {
    const { id, body } = this.stage.game.home.boat;
    this.yaw = body.heading;
    this.move(id ?? 'raft', 1);
  }
  /** The simulation puts a boat at the dock at once. Here it drifts there. */
  private move(id: BoatId, k: number): void {
    const { body, speed, aboard } = this.stage.game.home.boat;
    const model = this.boats[id];
    const top = id === 'raft' ? RAFT_TOP : SAILBOAT_DECK;
    const { previous, position } = body;
    const { time, alpha } = frame;
    const to = model.position;
    const x = aboard ? lerp(previous.x, position.x, alpha) : position.x;
    const z = aboard ? lerp(previous.z, position.z, alpha) : position.z;
    const rough = 1 + shaderStorm.value * 3;
    const bob = Math.sin(time * 1.7) * 0.035 * rough;
    to.set(to.x + (x - to.x) * k, BOATS[id].deck - top + bob, to.z + (z - to.z) * k);
    const turned = angleDelta(this.yaw, body.heading);
    this.yaw += turned * smooth(12);
    // It leans into a turn and lifts its nose at speed.
    this.lean += (turned * -0.5 - this.lean) * smooth(5);
    model.rotation.set(
      Math.sin(time * 1.3) * 0.018 * rough - speed * 0.004,
      this.yaw,
      this.lean + Math.sin(time * 1.1 + 1) * 0.022 * rough,
      'YXZ',
    );
  }

  private lay(i: number, size: number): number {
    const slot = this.planks.add(0, 0, 0);
    this.put(slot, i, size);
    return slot;
  }
  private put(slot: number, i: number, k: number): void {
    const along = (i + 0.5) * PLANK;
    // Never two planks exactly alike.
    const { x, z } = onDock(along, Math.sin(i * 7.3) * 0.06);
    const y = plankHeight(along) + (1 - k) * 1.6;
    this.planks.set(slot, x, y, z, DOCK.heading + Math.sin(i * 3.7) * 0.025, Math.max(0.01, k));
  }
  private light(): void {
    const at = onDock(LAMP.along, LAMP.right);
    this.stage.halo({ ...at, y: LAMP.height }, palette.lamp, 4.5, false);
  }
  private splash({ x, z }: { x: number; z: number }, n: number): void {
    this.stage.chips.burst({ x, y: SEA + 0.1, z }, FOAM, n, {
      speed: 3.4,
      up: 3,
      size: 0.17,
      life: 0.7,
      gravity: 8,
      spread: 1.5,
    });
  }

  /** Grass, bushes and flowers on the islets. */
  private grow(): void {
    const { stage } = this;
    const { models, game } = stage;
    const rng = new Rng(31);
    const standing = new Near<Round>(game.home.plants.list.filter((p) => p.outer && p.type === 'rock'));
    const scatter = (parts: readonly Part[], perIslet: number, least: number, most: number) => {
      const flock = stage.flock(parts, { room: perIslet * ISLET_IDS.length, cast: false, small: true });
      for (const id of ISLET_IDS) {
        const { at, radius } = isletInfo(id);
        for (let i = 0; i < perIslet; i++) {
          const [angle, d] = [rng.range(0, Math.PI * 2), Math.sqrt(rng.next()) * radius];
          const [x, z] = [at[0] + Math.cos(angle) * d, at[1] + Math.sin(angle) * d];
          if (ISLET_LANDS[id].inland(x, z) < 3.1 || standing.around({ x, z }, 0.1).length) continue;
          flock.add(x, 0, z, rng.range(0, 6.28), rng.range(least, most));
        }
      }
    };
    scatter(models.parts('grass'), 55, 0.55, 1.05);
    scatter(models.parts('grassTall'), 18, 0.45, 0.8);
    scatter(models.parts('bush'), 6, 1, 1.6);
    scatter(flower(palette.petals[0]), 16, 0.8, 1.3);
  }
}
