import {
  ALARM,
  COVER,
  DEER,
  HUNT,
  QUARRIES,
  SHOT,
  STEALTH,
  VILLAGE,
  WHITE_STAG,
  entries,
  itemInfo,
} from '../data';
import { damp, distance, distanceToLine, headingTo, lerp, type Vec2 } from '../math';
import {
  alarmAfter,
  goldFor,
  hitsAt,
  quietAt,
  ringAt,
  seesUntil,
  shownBy,
  stepOf,
  windOn,
  type Step,
} from '../rules/stalk';
import { levelOf } from '../rules/skills';
import { Cover, type Spot } from './cover';
import type { Deer, DeerGroup } from './deer';
import type { HomeSim } from './home';
import { HOME_RIVER } from './island';
import { SQUARE } from './villageLayout';

/** Why no hunt can start here, or null. */
export type WhyNoHunt = 'home' | 'bow' | 'arrows' | 'gone' | 'empty';
/** What the hunter notices. */
export type SoundId = 'hoof' | 'snort' | 'leaves';
/** What a deer that is about to run noticed. */
export type Noticed = 'heard' | 'seen';

/** The hero stands still for an aim, and walks on after this much of the stick. */
const MOVES = 0.12;
/** Paces from which a deer is worth a look each step. */
const AWAKE = 34;
/** A tree in the line of an arrow. */
const TRUNK = 0.24;
/** Seconds after a shot before the next one. */
const PAUSE = 0.9;
/** Parts of the day in which it is dark. */
const NIGHT = { from: 0.68, to: 0.2 };
/** How far a missed arrow is off, in radians. */
const MISSES_BY = 0.16;

const isDark = (hour: number) => hour > NIGHT.from || hour < NIGHT.to;

/** Everything about a hunt: how loud and visible the hero is, what the deer make of it, and the shot. */
export class Stalk {
  active = false;
  step: Step = stepOf(0);
  /** How far the hero can be heard right now in calm air. */
  noise = 0;
  /** The bush that the hero hides in. */
  bush: Spot | null = null;
  /** How far the noise and the sight of the most dangerous deer reach, in distances to it. From 1 on it notices. */
  heard = 0;
  seen = 0;
  /** How sure the surest deer is. */
  alarm = 0;
  /** The deer that the two belong to. */
  watcher: Deer | null = null;
  /** The one that an arrow would go to, and whether nothing is in between. */
  target: Deer | null = null;
  isClear = false;
  /** Seconds since the string was pulled. */
  drawn: number | null = null;
  readonly cover: Cover;
  private readonly home: HomeSim;
  private twig = 0;
  private pause = 0;
  private wild: { key: string; at: Vec2 | null } | null = null;
  private readonly untilSound = new Map<DeerGroup, number>();
  /** Groups that looked up already, so nobody hears about it twice. */
  private readonly looking = new Set<Deer>();

  constructor(home: HomeSim) {
    this.home = home;
    this.cover = new Cover(home);
  }

  // ---------- Starting and leaving ----------

