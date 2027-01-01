import { barnSign, overlay } from '../../app/overlay';
import { listOf } from '../../app/feedback';
import { pops } from '../../app/pops';
import { livestockInfo, YOUNG, type LivestockId } from '../../core/data';
import { whoIn, type Barn, type Critter } from '../../core/home/livestock';
import { grownPart } from '../../core/rules/livestock';
import { clamp, damp, distance, lerp, type Vec2 } from '../../core/math';
import { feed, TROUGH } from '../craft/barns';
import { heart } from '../craft/greatFire';
import { HerdMesh } from '../engine/animals';
import type { Flock } from '../engine/flock';
import { frame, now } from '../engine/frame';
import { build } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { drawnFrom, enclose, follow } from './herdShape';

/** How high the sign hangs above each home. */
const SIGN = { hen: 2.3, sheep: 2.4, cow: 3.1 } as const satisfies Record<LivestockId, number>;
/** How high the hearts rise, and the goods that fly to the backpack. */
const TALL = { hen: 0.95, sheep: 1.5, cow: 2 } as const satisfies Record<LivestockId, number>;
/** Paces a second at which the feet of the clips stay in their place. */
export const STRIDE = {
  hen: { walk: 1, run: 2.6 },
  sheep: { walk: 0.7, run: 3 },
  cow: { walk: 1.08, run: 4.6 },
} as const satisfies Record<LivestockId, { walk: number; run: number }>;
/** How much larger the head of a young one is. */
const YOUNG_HEAD = 1.35;
/** Seconds of a little jump, for who is petted. */
const HOP = 0.45;
/** How much wider somebody is just before her young one is born. */
const BELLY = 0.2;
/** Times a second that somebody happy shows it. */
const GLAD = 0.05;
/** How much of the trough is filled at least, when there is something in it. */
const LEAST_FEED = 0.3;

interface Drawn {
  readonly barn: Barn;
  readonly who: LivestockId;
  readonly critters: readonly Critter[];
  readonly shape: HerdMesh;
  readonly petted: number[];
  /** Seconds left of a jump, and how much wool there is in the picture. */
  readonly hops: number[];
  readonly wool: number[];
}

/** The player's own animals, one mesh for every home, and what lies in their troughs. */
export class LivestockView implements View {
  private readonly stage: Stage;
  private drawn: Drawn[] = [];
  private known: readonly Critter[] = [];
  private readonly feed: Flock;
  private readonly heart = heart();
  private readonly troughs = new Map<Barn, { slot: number; level: number }>();

  constructor(stage: Stage) {
    this.stage = stage;
    this.feed = stage.flock(feed(), { room: 8, cast: false });
    stage.on('animalGave', ({ at: { x, z }, who, good, n }) => {
      const at = stage.toScreen(x, TALL[who] * 0.7, z);
      if (at)
        for (let i = 0; i < Math.min(n, 4); i++) pops.emit('fly', { ...at, x: at.x + i * 12, picture: good });
    });
    stage.on('animalPetted', ({ at, who, hearts }) => this.love(at.x, TALL[who], at.z, hearts > 0));
    stage.on('animalLeft', ({ at: { x, z } }) => stage.dust({ x, y: 0.4, z }, 14, 0.24));
    stage.on('animalTaken', ({ at: { x, z }, who }) => {
      stage.dust({ x, y: TALL[who] * 0.3, z }, who === 'hen' ? 12 : 22, 0.3);
      if (who === 'hen')
        stage.chips.burst({ x, y: 0.4, z }, palette.herding.feathers, 14, {
          speed: 2.2,
          up: 2.4,
          size: 0.09,
        });
    });
    stage.on('animalCaught', ({ at: { x, z }, who }) => this.love(x, TALL[who], z, true));
    stage.on('troughFilled', ({ at, delay }) => this.spill(at, delay));
    stage.on('keeperFed', ({ at, delay }) => this.spill(at, delay));
    stage.on('keeperFusses', ({ at: { x, z }, who }) =>
      // Grain for the hens, and a brush that takes some hair along.
      stage.chips.burst(
        { x, y: TALL[who] * 0.7, z },
        who === 'hen' ? palette.barns.feed : palette.barns.straw,
        who === 'hen' ? 7 : 4,
        { speed: 1.1, up: 1.3, size: 0.07 },
      ),
    );
    stage.on('keeperBrought', ({ at: { x, z }, goods }) => {
      const at = stage.toScreen(x, 2.7, z);
      if (at) pops.emit('float', { ...at, text: `+${listOf(goods)}`, tone: 'plain' });
    });
  }

