import type { BufferGeometry } from 'three';
import { BufferAttribute, CatmullRomCurve3, Color, type Group, Mesh, TubeGeometry, Vector3 } from 'three';
import { HEN, LASSO, SHEEP, type LivestockId } from '../../core/data';
import { showsCircle } from '../../app/circles';
import type { Pair, WildHen, WildSheep } from '../../core/home/catching';
import type { Prey } from '../../core/home/prey';
import { clamp, damp, distance, lerp, type Vec2 } from '../../core/math';
import { loop } from '../craft/lasso';
import { trailArrows } from '../craft/marks';
import { HerdMesh } from '../engine/animals';
import { ease, frame, now, random, smooth } from '../engine/frame';
import { build } from '../engine/geometry';
import { paint } from '../engine/paint';
import { drawMark } from '../engine/mark';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { drawClosing } from './closingRing';
import type { HeroView } from './heroView';
import { drawnFrom, enclose, follow, sharpen, tipped } from './herdShape';
import { STRIDE } from './livestockView';

/** A hen in the arms: in front of the chest, and how high. */
const ARMS = { ahead: 0.5, high: 0.72, size: 0.94 };
/** Where the rope goes around a cow, and how large the loop is there. */
const NECK = { ahead: 0.72, high: 1.28, size: 0.86, lean: 0.95 };
/** The rope: how thick, and how many bends it has. */
const ROPE = { knots: 12, sides: 5, thick: 0.035 };
/** How high a hen jumps when it can be caught, and before that, and how fast it beats its wings. */
const HOP = { high: 1.15, flutter: 0.2, beats: 17 };
/** Arrows lie this far in front of the sheep, and are this long and wide. */
const ARROWS = { ahead: 2.3, long: 2.9, wide: 1.7 };
/** How high above the ground the middle of one is that lies on its side. */
const LIES = { hen: 0.16, sheep: 0.3 };
/** From this far before they get a fright the arrows change their color. */
const WARNS = 0.9;
/** How much wool wild sheep have. */
const WOOL = 0.92;

/** Animals of a kind that live together in the wild, as one mesh. */
interface Drawn<T extends WildHen | WildSheep> {
  readonly shape: HerdMesh;
  readonly list: readonly T[];
}

/** Hens and sheep in the wild, the hen in the arms of the hero, the lasso, and the signs that help to catch them. */
export class CatchingView implements View {
  private readonly stage: Stage;
  private readonly hero: HeroView;
  private readonly hens = new Map<readonly WildHen[], Drawn<WildHen>>();
  private readonly pairs = new Map<Pair, Drawn<WildSheep>>();
  private readonly arrows = trailArrows();
  private readonly loop = build(loop());
  private readonly rope = new Mesh(ropeShape(), paint);
  private readonly hand = new Vector3();
  private readonly end = new Vector3();
  private readonly bends = Array.from({ length: 5 }, () => new Vector3());
  /** How far a hen leans forward while it stumbles, by number. */
  private readonly lean = new Map<WildHen, number>();
  private wasCarried: WildHen | null = null;
  private lifted = 0;

  constructor(stage: Stage, hero: HeroView) {
    this.stage = stage;
    this.hero = hero;
    stage.lay(this.arrows);
    this.arrows.visible = false;
    // The rope hangs between a hand and a neck, so it is not measured from the ground under one place.
    this.rope.castShadow = true;
    this.rope.frustumCulled = false;
    this.rope.visible = this.loop.visible = false;
    stage.root.add(this.rope, this.loop);
    const feathers = ({ x, z }: Vec2, n: number) =>
      stage.chips.burst({ x, y: 0.5, z }, palette.herding.feathers, n, { speed: 2.2, up: 2.4, size: 0.09 });
    stage.on('henFlees', ({ at }) => feathers(at, 3));
    stage.on('henStumbles', ({ at: { x, z } }) => {
      if (stage.sees({ x, y: 0.3, z }, 1)) stage.dust({ x, y: 0.1, z }, 7, 0.18);
    });
    stage.on('henSlips', ({ at }) => feathers(at, 12));
    stage.on('henCaught', ({ at }) => {
      feathers(at, 9);
      stage.sparks.burst({ x: at.x, y: 0.8, z: at.z }, [palette.gold, palette.goldLight], 22, { up: 4 });
    });
    stage.on('preyFell', ({ at, quarry }) => quarry === 'hen' && feathers(at, 16));
    stage.on('preyFlees', ({ at, who }) => who === 'hen' && feathers(at, 6));
    stage.on('henEscapes', ({ at }) => feathers(at, 14));
    stage.on('henDown', ({ at }) => feathers(at, 4));
    stage.on('cowRoped', ({ at: { x, z } }) => stage.dust({ x, y: 0.2, z }, 8, 0.22));
  }

