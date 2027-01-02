import type { Vector2 } from 'three';
import { Group, Matrix4, Mesh, Object3D, Quaternion, type Vector4, Vector3 } from 'three';
import { showsCircle } from '../../app/circles';
import { live } from '../../app/live';
import { HEARS, overlay, WATCHERS } from '../../app/overlay';
import { ui } from '../../app/scale';
import { ALARM, QUARRIES, SHOT } from '../../core/data';
import type { GameEvents } from '../../core/gameEvents';
import type { Spot } from '../../core/home/cover';
import type { Prey } from '../../core/home/prey';
import { headFactor } from '../../core/rules/stalk';
import { angleDelta, clamp, distance, headingTo, lerp, type Vec2 } from '../../core/math';
import { arrowBefore } from '../craft/bowInHand';
import { withLeaves } from '../craft/foliage';
import { BUSHY } from '../craft/trees';
import { thicket, twigs } from '../craft/cover';
import { EYES, senses } from '../craft/marks';
import { arrowInHand } from '../craft/tools';
import { ease, frame, smooth } from '../engine/frame';
import { drawMark } from '../engine/mark';
import type { Flock } from '../engine/flock';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { offScreen } from './edgeSign';
import { TALL } from './herdShape';

/** The arrow above an animal stays below the words at the top, in pixels of the interface. */
const MARK_TOP = 212;

/** Paces around the hero in which bushes stand and twigs lie, and how far the hero goes before it looks again. */
const BUSHES = 46;
const TWIGS = 30;
const AGAIN = 5;
/** Animals further away than this cannot notice anything, so what they see is left out. */
const MATTERS = 32;
/** Seconds that a sound shows. */
const HEARD = 3.4;
/** Seconds that the halves of an arrow fly, and until they are gone. They are larger, to be seen from afar. */
const BROKEN = { flies: 0.55, lies: 2.6, size: 1.6 };
/** Whoever is this close and in view needs no sign of what they do. */
const IN_SIGHT = SHOT.reach + 4;
/** Signs of what is beside the hunter or behind them lie this far from the side, in pixels, and between these parts of the page. */
const EDGE = { side: 34, beside: 0.44, behind: 0.62 };
/** How high an arrow starts. */
const FLIES_FROM = 1.25;
/** How large the rings of the shot are, in pixels. */
const RING = { from: 92, to: 14 };
/** The gauges are full a bit above the limit. */
const MOST = 1.35;
const LEAVES = [palette.leaves[0], palette.leaves[1]];
const AHEAD = new Vector3(0, 0, 1);

interface Heard {
  at: Vec2;
  age: number;
  /** How unsure the hunter is, in paces. */
  blur: number;
}
const flight = new Vector3();
const turn = new Quaternion();
const tilt = new Matrix4();

/** Bushes to hide in, and on a hunt everything that a hunter notices: sounds, eyes, twigs and the shot. */
export class StalkView implements View {
  private readonly stage: Stage;
  private readonly bushes: Flock;
  private readonly twigs: Flock;
  private readonly grown = new Map<Spot, number>();
  private readonly lying = new Map<Spot, number>();
  private readonly field = senses();
  private readonly arrow = new Object3D();
  /** What is left of an arrow that missed: its head and its feathers. */
  private readonly halves = (['head', 'tail'] as const).map((half) => {
    const object = new Group();
    for (const part of arrowBefore(half)) object.add(new Mesh(...part));
    object.visible = false;
    return object;
  });
  private readonly heard: (Heard | null)[] = Array.from({ length: HEARS }, () => null);
  private from: Vec2 | null = null;
  private known = '';
  private told = '';
  private hidesIn: Spot | null = null;