  /** Something lands in a trough. */
  private spill({ x, z }: Vec2, delay: number): void {
    const { stage } = this;
    stage.after(delay + 0.34, () =>
      stage.chips.burst({ x, y: 0.4, z }, palette.barns.feed, 4, { speed: 1.2, up: 1.6, size: 0.1 }),
    );
  }

  /** A heart that rises, or three when somebody likes the player more than before. */
  private love(x: number, y: number, z: number, isMore: boolean): void {
    const { stage } = this;
    for (let i = 0; i < (isMore ? 3 : 1); i++)
      stage.after(0.001 + i * 0.13, () => {
        const object = build(this.heart, false);
        const side = i === 0 ? 0 : i === 1 ? -0.62 : 0.62;
        const size = isMore ? 0.22 : 0.19;
        stage.stand(object);
        object.rotation.y = Math.PI / 4;
        stage.tween(
          1.15,
          (k) => {
            const grown = Math.min(1, k * 5) * Math.min(1, (1 - k) * 4);
            object.position.set(x + side * 0.7, y + k * 0.9, z - side * 0.7);
            object.rotation.z = Math.sin(k * 9 + i) * 0.16;
            object.scale.setScalar(Math.max(0.001, grown * size));
          },
          () => stage.root.remove(object),
        );
      });
    if (isMore) stage.sparks.burst({ x, y, z }, palette.hearts, 14, { speed: 2.6, up: 3 });
  }

  update(): void {
    const { stage } = this;
    const { livestock, hero } = stage.game.home;
    if (livestock.list !== this.known) this.sync(livestock.list);
    const far = drawnFrom(stage);
    for (const drawn of this.drawn) this.draw(drawn, distance(drawn.barn, hero.position) < far);
    this.fillTroughs(livestock.barns);
    for (const barn of livestock.barns)
      overlay.place(barnSign(barn), stage.toScreen(barn.x, SIGN[whoIn(barn)], barn.z));
  }

  /** Somebody came or left, so their home gets another mesh. */
  private sync(list: readonly Critter[]): void {
    this.known = list;
    const before = this.drawn;
    this.drawn = [...new Set(list.map(({ home }) => home))].map((barn) => {
      const critters = list.filter(({ home }) => home === barn);
      const same = before.find(
        (drawn) =>
          drawn.critters.length === critters.length && drawn.critters.every((one, i) => one === critters[i]),
      );
      return same ?? this.make(barn, critters);
    });
    for (const old of before) if (!this.drawn.includes(old)) this.remove(old);
  }
  private make(barn: Barn, critters: readonly Critter[]): Drawn {
    const { stage } = this;
    const who = whoIn(barn);
    const coats = palette.coats[who];
    const shape = new HerdMesh(
      stage.models.animals[who],
      critters.map(({ state }) => coats[state.coat] ?? coats[0]),
    );
    critters.forEach((_, i) => stage.stand(shape.root(i)));
    stage.root.add(shape.mesh);
    return {
      barn,
      who,
      critters,
      shape,
      petted: critters.map(({ petted }) => petted),
      hops: critters.map(() => 0),
      wool: critters.map((critter) => woolOn(critter)),
    };
  }
  private remove({ shape, critters }: Drawn): void {
    critters.forEach((_, i) => shape.root(i).removeFromParent());
    shape.mesh.removeFromParent();
    shape.dispose();
  }

