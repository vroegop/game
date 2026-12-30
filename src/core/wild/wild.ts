import { BOOST_POWER, FOES, PERFECT_POWER, RING, STRIKE_REACH, XP, type BoostId } from '../data';
import type { Emitter } from '../events';
import type { GameEvents } from '../gameEvents';
import { angleDelta, distance, headingTo, type Vec2 } from '../math';
import type { Player } from '../player';
import type { Rng } from '../rng';
import { levelOf } from '../rules/skills';
import {
  arrivalGap,
  bossGems,
  foeHealth,
  foeWindup,
  gemsKept,
  givesBoost,
  mostAtOnce,
  newWave,
  offerBoosts,
  stageOf,
  type Newcomer,
} from '../rules/waves';
import { Body, MOVES, pushOut } from '../sim/body';
import { ARENA, arenaLayout, WILD_GATE_POSTS, WILD_START } from './arena';
import { Foe } from './foe';

export interface Gem extends Vec2 {
  y: number;
  readonly speed: { x: number; y: number; z: number };
  age: number;
  /** The wave is over, so it comes to the hero from any distance. */
  called: boolean;
}

export interface TripResult {
  safe: boolean;
  /** Waves beaten on this trip. */
  waves: number;
  kills: number;
  gems: number;
  kept: number;
  record: boolean;
}

const HERO_RADIUS = 0.38;
const WALK_SPEED = 5.9;
/** Seconds to stand in the gate before going home. */
const LEAVE_SECONDS = 1.6;
const HURT_SAFE_SECONDS = 1;
/** Everything around the field. It never changes, so one list serves every trip. */
const SCENERY = arenaLayout();

/** One trip to the Wildlands: combat only, with waves that grow until the player leaves or falls. */
export class WildSim {
  readonly hero = new Body(WILD_START, 0.35);
  readonly foes: Foe[] = [];
  readonly gems: Gem[] = [];
  readonly boosts: BoostId[] = [];
  readonly input = { heading: 0, amount: 0 };

  hearts: number;
  gemCount = 0;
  kills = 0;
  wave = 0;
  waveSize = 0;
  /** Foes of this wave that still stand or have to come. */
  foesLeft = 0;
  /** The foe that a strike will hit. */
  target: Foe | null = null;
  /** Perfect strikes in a row. */
  combo = 0;
  /** 0 to 1, while the hero stands in the gate. */
  leaving = 0;
  /** Seconds that blows cannot hurt the hero. */
  safe = 0;
  /** Seconds of slow motion left. It makes a heavy hit feel heavy. */
  slowMotion = 0;
  /** Set while the player picks a boost. Nothing else moves. */
  choice: BoostId[] | null = null;
  /** Set when the trip is over. */
  result: TripResult | null = null;

  /** The shield takes the next blow. */
  guarded = false;

  private readonly player: Player;
  private readonly events: Emitter<GameEvents>;
  private readonly rng: Rng;
  private readonly bestBefore: number;
  private queue: Newcomer[] = [];
  /** Seconds until the next wave, and until the next foe. */
  private rest = 2;
  private arrival = 0;
  /** Seconds until the end of a wave is celebrated. */
  private celebration = 0;
  private ringTime = 0;
  private otherSide = false;

  constructor(world: { player: Player; events: Emitter<GameEvents>; rng: Rng }) {
    this.player = world.player;
    this.events = world.events;
    this.rng = world.rng;
    this.bestBefore = world.player.quests.best;
    this.hearts = this.player.hearts;
  }

  // ---------- What the player sees ----------

  get mostHearts(): number {
    return this.player.hearts;
  }
  get boss(): Foe | null {
    return this.foes.find((f) => f.isBoss && !f.dead) ?? null;
  }
  /** Part of the wave, or of the captain's health, that is left. */
  get waveLeft(): number {
    if (this.boss) return this.boss.health / this.boss.fullHealth;
    return this.wave ? this.foesLeft / this.waveSize : 0;
  }
  /** How far the ring around the target has closed, 0 to 1. */
  get ring(): number {
    return (this.ringTime / (RING.time * (1 + this.count('calm') * 0.35))) % 1;
  }
  /** A strike right now would be perfect. */
  get perfect(): boolean {
    const { ring } = this;
    return !!this.target && ring > RING.from - this.count('calm') * 0.08 && ring < RING.to;
  }
  private count(boost: BoostId): number {
    return this.boosts.filter((b) => b === boost).length;
  }
  private get reach(): number {
    return STRIKE_REACH + this.count('reach') * 0.8;
  }
  private get power(): number {
    return this.player.power * (1 + this.count('blade') * 0.35);
  }