  constructor(stage: Stage) {
    this.stage = stage;
    const bushes = thicket(stage.models);
    this.bushes = stage.flock(bushes, { room: 96, ...withLeaves(bushes, BUSHY) });
    this.twigs = stage.flock(twigs(), { room: 32, cast: false });
    this.field.frustumCulled = false;
    this.field.visible = false;
    stage.root.add(this.field);
    const shaft = new Group().add(arrowInHand(stage.models));
    shaft.scale.setScalar(1.35);
    this.arrow.add(shaft);
    this.arrow.visible = false;
    stage.stand(this.arrow, ...this.halves);
    stage.on('preyHeard', (sound) => this.hear(sound));
    stage.on('arrowLoosed', (shot) => this.fly(shot));
    stage.on('twigSnaps', ({ at }) => {
      stage.chips.burst({ x: at.x, y: 0.15, z: at.z }, palette.hunt.twig, 9, {
        speed: 1.8,
        up: 2.6,
        size: 0.1,
        life: 0.6,
      });
      this.from = null;
    });
    stage.on('arrowMissed', ({ at, from }) => this.breaks(at, headingTo(from, at)));
    stage.on('huntStarts', () => {
      this.from = null;
      this.heard.fill(null);
    });
    stage.on('huntEnds', () => (this.from = null));
  }

  update(): void {
    const { stage } = this;
    const { stalk } = stage.game.home;
    this.grow();
    this.hide();
    this.drawSenses();
    this.drawHeard();
    this.drawWatchers();
    this.drawShot();
    this.drawGauges();
    // The interface reads the game only after an event, and walking is none.
    const { hero } = stage.game.home;
    const state = stalk.active
      ? `${stalk.canDraw},${!!stalk.target},${stalk.isClear},${!!stalk.bush},${stalk.byRiver},${stalk.step.how},${!!stalk.watcher},${Math.round(stalk.alarm * 4)},${stalk.drawn !== null}`
      : `${Math.round(hero.position.x / 3)},${Math.round(hero.position.z / 3)}`;
    if (state === this.told) return;
    this.told = state;
    live.touch();
  }

  // ---------- Bushes and twigs ----------

  private grow(): void {
    const { stalk, hero, plants, pieces } = this.stage.game.home;
    const now = `${plants.version},${pieces.version},${stalk.active}`;
    if (this.from && this.known === now && distance(this.from, hero.position) < AGAIN) return;
    this.from = { ...hero.position };
    this.known = now;
    const { cover } = stalk;
    this.sync(this.bushes, this.grown, cover.bushes(this.from, BUSHES), 0.92, 0.22);
    this.sync(this.twigs, this.lying, stalk.active ? cover.twigs(this.from, TWIGS) : [], 0.9, 0.25);
  }
  private sync(flock: Flock, known: Map<Spot, number>, now: readonly Spot[], least: number, more: number) {
    const wanted = new Set(now);
    for (const [spot, slot] of known)
      if (!wanted.has(spot)) {
        flock.remove(slot);
        known.delete(spot);
      }
    for (const spot of wanted)
      if (!known.has(spot))
        known.set(spot, flock.add(spot.x, 0, spot.z, spot.look * 6.3, least + spot.look * more));
  }
  /** The leaves shake around whoever goes in or out. */
  private hide(): void {
    const { stage } = this;
    const { stalk, hero } = stage.game.home;
    const bush = stalk.active ? stalk.bush : stalk.cover.hides(hero.position);
    if (bush === this.hidesIn) return;
    const moved = bush ?? this.hidesIn;
    this.hidesIn = bush;
    const slot = moved && this.grown.get(moved);
    if (!moved || slot === undefined) return;
    const { x, z, look } = moved;
    const size = 0.92 + look * 0.22;
    stage.tween(0.5, (k) => {
      // It may be gone by now, with its place taken by another.
      if (this.grown.get(moved) !== slot) return;
      const wave = Math.sin(k * 17) * (1 - k) * 0.1;
      this.bushes.set(slot, x, 0, z, look * 6.3 + wave * 0.6, size * (1 + wave), size * (1 - wave));
    });
    stage.chips.burst({ x, y: 0.8, z }, LEAVES, 7, { speed: 1.5, up: 2.2, size: 0.12, gravity: 4 });
  }

  // ---------- Ears and eyes ----------