  update(): void {
    const { catching, hero } = this.stage.game.home;
    const far = drawnFrom(this.stage);
    for (const hens of catching.flocks) {
      const isNear =
        distance(hens[0]!.at, hero.position) < far || hens.some((hen) => hen === catching.carried);
      let drawn = this.hens.get(hens);
      if (!isNear && !drawn) continue;
      if (!drawn) this.hens.set(hens, (drawn = this.make('hen', hens)));
      this.drawHens(drawn, isNear);
    }
    for (const pair of catching.pairs) {
      const isNear = pair.sheep.some(({ body }) => distance(body.position, hero.position) < far);
      let drawn = this.pairs.get(pair);
      if (!isNear && !drawn) continue;
      if (!drawn) this.pairs.set(pair, (drawn = this.make('sheep', pair.sheep)));
      this.drawSheep(drawn, isNear);
    }
    this.drawArrows(catching.pairs, hero.position);
    this.drawRope();
    this.drawRing();
  }
  private make<T extends WildHen | WildSheep>(who: LivestockId, list: readonly T[]): Drawn<T> {
    const { stage } = this;
    const shape = new HerdMesh(
      stage.models.animals[who],
      list.map(({ coat }) => palette.coats[who][coat]!),
      true,
    );
    list.forEach((_, i) => {
      shape.root(i).visible = false;
      stage.stand(shape.root(i));
    });
    stage.root.add(shape.mesh);
    return { shape, list };
  }

  // ---------- Hens ----------

  private drawHens({ shape, list }: Drawn<WildHen>, isNear: boolean): void {
    const { stage } = this;
    const { catching } = stage.game.home;
    const there = list.filter((hen) => !hen.gone || hen === catching.carried);
    enclose(
      stage,
      shape,
      there.map(({ body }) => body),
      isNear,
    );
    list.forEach((hen, i) => {
      const isCarried = hen === catching.carried;
      follow(shape, i, hen.body, !hen.gone || isCarried);
      const root = shape.root(i);
      const size = 0.95 + (hen.number % 4) * 0.03;
      root.scale.setScalar(size);
      root.position.y = 0;
      root.rotation.x = root.rotation.z = 0;
      sharpen(stage, shape, i, hen);
      if (isCarried) return this.inArms(root, shape, i);
      if (hen.fallen !== null) return this.lieDown(shape, i, hen, LIES.hen);
      const { pose, stumbling } = hen;
      const goal = stumbling ? 1 : 0;
      const lean = damp(this.lean.get(hen) ?? 0, goal, 14, frame.delta);
      this.lean.set(hen, lean);
      if (lean > 0.01) {
        // It trips over its own feet, wobbles, and goes on.
        root.rotation.order = 'YXZ';
        root.rotation.x = lean * 0.62;
        root.rotation.z = lean * Math.sin(stumbling * 22) * 0.28;
        root.position.y = lean * Math.abs(Math.sin(stumbling * 11)) * 0.1;
      }
      this.hop(root, hen);
      const isRunning = pose === 'run' || pose === 'stumble';
      const speed = isRunning ? HEN.run / STRIDE.hen.run : pose === 'walk' ? HEN.walk / STRIDE.hen.walk : 1;
      shape.play(i, isRunning ? 'run' : pose, { speed, fade: 0.15, from: (i * 0.37) % 1 });
      if (pose === 'run' && shape.mesh.visible && now(7)) {
        const { x, z } = root.position;
        stage.dust({ x, y: 0.06, z }, 1, 0.1);
      }
    });
    if (shape.mesh.visible) shape.update(frame.delta);
  }
  /** What the circle would show: it beats its wings in small jumps, and then hops up high for as long as a tap is right. */
  private hop(root: Group, hen: WildHen): void {
    const { ring, window: open, isRight, isNearlyRight } = this.stage.game.home.catching;
    if (ring?.hen !== hen || !isNearlyRight) return;
    const { x, z } = root.position;
    root.rotation.order = 'YXZ';
    if (isRight) {
      const part = clamp(1 - ring.left / open, 0, 1);
      root.position.y = HOP.high * Math.sin(Math.PI * lerp(0.12, 1, part) ** 0.8);
      root.rotation.x = -0.45;
    } else {
      root.position.y = Math.abs(Math.sin(frame.time * HOP.beats)) * HOP.flutter;
      root.rotation.z = Math.sin(frame.time * HOP.beats * 1.7) * 0.22;
    }
    const feathers = palette.herding.feathers;
    if (now(isRight ? 26 : 10))
      this.stage.chips.burst({ x, y: root.position.y + 0.35, z }, feathers, 1, {
        speed: 1.6,
        up: 1.2,
        size: 0.09,
      });
  }
  /** It tips over to its side, and is gone a moment later. */
  private lieDown(shape: HerdMesh, i: number, one: Prey, high: number): void {
    const root = shape.root(i);
    const over = tipped(one);
    root.rotation.order = 'YXZ';
    root.rotation.z = over * 1.45 * (i % 2 ? -1 : 1);
    root.position.y = over * high;
    shape.play(i, 'idle', { speed: 0.3, fade: 0.1 });
  }
  /** It sits in the arms, and looks around now and then. */
  private inArms(root: Group, shape: HerdMesh, i: number): void {
    const { carried } = this.stage.game.home.catching;
    if (carried !== this.wasCarried) this.lifted = 0;
    this.wasCarried = carried;
    this.lifted = Math.min(1, this.lifted + frame.delta * 4);
    const up = ease.back(this.lifted);
    const { y } = root.rotation;
    root.position.x += Math.sin(y) * ARMS.ahead;
    root.position.z += Math.cos(y) * ARMS.ahead;
    root.position.y = ARMS.high * up + Math.sin(frame.time * 9) * 0.015 * this.stage.game.home.walking;
    root.rotation.y = y + 1.15;
    root.rotation.z = Math.sin(frame.time * 2.3) * 0.04;
    root.scale.setScalar(ARMS.size);
    shape.play(i, 'look', { speed: 1.2, fade: 0.2 });
  }
  private drawRing(): void {
    const { ring, isRight, window: open } = this.stage.game.home.catching;
    const isCircle = showsCircle('hens');
    if (!ring || isCircle) drawMark('hen-mark', null, { drop: 0, isRight: false });
    if (!ring || !isCircle) drawClosing('grab-ring', null, null);
    if (!ring) return;
    const { position } = ring.hen.body;
    if (!isCircle) {
      // A hen is small from up here, so the arrow falls on its line while it gets ready to hop.
      const drop = clamp((ring.left - open) / (HEN.ring - open), 0, 1);
      return drawMark('hen-mark', this.stage.toScreen(position.x, 2.8, position.z), { drop, isRight });
    }
    drawClosing('grab-ring', this.stage.toScreen(position.x, 0.45, position.z), {
      left: ring.left,
      ring: HEN.ring,
      window: open,
      soon: ring.left < open + 0.3,
      now: isRight,
    });
  }

