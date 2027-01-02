import {
  AdditiveBlending,
  type BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  Vector3,
} from 'three';
import { pops } from '../../app/pops';
import { FORGE_SHOWN, HOT, type ItemId } from '../../core/data';
import type { GameEvents } from '../../core/gameEvents';
import type { Piece } from '../../core/home/pieces';
import { spotsOf } from '../../core/home/smithy';
import { clamp, damp, distance, lerp, type Vec2 } from '../../core/math';
import { ANVIL_TOP, COALS_TOP, embers } from '../craft/forge';
import type { OrderLook } from '../craft/finish';
import { cooled, HotMaterial, hotStages } from '../craft/hotMetal';
import { ease, frame, now, random, smooth } from '../engine/frame';
import { bake, isSolidMesh, type Part } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { GreatFlame } from '../craft/nature';
import type { HeroView } from './heroView';
import { palette } from '../palette';

const grip = new Vector3();
const wanted = new Vector3();
const hand = new Vector3();
const way = new Vector3();

const TOP = ANVIL_TOP;
/** Metal lies between the coals, and not on top. */
const IN_COALS = COALS_TOP + 0.05;
/** How high it is lifted on its way to the anvil. */
const LIFT = 0.28;
/** From the middle of the metal to where the tongs hold it, and from there to the hand. */
const GRIP = 0.34;
const REACH = 0.72;
/** The tongs of KayKit: where they bite and where a hand holds them, and how large they are. */
const TONGS = { jaws: 0.5, hand: -0.42, size: 0.78 } as const;
/** Flames further away than this are not drawn. */
const IN_SIGHT = 32;
const UP = new Vector3(0, 1, 0);

interface Fire extends Vec2 {
  key: string;
  flame: GreatFlame;
  coals: Mesh<BufferGeometry, MeshBasicMaterial>;
  dark: () => void;
}
interface Laid {
  id: ItemId;
  /** On the anvil, and in the coals. */
  at: Vec2;
  fire: Vec2;
  turn: number;
  look: OrderLook | null;
  bar: Group;
  done: Group;
  object: Group;
  from: number;
  /** 0 in the coals, and 1 on the anvil. */
  out: number;
}

/**
 * The coal fire of every anvil, and the metal that the hero works on. It gets hot in the coals and lies on the
 * anvil while it is gold, and every blow makes it look more like what it becomes.
 */
export class ForgeView implements View {
  private readonly stage: Stage;
  private readonly material = new HotMaterial();
  private metal: Laid | null = null;
  private readonly hero: HeroView;
  private readonly tongs: Object3D;
  private fires: Fire[] = [];
  private shown = '';
  /** How high the flames are at the anvil in use, and how far the arm is out. */
  private blaze = 0;
  private arm = 0;
  /** What was made just now. */
  private cold: Group | null = null;
  private heat = 0;
  /** From 1 to 0 after a blow. */
  private hit = 0;
  private halo: { dark: () => void; on: boolean } | null = null;

  constructor(stage: Stage, hero: HeroView) {
    this.stage = stage;
    this.hero = hero;
    this.tongs = stage.models.make('tongs', 1);
    this.tongs.visible = false;
    stage.root.add(this.tongs);
    stage.on('metalLaid', (laid) => this.lay(laid));
    stage.on('hotBlow', ({ at, good, n }) => this.blow(at, good, n));
    stage.on('forged', () => this.finish());
    stage.on('orderDone', () => this.finish());
  }

  /** Where it glows, for the one real light, and how much. */
  get glow(): { at: Vec2; heat: number } | null {
    return this.metal && { at: this.metal.at, heat: this.heat };
  }

  update(): void {
    this.burn();
    const { metal, stage, material } = this;
    const { hot, isWalking } = stage.game.home.smithy;
    if (metal && !hot) this.finish();
    if (!metal || !hot) return this.holdTongs(null);
    const wanted = hot.struck && hot.blows ? 0.12 : hot.heat;
    // It turns gold at once, so nobody has to guess.
    this.heat += (wanted - this.heat) * (hot.isGold ? smooth(30) : smooth(16));
    material.glow(this.heat);
    this.hit = Math.max(0, this.hit - frame.delta * 5);
    const { bar, done, object } = metal;
    const { blows } = hot;
    bar.visible = blows === 0;
    done.visible = blows > 0;
    material.from(blows ? metal.from : -100);
    // Thick and short first. Every blow makes it longer and flatter.
    const k = Math.min(1, blows / 2);
    done.scale.set(0.74 + 0.26 * k, 1.5 - 0.5 * k, 1.16 - 0.16 * k);
    object.scale.set(1 + this.hit * 0.16, 1 - this.hit * 0.3, 1 + this.hit * 0.16);
    this.carry(metal, hot.inFire, hot.struck);
    this.holdTongs(isWalking ? null : metal);
    const { at } = metal;
    if (hot.isGold && now(34))
      stage.sparks.add(
        { x: at.x + random(-0.4, 0.4), y: TOP + 0.15, z: at.z + random(-0.2, 0.2) },
        palette.forgeSparks,
        { velocity: [random(-0.5, 0.5), random(1, 2.2), random(-0.5, 0.5)], size: 0.08, life: 0.5 },
      );
    if (metal.out > 0.9) this.shine(hot.isGold);
    else this.dim();
  }
  dispose(): void {
    this.clear();
    for (const fire of this.fires) this.putOut(fire);
    this.material.dispose();
  }

