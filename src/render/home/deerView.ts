import { Color } from 'three';
import { COW, DEER } from '../../core/data';
import type { Deer, DeerGroup } from '../../core/home/deer';
import { distance } from '../../core/math';
import { type AnimalClip, HerdMesh } from '../engine/animals';
import { frame, now, random } from '../engine/frame';
import type { Halo } from '../engine/particles';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { drawnFrom, enclose, follow } from './herdShape';

/** On a hunt there is more in the picture. */
const DRAWN_ON_HUNT = 64;
/** So close to a hunter a deer shows every corner. */
const SHARP = 9;
/** Paces a second at which the feet of the clips stay in their place. */
const STRIDE = { walk: COW.walk, run: 6.4, swim: 1.3 };
/** How deep they swim, and how they lie in the water. */
const SINKS = 0.95;
const WATER = -0.22;
/** The jump with which a flight begins, as a part of the clip. */
const LEAP_SPEED = 1.35;
const SPLASH = [palette.river.foam, palette.river.shallow];
const SHINE = [palette.whiteStag.shine, palette.white];

interface Drawn {
  readonly shape: HerdMesh;
  readonly deer: readonly Deer[];
  /** What the clip of each was chosen for. */
  readonly doing: string[];
  readonly was: { gone: boolean; wet: boolean }[];
}

/** Deer and stags. Every group is a mesh for each kind in it, made when the hero first comes near. */
export class DeerView implements View {
  private readonly stage: Stage;
  private readonly drawn = new Map<DeerGroup, Drawn[]>();
  private glow: Halo | null = null;

  constructor(stage: Stage) {
    this.stage = stage;
    stage.on('deerGone', ({ at }) => stage.dust({ x: at.x, y: 0.5, z: at.z }, 20, 0.3));
    stage.on('deerFlees', ({ at }) => stage.dust({ x: at.x, y: 0.1, z: at.z }, 14, 0.24));
    stage.on('whiteStagLeaves', ({ at }) => {
      const { x, z } = at;
      for (const y of [0.5, 1.2, 1.9]) stage.sparks.burst({ x, y, z }, SHINE, 26, { speed: 2.4, up: 2.6 });
    });
  }

  private make(group: DeerGroup): Drawn[] {
    const { stage } = this;
    return (['deer', 'stag'] as const).flatMap((quarry) => {
      const deer = group.deer.filter((one) => one.quarry === quarry);
      if (!deer.length) return [];
      const shape = new HerdMesh(
        stage.models.animals[quarry],
        deer.map(({ coat }) => palette.coats[quarry][coat]!),
        true,
      );
      deer.forEach((one, i) => {
        const root = shape.root(i);
        root.scale.setScalar(one.isWhite ? 1.12 : 0.95 + ((one.number * 3) % 4) * 0.03);
        root.visible = false;
        stage.stand(root);
      });
      stage.root.add(shape.mesh);
      return { shape, deer, doing: deer.map(() => ''), was: deer.map(({ gone }) => ({ gone, wet: false })) };
    });
  }

  update(): void {
    const { stage } = this;
    const { deer, hero, stalk } = stage.game.home;
    const far = stalk.active ? DRAWN_ON_HUNT : drawnFrom(stage);
    for (const group of deer.list) {
      const first = group.deer[0]!.body.position;
      const near = Math.min(distance(group.at, hero.position), distance(first, hero.position)) < far;
      let drawn = this.drawn.get(group);
      if (!near && !drawn) continue;
      if (!drawn) this.drawn.set(group, (drawn = this.make(group)));
      for (const one of drawn) this.draw(one, near);
    }
    this.shine(deer.white.deer[0]!);
  }

  private draw({ shape, deer, doing, was }: Drawn, near: boolean): void {
    const { stage } = this;
    enclose(
      stage,
      shape,
      deer.filter(({ gone }) => !gone).map(({ body }) => body),
      near,
    );
    deer.forEach((one, i) => {
      follow(shape, i, one.body, !one.gone);
      const away = distance(one.body.position, stage.game.home.hero.position);
      shape.sharpen(i, stage.eyes > 0.5 && !one.gone && away < SHARP);
      const root = shape.root(i);
      // In the river only the back and the head are above the water.
      root.position.y = -SINKS * one.depth + Math.sin(frame.time * 2.4 + one.number) * 0.04 * one.depth;
      if (one.gone) return void (doing[i] = '');
      this.pose(one, i, shape, doing);
      if (shape.mesh.visible) this.wade(one, was[i]!);
    });
    if (shape.mesh.visible) shape.update(frame.delta);
  }