  private draw(drawn: Drawn, near: boolean): void {
    const { shape, critters, who, petted, hops, wool } = drawn;
    enclose(
      this.stage,
      shape,
      critters.map(({ body }) => body),
      near,
    );
    critters.forEach((critter, i) => {
      const { body, pose, petted: times } = critter;
      follow(shape, i, body);
      if (petted[i] !== times) {
        petted[i] = times;
        hops[i] = HOP;
      }
      const root = shape.root(i);
      if (near && critter.state.happy && pose !== 'run' && !hops[i] && now(GLAD)) {
        hops[i] = HOP;
        this.love(body.position.x, TALL[who] * sizeOf(critter), body.position.z, false);
      }
      hops[i] = Math.max(0, hops[i]! - frame.delta);
      const up = Math.sin((hops[i] / HOP) * Math.PI);
      const size = sizeOf(critter) * (0.96 + ((i * 7) % 5) * 0.02);
      root.position.y = up * 0.22 * size;
      const belly = 1 + BELLY * bellyOf(critter);
      root.scale.set(size * belly * (1 - up * 0.06), size * (1 + up * 0.1), size * (1 - up * 0.06));
      const { walk, run } = livestockInfo(who);
      const stride = STRIDE[who];
      const speed = pose === 'walk' ? walk / stride.walk : pose === 'run' ? run / stride.run : 1;
      shape.play(i, pose, { speed: speed / Math.sqrt(size), fade: 0.3, from: (i * 0.37) % 1 });
      if (who === 'sheep') shape.wool(i, (wool[i] = damp(wool[i]!, woolOn(critter), 7, frame.delta)));
    });
    if (!shape.mesh.visible) return;
    shape.update(frame.delta);
    critters.forEach(({ state }, i) => {
      shape.head(i, lerp(YOUNG_HEAD, 1, grownPart(who, state)));
    });
  }

  private fillTroughs(barns: readonly Barn[]): void {
    for (const [barn, { slot }] of this.troughs)
      if (!barns.includes(barn)) {
        this.feed.remove(slot);
        this.troughs.delete(barn);
      }
    for (const barn of barns) {
      const who = whoIn(barn);
      let trough = this.troughs.get(barn);
      const full = barn.barn.feed / livestockInfo(who).trough;
      if (!trough) this.troughs.set(barn, (trough = { slot: this.feed.add(0, 0, 0, 0, 0), level: full }));
      trough.level = damp(trough.level, full, 6, frame.delta);
      if (trough.level < 0.01) {
        this.feed.hide(trough.slot);
        continue;
      }
      const { at, wide, high } = TROUGH[who];
      const turn = (barn.turn * Math.PI) / 2;
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      const level = lerp(LEAST_FEED, 1, trough.level);
      this.feed.set(
        trough.slot,
        barn.x + at[0] * cos + at[1] * sin,
        high * (0.28 + level * 0.55),
        barn.z - at[0] * sin + at[1] * cos,
        turn,
        wide * 0.84,
      );
    }
  }
  dispose(): void {
    for (const { shape } of this.drawn) shape.dispose();
  }
}

/** All of it when there is some to take. Until then it grows back. */
function woolOn({ who, state }: Critter): number {
  if (state.ready) return 1;
  return state.left ? Math.max(0, 1 - state.left / livestockInfo(who).every) * 0.85 : 0;
}
/** Young ones grow a little every night. */
function sizeOf({ who, state }: Critter): number {
  return lerp(YOUNG.size, 1, grownPart(who, state));
}

/** 0 for most, and up to 1 on the last day before a young one is born. */
function bellyOf({ who, state }: Critter): number {
  const { carries } = livestockInfo(who);
  return carries && state.carries ? clamp(1 - (state.carries - 1) / carries.nights, 0, 1) : 0;
}