  private lay({ item: id, metal: at, fire, turn, look }: GameEvents['metalLaid']): void {
    this.clear();
    if (this.cold) this.takeAway(this.cold);
    const { stage } = this;
    const { bar, done, from } = hotStages(stage.models, id, this.material);
    const object = new Group().add(bar, done);
    object.position.set(fire.x, IN_COALS, fire.z);
    object.rotation.y = turn + Math.PI / 2;
    object.traverse((node) => {
      if (isSolidMesh(node)) node.castShadow = node.receiveShadow = false;
    });
    stage.stand(object);
    stage.pop(object);
    this.heat = 0.1;
    this.metal = { id, at, fire, turn, look, bar, done, object, from, out: 0 };
  }
  /** Between the coals and the anvil, in an arc. A blow that comes too early is quick about it. */
  private carry(metal: Laid, inFire: boolean, isStruck: boolean): void {
    const { at, fire, object } = metal;
    const step = frame.delta / (isStruck ? 0.15 : HOT.carry);
    metal.out = clamp(metal.out + (inFire ? -step : step), 0, 1);
    const k = ease.inOut(metal.out);
    object.position.set(
      lerp(fire.x, at.x, k),
      lerp(IN_COALS, TOP, k) + Math.sin(metal.out * Math.PI) * LIFT,
      lerp(fire.z, at.z, k),
    );
  }
  /** The left hand holds the metal with the tongs, wherever it is. */
  private holdTongs(metal: Laid | null): void {
    const { tongs, stage, hero } = this;
    this.arm = damp(this.arm, metal ? 1 : 0, 14, frame.delta);
    tongs.visible = this.arm > 0.5 && !!metal;
    if (!metal) return;
    const { x, y, z } = metal.object.position;
    const from = stage.game.home.hero.position;
    const back = Math.atan2(from.x - x, from.z - z);
    grip.set(x + Math.sin(back) * GRIP, y + 0.08 + stage.heightAt(x, z), z + Math.cos(back) * GRIP);
    wanted.set(grip.x + Math.sin(back) * REACH, grip.y + 0.2, grip.z + Math.cos(back) * REACH);
    hero.holdOut(wanted, this.arm, hand);
    const long = TONGS.jaws - TONGS.hand;
    way.subVectors(grip, hand);
    tongs.scale.set(TONGS.size, way.length() / long, TONGS.size);
    way.normalize();
    tongs.quaternion.setFromUnitVectors(UP, way);
    tongs.position.copy(grip).addScaledVector(way, -TONGS.jaws * tongs.scale.y);
  }

  // ---------- Fires ----------