  private pose(deer: Deer, i: number, shape: HerdMesh, doing: string[]): void {
    const { pose, fallen, depth, body } = deer;
    const swims = depth > 0.5 && (pose === 'walk' || pose === 'run');
    const next = fallen !== null ? 'fall' : swims ? 'swim' : pose;
    if (doing[i] === 'leap') {
      // The jump goes over into the run by itself.
      if (next === 'run' && shape.isPlaying(i, 'leap')) return;
    } else if (next === doing[i]) return;
    const from = (deer.number * 0.37) % 1;
    const play = (clip: AnimalClip, speed = 1, fade = 0.3) => shape.play(i, clip, { speed, fade, from });
    if (next === 'fall') shape.play(i, 'fall', { once: true, fade: 0.08, speed: 1.1 });
    else if (next === 'run' && doing[i] !== 'leap' && doing[i] !== 'swim') {
      shape.play(i, 'leap', { once: true, fade: 0.08, speed: LEAP_SPEED });
      doing[i] = 'leap';
      return;
    } else if (next === 'run') {
      const speed = Math.hypot(body.position.x - body.previous.x, body.position.z - body.previous.z) * 60;
      play('run', Math.max(DEER.run, speed) / STRIDE.run, 0.12);
    } else if (next === 'swim') play('walk', STRIDE.swim);
    else if (next === 'walk') play('walk', DEER.walk / STRIDE.walk);
    // It looks up in a moment, and that is the warning.
    else play(next, 1, next === 'look' ? 0.14 : 0.35);
    doing[i] = next;
  }

  /** Water splashes where one goes in, and runs off its legs. */
  private wade({ depth, body, pose }: Deer, was: { wet: boolean }): void {
    const { stage } = this;
    const { x, z } = body.position;
    const wet = depth > 0.4;
    if (wet !== was.wet) {
      was.wet = wet;
      stage.chips.burst({ x, y: WATER + 0.1, z }, SPLASH, wet ? 22 : 10, {
        speed: 1.9,
        up: 2.8,
        size: 0.13,
        life: 0.6,
        gravity: 7,
        spread: 0.3,
      });
    }
    if (!wet || !now(pose === 'run' ? 16 : 7)) return;
    stage.chips.burst({ x, y: WATER + 0.05, z }, SPLASH, 2, {
      speed: 0.9,
      up: 1.2,
      size: 0.1,
      life: 0.5,
      gravity: 6,
      spread: 0.4,
    });
  }

  /** The white stag gives some light, and leaves sparks where it goes. */
  private shine(white: Deer): void {
    const { stage } = this;
    const { x, z } = white.body.position;
    const isThere =
      !white.gone && distance(white.body.position, stage.game.home.hero.position) < DRAWN_ON_HUNT;
    if (!isThere) return this.fade();
    if (!this.glow) {
      this.glow = {
        x,
        y: 1.3,
        z,
        color: new Color(palette.whiteStag.glow),
        size: 5.2,
        always: true,
        phase: 0,
      };
      stage.sparks.halos.push(this.glow);
    }
    Object.assign(this.glow, { x, z });
    if (now(9))
      stage.sparks.burst(
        { x: x + random(-0.7, 0.7), y: random(0.3, 2.2), z: z + random(-0.7, 0.7) },
        SHINE,
        1,
        {
          speed: 0.2,
          up: 0.5,
        },
      );
  }
  private fade(): void {
    const { halos } = this.stage.sparks;
    if (this.glow) halos.splice(halos.indexOf(this.glow), 1);
    this.glow = null;
  }
  dispose(): void {
    this.fade();
    for (const drawn of this.drawn.values()) for (const { shape } of drawn) shape.dispose();
  }
}