  // ---------- Every step ----------

  step(dt: number): void {
    const { hero } = this;
    hero.begin();
    for (const foe of this.foes) foe.body.begin();
    if (this.choice) return hero.step(dt);
    this.safe = Math.max(0, this.safe - dt);

    if (this.celebration > 0 && !this.result) {
      this.celebration -= dt;
      if (this.celebration <= 0) this.celebrate();
      if (this.choice) return;
    }
    if (!this.result) this.runWave(dt);
    this.walk(dt);
    this.leaveThroughGate(dt);
    this.stepGems(dt);
    for (const foe of [...this.foes]) this.stepFoe(foe, dt);

    const before = this.target;
    this.target = this.result ? null : this.findTarget();
    this.ringTime = this.target && before ? this.ringTime + dt : 0;
  }

  private walk(dt: number): void {
    const { hero, input } = this;
    const { position } = hero;
    const striking = hero.busy && hero.action?.move !== 'hurt';
    const amount = this.result ? 0 : input.amount * (striking ? 0.45 : 1);
    if (amount) {
      if (!hero.busy) hero.heading = input.heading;
      const { x, z } = position;
      hero.advance(WALK_SPEED * (1 + this.count('feet') * 0.15) * amount * dt, input.heading);
      if (ARENA.inland(position.x, position.z) < 2.2) Object.assign(position, { x, z });
    }
    pushOut(position, HERO_RADIUS, SCENERY);
    pushOut(position, HERO_RADIUS, WILD_GATE_POSTS);
    if (amount > 0.1) hero.move('run', 0.7 + input.amount * 0.5);
    else hero.move('idle');
    hero.step(dt);
  }

  /** Standing still in the gate for a moment takes you home. Fighting or walking there does not. */
  private leaveThroughGate(dt: number): void {
    const { hero, input } = this;
    if (this.result) return;
    const inGate =
      !input.amount && !hero.busy && Math.abs(hero.position.x) < 1.2 && Math.abs(hero.position.z) < 1;
    this.leaving = inGate ? this.leaving + dt / LEAVE_SECONDS : 0;
    if (this.leaving >= 1) this.end(true);
  }

  // ---------- Waves ----------