  private drawSenses(): void {
    const { field, stage } = this;
    const { stalk, hero, wind } = stage.game.home;
    const { uniforms } = field.material;
    const { show, noise, time, eyes, minds } = uniforms;
    show!.value += ((stalk.active ? 1 : 0) - show!.value) * smooth(4);
    field.visible = show!.value > 0.01;
    if (!field.visible) return;
    const x = lerp(hero.previous.x, hero.position.x, frame.alpha);
    const z = lerp(hero.previous.z, hero.position.z, frame.alpha);
    field.position.set(Math.round(x / 4) * 4, 0.06, Math.round(z / 4) * 4);
    stage.drape(field);
    (uniforms.hero!.value as Vector2).set(x, z);
    (uniforms.wind!.value as Vector2).set(Math.sin(wind.heading), Math.cos(wind.heading));
    noise!.value = stalk.noise;
    time!.value = frame.time;
    const near = stalk.active ? this.near() : [];
    for (let i = 0; i < EYES; i++) {
      const one = near[i];
      const mind = (minds!.value as Vector2[])[i]!;
      if (!one) {
        mind.x = 0;
        continue;
      }
      const { position, previous, yaw } = one.body;
      (eyes!.value as Vector4[])[i]!.set(
        lerp(previous.x, position.x, frame.alpha),
        lerp(previous.z, position.z, frame.alpha),
        Math.sin(yaw),
        Math.cos(yaw),
      );
      const { eyes: its, alarm, quarry, wary } = one;
      const wanted = headFactor(its.head) * stalk.shown * wary * QUARRIES[quarry].sees;
      mind.x = mind.x ? lerp(mind.x, wanted, smooth(7)) : wanted;
      mind.y = alarm;
    }
  }
  /** Those that may notice something, the closest first. */
  private near(): Prey[] {
    const { stalk, hero } = this.stage.game.home;
    const gap = ({ body }: Prey) => distance(body.position, hero.position);
    return stalk.prey
      .filter((one) => one.stands && !one.flees && gap(one) < MATTERS)
      .sort((a, b) => gap(a) - gap(b))
      .slice(0, EYES);
  }

  private hear({ at, away, sound, white }: GameEvents['preyHeard']): void {
    const { stage, heard } = this;
    if (!stage.game.home.stalk.active) return;
    const free = heard.indexOf(null);
    const i = free >= 0 ? free : heard.reduce((old, one, k) => (one!.age > heard[old]!.age ? k : old), 0);
    heard[i] = { at, age: 0, blur: Math.max(1.2, away * 0.1) };
    const sign = overlay.get(`heard-${i}`);
    if (!sign) return;
    sign.dataset.sound = white ? 'bell' : sound;
    sign.dataset.far = away > 40 ? 'far' : away > 18 ? 'mid' : 'near';
  }
  private drawHeard(): void {
    const { stage, heard } = this;
    heard.forEach((one, i) => {
      const name = `heard-${i}`;
      if (one) one.age += frame.delta;
      if (!one || one.age > HEARD || !stage.game.home.stalk.active) {
        heard[i] = null;
        return overlay.place(name, null);
      }
      const k = one.age / HEARD;
      const to = stage.toScreen(one.at.x, 0.8, one.at.z);
      const sign = overlay.get(name);
      if (!sign) return;
      const { hero } = stage.game.home;
      const isOut = !to || offScreen(to);
      if (!isOut && distance(one.at, hero.position) < IN_SIGHT) return overlay.place(name, null);
      sign.classList.toggle('heard--edge', isOut);
      if (isOut) this.beside(name, one.at);
      else overlay.place(name, to);
      // As wide as the hunter is unsure, from here.
      const wide = (one.blur / Math.max(1, distance(one.at, hero.position))) * window.innerHeight * 0.5;
      sign.style.setProperty('--wide', `${clamp(wide, 24, 64).toFixed(0)}px`);
      sign.style.setProperty('--k', k.toFixed(3));
      sign.style.opacity = (Math.min(1, k * 9) * (1 - ease.inOut(clamp((k - 0.62) / 0.38, 0, 1)))).toFixed(2);
    });
  }