  private burn(): void {
    this.sync();
    const { stage, metal } = this;
    const { smithy, hero } = stage.game.home;
    this.blaze = damp(this.blaze, smithy.hot ? 1 : 0, 5, frame.delta);
    for (const fire of this.fires) {
      const isNear = distance(fire, hero.position) < IN_SIGHT;
      fire.flame.object.visible = fire.coals.visible = isNear;
      if (!isNear) continue;
      const use = metal && distance(metal.fire, fire) < 0.1 ? this.blaze : 0;
      // The flames bow when the metal comes in between.
      const high = 0.34 + use * 0.24;
      fire.flame.object.scale.set(0.62, high, 0.86);
      fire.flame.update();
      const pulse = 0.5 + Math.sin(frame.time * 2.3 + fire.x) * 0.12 + use * 0.3;
      fire.coals.material.color.setScalar(pulse);
      if (!now(2 + use * 10)) continue;
      stage.sparks.add(
        { x: fire.x + random(-0.18, 0.18), y: COALS_TOP + 0.2, z: fire.z + random(-0.28, 0.28) },
        palette.embers,
        {
          velocity: [random(-0.25, 0.25), random(0.8, 1.9), random(-0.25, 0.25)],
          size: 0.09,
          life: 1.1,
          wander: 0.4,
        },
      );
    }
  }
  /** An anvil that is being moved does not burn. */
  private sync(): void {
    const { stage } = this;
    const { pieces, builder } = stage.game.home;
    const key = `${pieces.version},${builder.moving?.key ?? ''}`;
    if (key === this.shown) return;
    this.shown = key;
    const anvils = pieces.list.filter((p) => p.id === 'anvil' && p !== builder.moving);
    const keyOf = ({ x, z, turn }: Piece) => `${x},${z},${turn}`;
    const wanted = new Set(anvils.map(keyOf));
    for (const fire of this.fires) if (!wanted.has(fire.key)) this.putOut(fire);
    this.fires = this.fires.filter((fire) => wanted.has(fire.key));
    for (const anvil of anvils) {
      const name = keyOf(anvil);
      if (!this.fires.some((fire) => fire.key === name)) this.fires.push(this.light(anvil, name));
    }
  }
  private light(anvil: Piece, key: string): Fire {
    const { stage } = this;
    const { fire, turn } = spotsOf(anvil);
    const flame = new GreatFlame(true);
    flame.object.position.set(fire.x, COALS_TOP - 0.02, fire.z);
    flame.object.rotation.y = turn;
    const [[shape]] = bake(embers()) as [Part];
    const coals = new Mesh(shape, new MeshBasicMaterial({ vertexColors: true, blending: AdditiveBlending }));
    coals.material.transparent = true;
    coals.material.depthWrite = false;
    coals.position.set(fire.x, COALS_TOP + 0.004, fire.z);
    coals.rotation.y = turn;
    stage.stand(flame.object, coals);
    const dark = stage.halo({ ...fire, y: COALS_TOP + 0.1 }, palette.fire, 3);
    return { ...fire, key, flame, coals, dark };
  }
  private putOut({ flame, coals, dark }: Fire): void {
    dark();
    this.stage.root.remove(flame.object, coals);
    flame.dispose();
    coals.geometry.dispose();
    coals.material.dispose();
  }
  private shine(on: boolean): void {
    if (this.halo?.on === on) return;
    this.halo?.dark();
    const { at } = this.metal!;
    this.halo = {
      on,
      dark: this.stage.halo({ ...at, y: TOP + 0.2 }, palette.hotMetal[2], on ? 2.3 : 1.3, true),
    };
  }

  private blow(at: Vec2, good: boolean, n: number): void {
    const { stage } = this;
    const from = { ...at, y: TOP + 0.15 };
    this.hit = 1;
    stage.shake(good ? 0.16 : 0.07);
    stage.sparks.burst(from, palette.forgeSparks, good ? 52 : 14, {
      speed: good ? 8 : 4,
      up: good ? 7 : 4,
      life: good ? 0.6 : 0.4,
      size: 0.11,
    });
    // The dark skin that falls off.
    stage.chips.burst(from, palette.scale, good ? 12 : 7, { speed: 3, up: 2.4, size: 0.09 });
    const screen = stage.toScreen(at.x, 1.9, at.z);
    if (good && screen) pops.emit('float', { ...screen, text: n > 1 ? `Good! ${n}` : 'Good!', tone: 'gold' });
  }

  /** It is cooled in a cloud of steam, and shows itself for a moment. */
  private finish(): void {
    const { metal, stage } = this;
    if (!metal) return;
    const { id, at, turn, look } = metal;
    this.clear();
    stage.dust({ ...at, y: TOP + 0.2 }, 7, 0.17);
    const object = cooled(stage.models, id, look);
    object.position.set(at.x, TOP, at.z);
    object.rotation.y = turn + Math.PI / 2;
    object.traverse((node) => {
      if (isSolidMesh(node)) node.castShadow = true;
    });
    stage.stand(object);
    this.cold = object;
    stage.tween(
      FORGE_SHOWN,
      (k) => {
        const gone = ease.inOut(Math.max(0, (k - 0.85) / 0.15));
        object.scale.setScalar(Math.max(0.01, (1 + 0.18 * (1 - ease.back(Math.min(1, k * 6)))) * (1 - gone)));
      },
      () => this.takeAway(object),
    );
  }
  private takeAway(object: Group): void {
    this.stage.root.remove(object);
    free(object);
    if (this.cold === object) this.cold = null;
  }
  private dim(): void {
    this.halo?.dark();
    this.halo = null;
  }
  private clear(): void {
    this.dim();
    if (!this.metal) return;
    this.stage.root.remove(this.metal.object);
    free(this.metal.object);
    this.metal = null;
  }
}
/** The shapes are made for one piece, and the materials belong to everybody. */
function free(object: Group): void {
  object.traverse((node) => {
    if (isSolidMesh(node)) node.geometry.dispose();
  });
}