  private runWave(dt: number): void {
    if (!this.foesLeft) {
      this.rest -= dt;
      if (this.rest <= 0) this.startWave();
      return;
    }
    if (!this.queue.length || this.foes.filter((f) => !f.dead).length >= mostAtOnce(this.wave)) return;
    this.arrival -= dt;
    if (this.arrival > 0) return;
    this.spawn(this.queue.shift()!);
    this.arrival = arrivalGap(this.wave);
  }
  private startWave(): void {
    this.wave += 1;
    this.queue = newWave(this.wave, this.rng);
    this.waveSize = this.foesLeft = this.queue.length;
    this.arrival = 0;
    this.guarded = this.count('guard') > 0;
    this.events.emit('waveStarted', { wave: this.wave });
  }
  private spawn({ kind, gem }: Newcomer): void {
    const { rng, hero, wave } = this;
    const boss = kind === 'boss';
    const at = { x: 0, z: 0 };
    for (let tries = 0; tries < 80; tries++) {
      const angle = rng.range(0, Math.PI * 2);
      const d = boss ? rng.range(6, 8) : rng.range(7, 12);
      at.x = hero.position.x + Math.cos(angle) * d;
      at.z = hero.position.z + Math.sin(angle) * d;
      const fromGate = Math.hypot(at.x, at.z);
      const free =
        ARENA.inland(at.x, at.z) > 7.5 &&
        fromGate <= 24 &&
        fromGate >= 3.2 &&
        SCENERY.every((o) => distance(o, at) >= o.r + 0.8);
      if (free) break;
    }
    const stage = stageOf(wave);
    const foe = new Foe({
      kind,
      gem,
      at,
      size: FOES[kind].size * (1 + stage * 0.05),
      speed: FOES[kind].speed * (1 + stage * 0.08) * rng.range(0.92, 1.08),
      health: foeHealth(kind, wave),
    });
    foe.body.place(at, headingTo(at, hero.position));
    foe.body.move('skeletonIdle');
    foe.body.perform('rise', { speed: 2, onDone: () => (foe.ready = true) });
    this.foes.push(foe);
    this.events.emit('foeRises', { foe });
  }
  private waveBeaten(): void {
    const { wave } = this;
    this.rest = 3.4;
    this.celebration = 0.7;
    if (givesBoost(wave) && this.hearts < this.mostHearts) this.hearts += 1;
    for (const gem of this.gems) gem.called = true;
    this.player.reach('wave', wave);
  }
  private celebrate(): void {
    const { wave } = this;
    this.events.emit('waveBeaten', { wave });
    if (!givesBoost(wave)) return;
    this.choice = offerBoosts(this.rng, this.boosts, levelOf(this.player.xp.combat).level);
    this.events.emit('boostsOffered', { wave });
  }
  takeBoost(id: BoostId): void {
    if (!this.choice?.includes(id)) return;
    this.choice = null;
    this.boosts.push(id);
    if (id === 'heal') this.hearts = Math.min(this.mostHearts, this.hearts + 3);
    this.rest = 2.2;
    this.events.emit('boostTaken', undefined);
  }

  // ---------- Striking ----------

  private findTarget(): Foe | null {
    const { hero } = this;
    let best: Foe | null = null;
    let lowest = Infinity;
    for (const foe of this.foes) {
      if (foe.dead || !foe.ready) continue;
      const d = distance(foe.body.position, hero.position);
      if (d > this.reach + (foe.isBoss ? 0.8 : 0)) continue;
      const ahead = Math.cos(headingTo(hero.position, foe.body.position) - hero.heading);
      const score = d - ahead * 0.8 - (foe === this.target ? 0.5 : 0);
      if (score >= lowest) continue;
      lowest = score;
      best = foe;
    }
    return best;
  }