  /** What is not in view has its sign at the left or the right, lower the further it is behind the hunter. */
  private beside(name: string, at: Vec2): void {
    const { stalk, hero } = this.stage.game.home;
    const off = angleDelta(stalk.look, headingTo(hero.position, at));
    const behind = clamp((Math.abs(off) - 0.4) / (Math.PI - 0.4), 0, 1);
    const isLeft = off > 0;
    const side = EDGE.side * ui.scale;
    overlay.place(name, {
      x: isLeft ? side : window.innerWidth - side,
      y: window.innerHeight * lerp(EDGE.beside, EDGE.behind, behind),
    });
    const down = behind * 0.9;
    overlay.get(name)?.style.setProperty('--angle', `${(isLeft ? Math.PI - down : down).toFixed(3)}rad`);
  }

  /** Above everybody who notices something: how sure they are. */
  private drawWatchers(): void {
    const { stage } = this;
    const { stalk, hero } = stage.game.home;
    const all = stalk.active
      ? stalk.prey.filter(
          ({ stands, alarm, body, held }) =>
            stands && held <= 0 && alarm > 0.03 && distance(body.position, hero.position) < 46,
        )
      : [];
    for (let i = 0; i < WATCHERS; i++) {
      const name = `watcher-${i}`;
      const one = all[i];
      const at = one && stage.toScreen(one.body.position.x, TALL[one.quarry].above, one.body.position.z);
      const isOut = one !== undefined && (!at || offScreen(at));
      // One that looks up behind the hunter matters most of all.
      if (isOut && one.alarm >= ALARM.looks) this.beside(name, one.body.position);
      else overlay.place(name, at && !isOut ? at : null);
      const sign = overlay.get(name);
      if (!one || !sign) continue;
      sign.style.setProperty('--part', one.alarm.toFixed(3));
      const mood = one.flees ? 'runs' : one.alarm >= ALARM.looks ? 'looks' : 'calm';
      if (sign.dataset.mood !== mood) sign.dataset.mood = mood;
    }
  }

  // ---------- The shot ----------

  private drawShot(): void {
    const { stage } = this;
    const { stalk } = stage.game.home;
    const { target, drawn } = stalk;
    const sign = overlay.get('shot-ring');
    if (!sign) return;
    const isOn = showsCircle('hunting');
    if (!stalk.active || !target) {
      overlay.place('shot-mark', null);
      return overlay.place('shot-ring', null);
    }
    const { position, previous } = target.body;
    const x = lerp(previous.x, position.x, frame.alpha);
    const z = lerp(previous.z, position.z, frame.alpha);
    const { chest, above } = TALL[target.quarry];
    overlay.place('shot-ring', isOn ? stage.toScreen(x, chest, z) : null);
    // Without the circle a small arrow says who it is about.
    const mark = { drop: 0, isRight: stalk.isSteady, isBlocked: !stalk.isClear };
    const over = isOn ? null : stage.toScreen(x, above, z);
    // From close by its head is higher than the words at the top.
    if (over) over.y = Math.max(over.y, MARK_TOP * ui.scale);
    drawMark('shot-mark', over, mark);
    if (!isOn) return;
    const { gold, ring } = stalk;
    const size = (part: number) => (RING.to + part * (RING.from - RING.to)).toFixed(1);
    const [band, closing] = sign.querySelectorAll('circle');
    band?.setAttribute('r', size(gold));
    closing?.setAttribute('r', size(ring ?? 1));
    const state = !stalk.isClear
      ? 'blocked'
      : drawn === null
        ? 'ready'
        : drawn < SHOT.draw
          ? 'pulls'
          : ring! <= gold
            ? 'gold'
            : 'aims';
    if (sign.dataset.state !== state) sign.dataset.state = state;
  }
  private fly({ from, to, seconds, isHit, quarry }: GameEvents['arrowLoosed']): void {
    const { arrow, stage } = this;
    const away = distance(from, to);
    const last = isHit ? TALL[quarry].chest : 0.15;
    flight.set(to.x - from.x, last - FLIES_FROM, to.z - from.z).normalize();
    turn.setFromUnitVectors(AHEAD, flight);
    arrow.setRotationFromMatrix(tilt.makeRotationFromQuaternion(turn));
    arrow.visible = true;
    stage.tween(
      Math.max(0.05, seconds),
      (k) => {
        const arc = Math.sin(k * Math.PI) * away * 0.02;
        arrow.position.set(lerp(from.x, to.x, k), lerp(FLIES_FROM, last, k) + arc, lerp(from.z, to.z, k));
        const { x, y, z } = arrow.position;
        stage.sparks.add({ x, y, z }, palette.white, { size: 0.24, life: 0.22 });
      },
      () => {
        arrow.visible = false;
        if (isHit)
          stage.sparks.burst({ x: to.x, y: last, z: to.z }, [palette.gold, palette.goldLight], 26, {
            up: 4,
          });
      },
    );
  }