  /** Whether the player is far enough from every home. */
  isWild(at = this.home.hero.position): boolean {
    const { camps, boat } = this.home;
    return (
      !boat.aboard &&
      !boat.hopping &&
      distance(at, SQUARE) > VILLAGE.keeps + 6 &&
      camps.used.every((camp) => distance(camp, at) > HUNT.fromHome + Math.max(0, camp.radius - 14))
    );
  }
  /** The closest bank of the river where a hunt can start, for the guide. */
  closestWild(): Vec2 | null {
    const { hero, pieces } = this.home;
    const { x, z } = hero.position;
    const key = `${pieces.version},${Math.round(x / 6)},${Math.round(z / 6)}`;
    if (this.wild?.key === key) return this.wild.at;
    let at: Vec2 | null = null;
    for (let i = 0; i < HOME_RIVER.points.length; i += 3)
      for (const side of [1, -1]) {
        const spot = HOME_RIVER.bank(HOME_RIVER.points[i]!, side, 5);
        if (at && distance(spot, hero.position) >= distance(at, hero.position)) continue;
        if (HOME_RIVER.between(spot, hero.position)) continue;
        if (this.isWild(spot) && this.home.drops.canGrowAt(spot)) at = spot;
      }
    this.wild = { key, at };
    return at;
  }
  get why(): WhyNoHunt | null {
    const { player, deer } = this.home;
    if (!this.isWild()) return 'home';
    if (!player.gear.bow) return 'bow';
    if (!player.stock.count('arrow')) return 'arrows';
    return deer.all.some(({ stands }) => stands) ? null : 'gone';
  }
  start(): WhyNoHunt | null {
    const { home } = this;
    const { hero, deer, events, player } = home;
    home.catching.letGo();
    const why = this.active ? null : (this.why ?? (this.gather() ? null : 'empty'));
    if (why) {
      events.emit('huntRefused', { why });
      return why;
    }
    this.active = true;
    this.cover.renew();
    this.noise = this.twig = this.pause = 0;
    this.drawn = null;
    this.untilSound.clear();
    this.looking.clear();
    deer.by(hero.position).forEach((group, i) => this.untilSound.set(group, 1.2 + i * 1.6));
    hero.stop();
    home.holding = 'bow';
    events.emit('huntStarts', { first: !player.quests.did('hunt') });
    player.reach('hunt');
    return null;
  }
  /** Somebody has to be within earshot. The white stag always is. */
  private gather(): boolean {
    const { deer, hero } = this.home;
    const { position } = hero;
    const groups = deer.by(position);
    const [nearest] = groups;
    if (!nearest) return false;
    const white = groups.find((group) => group === deer.white);
    const isHere = ({ at }: DeerGroup) => distance(at, position) < HUNT.near[1] + 8;
    const wanted = white ?? nearest;
    if (isHere(wanted)) return true;
    const at = deer.groundNear(position, HUNT.near);
    if (at) deer.bring(wanted, at);
    return !!at || isHere(nearest);
  }
  stop(why: 'left' | 'home' = 'left'): void {
    if (!this.active) return;
    const { home } = this;
    this.lower();
    this.active = false;
    this.target = this.watcher = null;
    this.heard = this.seen = this.alarm = 0;
    home.takeTool('axe');
    home.still = -0.6;
    home.events.emit('huntEnds', { why });
  }

  // ---------- Every step ----------

  /** Paces that the hero goes in this step. */
  walk(amount: number, dt: number): number {
    if (this.drawn !== null || this.pause > 0) amount = 0;
    this.step = stepOf(amount < MOVES ? 0 : amount);
    const { player } = this.home;
    // Boots and soup help who runs, and nobody sneaks faster for them.
    return this.step.speed * (this.step.how === 'run' ? player.pace : 1) * dt;
  }
  update(dt: number): void {
    const { home, step } = this;
    const { position } = home.hero;
    if (!this.isWild()) return this.stop('home');
    this.pause = Math.max(0, this.pause - dt);
    this.twig = Math.max(0, this.twig - dt);
    this.bush = step.how === 'run' ? null : this.cover.hides(position);
    if (step.speed) this.treadOnTwigs();
    const wanted = Math.max(
      step.noise,
      this.twig ? STEALTH.twig : 0,
      this.drawn === null ? 0 : STEALTH.noise.draw,
    );
    this.noise = damp(this.noise, wanted * this.quiet, wanted * this.quiet > this.noise ? 14 : 5, dt);
    if (this.noise < 0.05) this.noise = 0;
    this.sense(dt);
    this.aim(dt);
    this.listen(dt);
  }

  /** What skill, a suit, a meal and the river leave of the noise. */
  get quiet(): number {
    const { player, hero } = this.home;
    const { suits, river, riverReach } = STEALTH;
    const suit = player.items.wornIds.reduce((all, id) => {
      const { make } = itemInfo(id);
      return make ? all + (suits[make] - 1) / 5 : all;
    }, 1);
    const { x, z } = hero.position;
    const byWater = HOME_RIVER.edge(x, z, riverReach + 1) < riverReach ? river : 1;
    return quietAt(this.level) * suit * byWater * player.perk('quiet');
  }
  get byRiver(): boolean {
    const { x, z } = this.home.hero.position;
    return HOME_RIVER.edge(x, z, STEALTH.riverReach + 1) < STEALTH.riverReach;
  }
  get level(): number {
    return levelOf(this.home.player.xp.hunting).level;
  }
  /** How much of the hero there is to see. */
  get shown(): number {
    return shownBy({ how: this.step.how, hidden: !!this.bush, night: isDark(this.home.player.energy.hour) });
  }
  /** How far the hero is heard in a direction. */
  reach(way: number): number {
    return this.noise * windOn(this.home.wind.heading, way);
  }
  private treadOnTwigs(): void {
    const { home } = this;
    const { position } = home.hero;
    const [twig] = this.cover.twigs(position, COVER.twig);
    if (!twig) return;
    this.cover.snap(twig);
    this.twig = STEALTH.twigSeconds;
    // It is there at once, and not after a moment.
    this.noise = Math.max(this.noise, STEALTH.twig * this.quiet);
    for (const deer of home.deer.all) {
      if (!deer.stands || deer.flees) continue;
      const away = distance(deer.body.position, position);
      const part = this.reach(headingTo(position, deer.body.position)) / away;
      if (part >= 1) home.deer.worry(deer, lerp(...ALARM.twig, 1 - 1 / part), ALARM.waits);
    }
    home.events.emit('twigSnaps', { at: { x: twig.x, z: twig.z } });
  }