  strike(): void {
    const { hero, target, perfect } = this;
    if (this.result || this.choice || (hero.busy && hero.action?.move !== 'hurt')) return;
    if (target) hero.look(target.body.position);
    this.otherSide = !this.otherSide;
    this.events.emit('swung', { perfect });
    hero.perform(perfect ? 'hack' : this.otherSide ? 'slash' : 'slashBack', {
      speed: perfect ? 2 : 2.1,
      onImpact: () => this.land(target, perfect),
    });
  }
  private land(target: Foe | null, perfect: boolean): void {
    this.ringTime = 0;
    if (!target || target.dead) return;
    this.combo = perfect ? this.combo + 1 : 0;
    if (perfect) {
      this.slowMotion = 0.06;
      this.events.emit('perfectStrike', { combo: this.combo });
    }
    const { position } = this.hero;
    const fury = this.count('fury') * Math.min(this.combo, BOOST_POWER.furyMost) * BOOST_POWER.fury;
    const power = this.power * (perfect ? PERFECT_POWER * (1 + fury) : 1);
    // A perfect strike goes through everyone within reach.
    for (const foe of [...this.foes]) {
      if (foe.dead || !foe.ready) continue;
      const swept = perfect && distance(foe.body.position, position) < this.reach + 0.3;
      if (foe === target || swept) this.hit(foe, power, perfect);
    }
    if (perfect && this.count('wave')) this.shockwave();
  }
  private hit(foe: Foe, damage: number, perfect: boolean): void {
    foe.health -= damage;
    if (this.count('frost')) foe.cold = true;
    this.pushBack(foe, foe.isBoss ? 1.5 : perfect ? 9 : 5);
    this.events.emit('struck', { foe, damage, perfect });
    if (foe.health <= 0) return this.kill(foe);
    // Only a perfect strike stops a warrior in the middle of a blow, and nothing stops the captain.
    if (foe.isBoss && (!perfect || foe.warning)) return;
    if (foe.kind === 'warrior' && foe.warning && !perfect) return;
    foe.interrupt();
    foe.wait = foe.isBoss ? 0.3 : 0.55;
    foe.body.perform('hurt', { speed: 1.4 });
  }
  private kill(foe: Foe): void {
    const { rng } = this;
    foe.dead = true;
    foe.interrupt();
    foe.body.perform('fall', { speed: 1.4, hold: true });
    this.kills += 1;
    this.foesLeft -= 1;
    this.events.emit('foeFalls', { foe });
    if (foe.isBoss) this.slowMotion = 0.12;

    const heartsBefore = this.mostHearts;
    this.player.gain('combat', foe.isBoss ? XP.boss : XP.kill);
    if (this.mostHearts > heartsBefore) {
      this.hearts += 1;
      this.events.emit('heartGained', undefined);
    }
    if (this.count('thief') && this.kills % BOOST_POWER.thief === 0 && this.hearts < this.mostHearts) {
      this.hearts += 1;
      this.events.emit('heartGained', undefined);
    }
    let gems = foe.gem ? (foe.isBoss ? bossGems(this.wave) : 1) : 0;
    if (rng.chance(0.25 * this.count('luck'))) gems += 1;
    const spread = gems > 1 ? 3 : 1;
    for (let i = 0; i < gems; i++) {
      const speed = { x: rng.range(-spread, spread), y: 5, z: rng.range(-spread, spread) };
      this.gems.push({ ...foe.body.position, y: 1.2, speed, age: 0, called: false });
    }
    if (!this.foesLeft && !this.result) this.waveBeaten();
  }
  private shockwave(): void {
    this.events.emit('shockwave', undefined);
    for (const foe of this.foes) {
      if (foe.dead || distance(foe.body.position, this.hero.position) >= 5.5) continue;
      this.pushBack(foe, foe.isBoss ? 4 : 15);
      if (foe.isBoss) continue;
      foe.wait = 0.9;
      foe.interrupt();
    }
  }
  private pushBack(foe: Foe, speed: number): void {
    const angle = headingTo(this.hero.position, foe.body.position);
    foe.push.x = Math.sin(angle) * speed;
    foe.push.z = Math.cos(angle) * speed;
  }

  // ---------- Foes ----------

  private stepFoe(foe: Foe, dt: number): void {
    const { body } = foe;
    body.position.x += foe.push.x * dt;
    body.position.z += foe.push.z * dt;
    const slowdown = Math.exp(-9 * dt);
    foe.push.x *= slowdown;
    foe.push.z *= slowdown;
    if (foe.dead) {
      foe.remains -= dt;
      if (foe.remains <= 0) this.foes.splice(this.foes.indexOf(foe), 1);
    } else if (foe.ready) {
      this.act(foe, dt);
      this.keepApart(foe);
    }
    body.step(dt);
  }

  private act(foe: Foe, dt: number): void {
    const { body } = foe;
    const hero = this.hero.position;
    const info = FOES[foe.kind];
    foe.wait -= dt;
    if (foe.warning) return this.windUp(foe, foe.warning, dt);
    if (body.busy) return;
    body.look(hero);
    if (foe.wait > 0 || this.result) return body.move('skeletonIdle');
    const d = distance(body.position, hero);
    if (d > info.reach * (foe.isBoss ? 0.72 : 0.9)) {
      const speed = foe.speed * (foe.cold ? BOOST_POWER.frost : 1);
      body.advance(speed * dt * (d > 7 ? 1.35 : 1));
      body.move('skeletonWalk', 1.6 / Math.sqrt(foe.size));
      return;
    }
    body.move('skeletonIdle');
    // The captain hits a whole circle in front of him, the others a slice.
    const ahead = foe.isBoss ? 1.3 : 0;
    foe.warning = {
      x: body.position.x + Math.sin(body.heading) * ahead,
      z: body.position.z + Math.cos(body.heading) * ahead,
      heading: body.heading,
      radius: info.reach,
      spread: foe.isBoss ? Math.PI : 0.95,
      filled: 0,
    };
    foe.swinging = false;
    this.events.emit('foeWarns', { foe });
  }