  // ---------- Sheep ----------

  private drawSheep({ shape, list }: Drawn<WildSheep>, isNear: boolean): void {
    const there = list.filter(({ gone }) => !gone);
    enclose(
      this.stage,
      shape,
      there.map(({ body }) => body),
      isNear,
    );
    list.forEach((sheep, i) => {
      const { pose, body, gone } = sheep;
      follow(shape, i, body, !gone);
      if (gone) return;
      const root = shape.root(i);
      root.scale.setScalar(0.97 + (i % 2) * 0.05);
      root.rotation.z = root.position.y = 0;
      shape.wool(i, WOOL);
      sharpen(this.stage, shape, i, sheep);
      if (sheep.fallen !== null) return this.lieDown(shape, i, sheep, LIES.sheep);
      const speed =
        pose === 'walk'
          ? SHEEP.walk / (STRIDE.sheep.run * 1.15)
          : pose === 'run'
            ? SHEEP.run / STRIDE.sheep.run
            : 1;
      // They trot ahead of whoever drives them.
      shape.play(i, pose === 'walk' ? 'run' : pose, { speed, fade: 0.25, from: (i * 0.37) % 1 });
      if (pose === 'run' && shape.mesh.visible && now(5)) {
        const { x, z } = body.position;
        this.stage.dust({ x: x + random(-0.2, 0.2), y: 0.08, z }, 1, 0.16);
      }
    });
    if (shape.mesh.visible) shape.update(frame.delta);
  }
  /** Shows where the closest pair goes, and whether the player is too close to it. */
  private drawArrows(pairs: readonly Pair[], hero: Vec2): void {
    const { arrows } = this;
    const { show, time, scare } = arrows.material.uniforms;
    const gapOf = ({ sheep }: Pair) =>
      Math.min(...sheep.filter(({ gone }) => !gone).map(({ body }) => distance(body.position, hero)));
    const on = pairs.find((pair) => pair.goes !== 'no' && gapOf(pair) < SHEEP.stops);
    show!.value = damp(show!.value as number, on ? 1 : 0, on ? 8 : 5, frame.delta);
    arrows.visible = (show!.value as number) > 0.02;
    if (!on) return;
    const here = on.sheep.filter(({ gone }) => !gone);
    const x = here.reduce((sum, { body }) => sum + body.position.x, 0) / here.length;
    const z = here.reduce((sum, { body }) => sum + body.position.z, 0) / here.length;
    arrows.position.set(
      x + Math.sin(on.heading) * (ARROWS.ahead + 0.5),
      0.06,
      z + Math.cos(on.heading) * (ARROWS.ahead + 0.5),
    );
    arrows.rotation.z = on.heading;
    arrows.scale.set(ARROWS.wide, ARROWS.long, 1);
    const tooClose = on.scared ? 1 : clamp((SHEEP.scared + WARNS - gapOf(on)) / WARNS, 0, 1);
    scare!.value = damp(scare!.value as number, tooClose, 10, frame.delta);
    time!.value = ((time!.value as number) + frame.delta * (on.scared ? 2.4 : 1.3)) % 1;
  }