  private sense(dt: number): void {
    const { home, shown } = this;
    const { position } = home.hero;
    this.heard = this.seen = this.alarm = 0;
    this.watcher = null;
    let danger = -1;
    for (const deer of home.deer.all) {
      if (!deer.stands || deer.held > 0) continue;
      const { position: at } = deer.body;
      const away = Math.max(0.5, distance(at, position));
      if (away > AWAKE) {
        deer.alarm = Math.max(0, deer.alarm - ALARM.calms * dt);
        continue;
      }
      if (deer.flees) continue;
      const wary = deer.group.wary > 0 ? DEER.waryBy : 1;
      const heard = (this.reach(headingTo(position, at)) * wary) / away;
      const between = this.isBehindTree(at) ? 0.6 : 1;
      const seen = (seesUntil(deer.eyes, position, shown * between) * wary) / away;
      const before = deer.alarm;
      deer.alarm = alarmAfter(before, heard, seen, dt);
      if (deer.alarm >= ALARM.looks && deer.alarm > before) {
        home.deer.worry(deer, 0, ALARM.waits);
        if (!this.looking.has(deer)) {
          this.looking.add(deer);
          home.events.emit('deerLooks', { at: { ...at }, by: heard > seen ? 'heard' : 'seen' });
        }
      } else if (deer.alarm < 0.1) this.looking.delete(deer);
      // The gauges are about the one that is closest to noticing something.
      const score = Math.max(heard, seen) + deer.alarm;
      if (score > danger) {
        danger = score;
        this.watcher = deer;
        this.heard = heard;
        this.seen = seen;
      }
      this.alarm = Math.max(this.alarm, deer.alarm);
      if (deer.alarm >= 1) {
        home.events.emit('huntNoticed', { by: heard > seen ? 'heard' : 'seen' });
        home.deer.flee(deer.group, position);
        this.looking.clear();
        this.alarm = 1;
        return;
      }
      if (deer.isWhite && away < WHITE_STAG.bows) return this.meetWhite(deer);
    }
  }
  private isBehindTree(at: Vec2): boolean {
    const { position } = this.home.hero;
    const middle = { x: (at.x + position.x) / 2, z: (at.z + position.z) / 2 };
    return this.home.plants.near
      .around(middle, distance(at, position) / 2)
      .some((p) => p.type !== 'sapling' && distanceToLine(p, position, at) < p.r * 0.5 + TRUNK);
  }
  private meetWhite(deer: Deer): void {
    const { deer: herds, hero, player, events } = this.home;
    const first = !player.quests.did('whitestag');
    herds.bow(deer, hero.position);
    hero.look(deer.body.position);
    this.lower();
    player.gain('hunting', WHITE_STAG.xp);
    events.emit('whiteStagBows', { at: { ...deer.body.position }, first });
    this.home.after(1.6, () => {
      if (first)
        for (const [good, n] of entries(WHITE_STAG.gives)) this.home.scatter(good, n, deer.body.position);
      else {
        player.stock.addGems(WHITE_STAG.gems);
      }
      player.reach('whitestag');
    });
  }

  // ---------- Listening ----------

  /** Every group makes a sound now and then. The further away, the less sure the hunter is where it came from. */
  private listen(dt: number): void {
    const { home } = this;
    const { position } = home.hero;
    for (const group of home.deer.list) {
      const left = (this.untilSound.get(group) ?? 2) - dt;
      this.untilSound.set(group, left);
      if (left > 0) continue;
      this.untilSound.set(group, home.rng.range(...HUNT.sounds));
      const deer = group.deer.filter(({ stands, held }) => stands && held <= 0);
      if (!deer.length) continue;
      const one = home.rng.pick(deer);
      const { x, z } = one.body.position;
      const away = distance(position, { x, z });
      if (away > HUNT.heardFrom) continue;
      const blur = Math.max(0, away - 12) * HUNT.blur;
      const at = { x: x + home.rng.range(-blur, blur), z: z + home.rng.range(-blur, blur) };
      const sound: SoundId =
        one.flees || one.pose === 'walk' ? 'hoof' : home.rng.chance(0.3) ? 'snort' : 'leaves';
      home.events.emit('deerHeard', { at, away, sound, white: one.isWhite });
    }
  }