  /** The blow falls when the red is full. Whoever left it in time is safe. */
  private windUp(foe: Foe, warning: NonNullable<Foe['warning']>, dt: number): void {
    const time = foeWindup(foe.kind, this.wave);
    const move = foe.isBoss ? 'slam' : 'slash';
    const speed = foe.isBoss ? 1.15 : 1.5;
    warning.filled += dt / time;
    if (!foe.swinging && (1 - warning.filled) * time < MOVES[move].impact / speed) {
      foe.swinging = true;
      foe.body.perform(move, { speed });
    }
    if (warning.filled < 1) return;
    foe.warning = null;
    foe.wait = FOES[foe.kind].rest * this.rng.range(0.8, 1.2);
    this.events.emit('foeStrikes', { foe });
    const hero = this.hero.position;
    const off = Math.abs(angleDelta(warning.heading, headingTo(warning, hero)));
    if (distance(warning, hero) < warning.radius + 0.15 && off <= warning.spread) this.hurt();
  }

  private keepApart(foe: Foe): void {
    const { position } = foe.body;
    pushOut(position, 0.4 * foe.size, SCENERY);
    pushOut(position, 0.4, WILD_GATE_POSTS);
    for (const other of this.foes) {
      if (other === foe || other.dead) continue;
      const { x, z } = other.body.position;
      pushOut(position, 0.42 * foe.size, [{ x, z, r: 0.42 * other.size }]);
    }
    const { x, z } = this.hero.position;
    pushOut(position, 0.45 * foe.size, [{ x, z, r: 0.4 }]);
  }

  private hurt(): void {
    if (this.result || this.safe > 0) return;
    if (this.guarded) {
      this.guarded = false;
      this.safe = HURT_SAFE_SECONDS;
      this.events.emit('blowGuarded', undefined);
      return;
    }
    this.hearts -= 1;
    this.combo = 0;
    this.leaving = 0;
    this.safe = HURT_SAFE_SECONDS;
    this.events.emit('heroHurt', undefined);
    if (this.hearts <= 0) return this.end(false);
    if (!this.hero.busy) this.hero.perform('hurt', { speed: 1.6 });
  }

  // ---------- Gems and the end ----------

  private stepGems(dt: number): void {
    const { gems, hero } = this;
    for (let i = gems.length - 1; i >= 0; i--) {
      const gem = gems[i]!;
      gem.age += dt;
      const d = distance(gem, hero.position);
      if (gem.age > 0.55 && !this.result && (d < 3.4 || gem.called)) {
        const k = 1 - Math.exp(-(6 + gem.age) * dt);
        gem.x += (hero.position.x - gem.x) * k;
        gem.y += (1.2 - gem.y) * k;
        gem.z += (hero.position.z - gem.z) * k;
        if (d >= 0.7) continue;
        gems.splice(i, 1);
        this.gemCount += 1;
        this.events.emit('gemPicked', undefined);
        continue;
      }
      gem.speed.y -= 14 * dt;
      gem.x += gem.speed.x * dt;
      gem.y += gem.speed.y * dt;
      gem.z += gem.speed.z * dt;
      if (gem.y >= 0.75) continue;
      gem.y = 0.75;
      gem.speed.x *= 0.3;
      gem.speed.y = 0;
      gem.speed.z *= 0.3;
    }
  }

  private end(safe: boolean): void {
    if (safe) this.gemCount += this.gems.length;
    const kept = gemsKept(this.gemCount, safe);
    const waves = this.foesLeft ? this.wave - 1 : this.wave;
    const { best } = this.player.quests;
    this.result = {
      safe,
      waves,
      kills: this.kills,
      gems: this.gemCount,
      kept,
      record: this.bestBefore > 0 && best > this.bestBefore,
    };
    this.leaving = 0;
    this.target = null;
    for (const foe of this.foes) if (!foe.dead) foe.interrupt();
    if (!safe) {
      this.slowMotion = 0.12;
      this.hero.perform('collapse', { speed: 1.6, hold: true });
    }
    this.player.stock.gems += kept;
    this.player.stock.onChange();
    this.events.emit('tripEnded', { safe });
  }
}