  /** It snaps where it lands. Both halves jump up, fall down and are gone after a moment. */
  private breaks(at: Vec2, way: number): void {
    const { stage } = this;
    stage.dust({ x: at.x, y: 0.1, z: at.z }, 9, 0.18);
    stage.chips.burst({ x: at.x, y: 0.3, z: at.z }, palette.hunt.twig, 10, {
      speed: 2,
      up: 3,
      size: 0.09,
      life: 0.6,
    });
    this.halves.forEach((half, i) => {
      const aside = way + (i ? -2.2 : 0.7);
      half.visible = true;
      stage.tween(
        BROKEN.lies,
        (k) => {
          const up = Math.min(1, (k * BROKEN.lies) / BROKEN.flies);
          const gone = clamp((1 - k) * 6, 0, 1);
          half.position.set(
            at.x + Math.sin(aside) * up * 0.75,
            0.06 + Math.sin(up * Math.PI) * (i ? 1.1 : 0.7),
            at.z + Math.cos(aside) * up * 0.75,
          );
          half.rotation.set((1 - up) * (i ? 9 : -7), way + (i ? 2.1 : 0.5) * up, 0);
          half.scale.setScalar(BROKEN.size * gone);
        },
        () => (half.visible = false),
      );
    });
  }

  // ---------- The interface ----------

  private drawGauges(): void {
    const { stalk, wind } = this.stage.game.home;
    if (!stalk.active) return;
    const gauges = overlay.get('senses');
    if (gauges) {
      const set = (name: string, part: number) => {
        gauges.style.setProperty(`--${name}`, (Math.min(part, MOST) / MOST).toFixed(3));
        const level = part >= 1 ? 'over' : part > 0.66 ? 'close' : 'safe';
        if (gauges.dataset[name] !== level) gauges.dataset[name] = level;
      };
      set('heard', stalk.heard);
      set('seen', stalk.seen);
    }
    const dial = overlay.get('hunt-wind');
    if (!dial) return;
    const [flow, way] = dial.querySelectorAll<SVGGElement>('[data-part]');
    // Up is where the hunter looks.
    const look = lerp(stalk.lookedAt, stalk.look, frame.alpha);
    if (flow) flow.style.rotate = `${(look - wind.heading).toFixed(3)}rad`;
    const { watcher } = stalk;
    const { position } = this.stage.game.home.hero;
    if (!way) return;
    way.style.opacity = watcher ? '1' : '0';
    if (!watcher) return;
    const { x, z } = watcher.body.position;
    const to = Math.atan2(x - position.x, z - position.z);
    way.style.rotate = `${(look - to).toFixed(3)}rad`;
    const along = Math.cos(to - wind.heading);
    const state = along > 0.25 ? 'bad' : along < -0.25 ? 'good' : 'fair';
    if (dial.dataset.wind !== state) dial.dataset.wind = state;
  }

  dispose(): void {
    this.field.geometry.dispose();
    this.field.material.dispose();
  }
}