  // ---------- The shot ----------

  private aim(dt: number): void {
    const { home } = this;
    const { hero, deer } = home;
    if (this.drawn === null) {
      this.target = this.findTarget();
      this.isClear = !!this.target && !this.isBehindTree(this.target.body.position);
      if (this.step.how === 'still' && !hero.busy && this.target) hero.look(this.target.body.position);
      return;
    }
    const { target } = this;
    const isLost =
      !target?.stands ||
      target.flees ||
      distance(target.body.position, hero.position) > SHOT.reach + 1.5 ||
      deer.white.deer.includes(target);
    this.drawn += dt;
    if (isLost || this.drawn > SHOT.holds) return this.lower();
    hero.look(target.body.position);
    this.isClear = !this.isBehindTree(target.body.position);
    if (!hero.busy) hero.move('aim');
  }
  private findTarget(): Deer | null {
    const { deer, hero } = this.home;
    const found = deer.closest(hero.position, SHOT.reach);
    return found && !found.flees && !found.isWhite && found.held <= 0 ? found : null;
  }
  /** The golden part of the ring for the one in sight. */
  get gold(): number {
    const { target, home } = this;
    if (!target) return 0;
    return goldFor({
      level: this.level,
      tier: home.player.gear.bow,
      away: distance(target.body.position, home.hero.position),
      walks: target.pose === 'walk',
    });
  }
  /** How wide the ring is, from 1 to 0. Null without one. */
  get ring(): number | null {
    return this.drawn === null ? null : (ringAt(this.drawn) ?? 1);
  }
  get canDraw(): boolean {
    return this.active && !!this.target && this.isClear && this.pause <= 0 && this.drawn === null;
  }
  /** The thumb comes down on the button. */
  draw(): boolean {
    const { home } = this;
    const { player, hero, events } = home;
    if (!this.canDraw) return false;
    if (!player.stock.count('arrow')) {
      events.emit('huntRefused', { why: 'arrows' });
      return false;
    }
    this.drawn = 0;
    hero.look(this.target!.body.position);
    hero.perform('draw', { speed: 0.85 / SHOT.draw, hold: true });
    events.emit('huntDraws', undefined);
    return true;
  }
  /** The thumb lets go. Before the string is pulled nothing happens. */
  loose(): void {
    const { drawn, target, home } = this;
    if (drawn === null) return;
    if (!target || drawn < SHOT.draw) return this.lower();
    const { player, hero, events, deer } = home;
    const isHit = this.isClear && hitsAt(drawn, this.gold);
    this.drawn = null;
    this.pause = PAUSE;
    player.stock.use('arrow');
    const from = { ...hero.position };
    const { position: at } = target.body;
    const away = distance(from, at);
    const seconds = away / SHOT.speed;
    const way = headingTo(from, at) + (isHit ? 0 : MISSES_BY * (home.rng.chance(0.5) ? 1 : -1));
    const flies = isHit ? away : away + 2.5;
    const to = { x: from.x + Math.sin(way) * flies, z: from.z + Math.cos(way) * flies };
    hero.stop();
    hero.perform('loose', { speed: 1 });
    if (isHit) deer.hold(target, seconds + 0.1);
    player.gain('archery', HUNT.archeryXp);
    events.emit('arrowLoosed', { from, to, seconds, isHit });
    home.after(seconds, () => (isHit ? this.hit(target, from) : this.miss(target, from, to)));
  }
  /** Lowers the bow. The arrow stays in the quiver. */
  lower(): void {
    if (this.drawn === null) return;
    this.drawn = null;
    this.home.hero.stop();
    this.home.events.emit('bowLowered', undefined);
  }
  /** It falls at once, and nobody has to suffer. */
  private hit(target: Deer, from: Vec2): void {
    const { deer, player, events } = this.home;
    const { quarry, group } = target;
    deer.fell(target);
    events.emit('deerFell', {
      at: { ...target.body.position },
      quarry,
      first: !player.quests.did('deer'),
    });
    deer.flee(group, from);
    player.gain('hunting', QUARRIES[quarry].xp);
    player.reach('deer');
    if (quarry === 'stag') player.reach('stag');
  }
  private miss(target: Deer, from: Vec2, to: Vec2): void {
    const { deer, events } = this.home;
    events.emit('arrowMissed', { at: to });
    this.home.lay('arrow', to);
    deer.flee(target.group, from);
  }
}