  // ---------- The lasso ----------

  private drawRope(): void {
    const { stage, rope, loop: ring, hand, end } = this;
    const { led, flying } = stage.game.home.catching;
    rope.visible = ring.visible = !!led;
    if (!led) return;
    this.hero.hand(hand);
    const { body } = led;
    const x = lerp(body.previous.x, body.position.x, frame.alpha);
    const z = lerp(body.previous.z, body.position.z, frame.alpha);
    const [sin, cos] = [Math.sin(body.yaw), Math.cos(body.yaw)];
    end.set(x + sin * NECK.ahead, 0, z + cos * NECK.ahead);
    end.y = stage.heightAt(x, z) + NECK.high;
    if (flying > 0) {
      const k = 1 - flying / LASSO.flies;
      // Over the head, and down around the neck.
      end.lerpVectors(hand, end, k);
      end.y += Math.sin(k * Math.PI) * 1.5;
      ring.position.copy(end);
      ring.rotation.set(0.25, frame.time * 16, 0);
      ring.scale.setScalar(lerp(0.9, 1.5, Math.sin(k * Math.PI)));
    } else {
      ring.position.copy(end);
      ring.rotation.set(0, body.yaw, 0);
      ring.rotateX(NECK.lean);
      const size = ring.scale.x + (NECK.size - ring.scale.x) * smooth(14);
      ring.scale.setScalar(size);
      // The rope is tied in front, where the hero is.
      end.addScaledVector(away.subVectors(hand, end).normalize(), NECK.size * 0.42);
    }
    this.hang(
      hand,
      end,
      flying > 0 ? 0.12 : clamp((LASSO.rope + 0.9 - hand.distanceTo(end)) * 0.4, 0.06, 0.62),
    );
  }
  /** A rope from one place to another that hangs in the middle. */
  private hang(from: Vector3, to: Vector3, sag: number): void {
    this.bends.forEach((bend, i) => {
      const k = i / (this.bends.length - 1);
      bend.lerpVectors(from, to, k);
      bend.y -= Math.sin(k * Math.PI) * sag;
    });
    const { knots, sides, thick } = ROPE;
    const shape = new TubeGeometry(new CatmullRomCurve3(this.bends), knots, thick, sides);
    for (const name of ['position', 'normal']) {
      const place = this.rope.geometry.getAttribute(name) as BufferAttribute;
      place.array.set(shape.getAttribute(name).array);
      place.needsUpdate = true;
    }
  }
  dispose(): void {
    for (const { shape } of [...this.hens.values(), ...this.pairs.values()]) shape.dispose();
    this.rope.geometry.dispose();
  }
}
const away = new Vector3();

/** As many corners as the rope always has, in its color. */
function ropeShape(): BufferGeometry {
  const line = new CatmullRomCurve3([new Vector3(), new Vector3(0, 0, 1)]);
  const shape = new TubeGeometry(line, ROPE.knots, ROPE.thick, ROPE.sides);
  const { r, g, b } = new Color(palette.string[0]);
  const { count } = shape.getAttribute('position');
  const color = Float32Array.from({ length: count * 3 }, (_, i) => [r, g, b][i % 3]!);
  shape.deleteAttribute('uv');
  return shape.setAttribute('color', new BufferAttribute(color, 3));
}
