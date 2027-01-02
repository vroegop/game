import {
  ALARM,
  COVER,
  HUNT,
  FEATHERED,
  QUARRIES,
  SHOT,
  SIGHT,
  STEALTH,
  VILLAGE,
  WHITE_STAG,
  entries,
  itemInfo,
} from '../data';
import { angleDelta, damp, distance, distanceToLine, headingTo, lerp, type Vec2 } from '../math';
import {
  alarmAfter,
  goldFor,
  hitsAt,
  quietAt,
  ringAt,
  seesUntil,
  shownBy,
  stepOf,
  turnOf,
  windOn,
  type Step,
} from '../rules/stalk';
import { levelOf } from '../rules/skills';
import { Cover, type Spot } from './cover';
import type { Deer, DeerGroup } from './deer';
import type { HomeSim } from './home';
import { HOME_RIVER } from './island';
import { companiesOf, type Company, type Prey } from './prey';
import { SQUARE } from './villageLayout';

/** Why no hunt can start here, or null. */
export type WhyNoHunt = 'home' | 'bow' | 'arrows' | 'gone' | 'empty';
/** What the hunter notices. */
export type SoundId = 'hoof' | 'snort' | 'leaves' | Exclude<Company['who'], 'deer'>;
/** What an animal that is about to run noticed. */
export type Noticed = 'heard' | 'seen';

/** The hero stands still for an aim, and walks on after this much of the stick. */
const MOVES = 0.12;
/** Paces from which an animal is worth a look each step. */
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

/** Everything about a hunt: how loud and visible the hero is, what the animals make of it, and the shot. */
export class Stalk {
  active = false;
  /** Where the hunter looks, and where they did one step ago. */
  look = 0;
  lookedAt = 0;
  step: Step = stepOf(0);
  /** How far the hero can be heard right now in calm air. */
  noise = 0;
  /** The bush that the hero hides in. */
  bush: Spot | null = null;
  /** How far the noise and the sight of the most dangerous animal reach, in distances to it. From 1 on it notices. */
  heard = 0;
  seen = 0;
  /** How sure the surest animal is. */
  alarm = 0;
  /** The animal that the two belong to. */
  watcher: Prey | null = null;
  /** The one that an arrow would go to, and whether nothing is in between. */
  target: Prey | null = null;
  isClear = false;
  /** Seconds since the string was pulled. */
  drawn: number | null = null;
  readonly cover: Cover;
  private readonly home: HomeSim;
  private twig = 0;
  /** How far the hero went since a foot came down, as a part of a step. */
  private stepped = 0;
  private pause = 0;
  /** Seconds in which a finger leads the bow, and nothing pulls it to an animal. */
  steered = 0;
  private wild: { key: string; at: Vec2 | null } | null = null;
  /** Everybody who can be hunted, by who they graze with. */
  readonly companies: readonly Company[];
  private readonly untilSound = new Map<Company, number>();
  /** Those that looked up already, so nobody hears about it twice. */
  private readonly looking = new Set<Prey>();

  constructor(home: HomeSim) {
    this.home = home;
    this.cover = new Cover(home);
    this.companies = companiesOf(home);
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
    if (!player.stock.arrows) return 'arrows';
    return deer.all.some(({ stands }) => stands) || this.closest() ? null : 'gone';
  }
  /** The closest company within earshot. */
  private closest(): Company | null {
    const { position } = this.home.hero;
    let best: Company | null = null;
    let least = HUNT.near[1] + 8;
    for (const company of this.companies)
      for (const one of company.members) {
        const away = distance(one.body.position, position);
        if (!one.stands || away >= least || !this.home.sameLand(one.body.position, position)) continue;
        least = away;
        best = company;
      }
    return best;
  }
  start(): WhyNoHunt | null {
    const { home } = this;
    const { hero, events, player } = home;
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
    // The closest ones are heard first.
    const gap = ({ members }: Company) =>
      Math.min(...members.map(({ body }) => distance(body.position, hero.position)));
    const there = this.companies.filter((company) => company.members.some(({ stands }) => stands));
    there
      .sort((a, b) => gap(a) - gap(b))
      .forEach((company, i) => this.untilSound.set(company, 1.2 + i * 1.4));
    hero.stop();
    // Towards the closest ones, as a hunter would who just heard them.
    const first = this.closest()?.members.find(({ stands }) => stands);
    this.look = this.lookedAt = first ? headingTo(hero.position, first.body.position) : hero.heading;
    hero.heading = this.look;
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
    if (!nearest) return !!this.closest();
    const white = groups.find((group) => group === deer.white);
    const isHere = ({ at }: DeerGroup) => distance(at, position) < HUNT.near[1] + 8;
    const wanted = white ?? nearest;
    if (isHere(wanted)) return true;
    const at = deer.groundNear(wanted, position, HUNT.near);
    if (at) deer.bring(wanted, at);
    return !!at || isHere(nearest) || !!this.closest();
  }
  stop(why: 'left' | 'home' = 'left'): void {
    if (!this.active) return;
    const { home } = this;
    this.lower();
    this.active = false;
    this.target = this.watcher = null;
    this.heard = this.seen = this.alarm = 0;
    for (const one of this.prey) if (!one.flees) one.alarm = 0;
    home.takeTool('axe');
    home.still = -0.6;
    home.events.emit('huntEnds', { why });
  }

  get prey(): readonly Prey[] {
    return (this.all ??= this.companies.flatMap(({ members }) => members));
  }
  private all: readonly Prey[] | null = null;

  // ---------- Every step ----------

  /** A finger turns the view. It counts at once, and not with the next step. */
  turn(by: number): void {
    this.look += by;
    this.lookedAt += by;
    if (Math.abs(by) > SHOT.steady) this.steered = SHOT.steered;
  }
  /** Paces that the hero goes in this step. `across` is how far the thumb is to the right, which also turns the view. */
  walk(amount: number, across: number, dt: number): number {
    this.lookedAt = this.look;
    if (amount && this.drawn === null) this.look -= turnOf(across) * dt;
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
    if (step.speed) {
      this.treadOnTwigs();
      this.putDown(dt);
    } else this.stepped = 0.5;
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
  private putDown(dt: number): void {
    const { how, speed, noise } = this.step;
    if (how === 'still') return;
    this.stepped += (speed * dt) / STEALTH.steps[how];
    if (this.stepped < 1) return;
    this.stepped -= 1;
    const loud = (noise * this.quiet) / STEALTH.noise.run[1];
    this.home.events.emit('hunterSteps', { loud: Math.min(1, loud) });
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
    for (const one of this.prey) {
      if (!one.stands || one.flees) continue;
      const away = distance(one.body.position, position);
      const part = this.reach(headingTo(position, one.body.position)) / away;
      if (part < 1) continue;
      one.worry(lerp(...ALARM.twig, 1 - 1 / part) * QUARRIES[one.quarry].sure, ALARM.waits);
    }
    home.events.emit('twigSnaps', { at: { x: twig.x, z: twig.z } });
  }

  private sense(dt: number): void {
    const { home, shown } = this;
    const { position } = home.hero;
    this.heard = this.seen = this.alarm = 0;
    this.watcher = null;
    let danger = -1;
    for (const company of this.companies)
      for (const one of company.members) {
        if (!one.stands || one.held > 0) continue;
        const { position: at } = one.body;
        const away = Math.max(0.5, distance(at, position));
        if (away > AWAKE) {
          one.alarm = Math.max(0, one.alarm - ALARM.calms * dt);
          continue;
        }
        if (one.flees) continue;
        const { sees, sure } = QUARRIES[one.quarry];
        const heard = (this.reach(headingTo(position, at)) * one.wary) / away;
        const between = this.isBehindTree(at) ? SIGHT.behindTree : 1;
        const seen = (seesUntil(one.eyes, position, shown * between) * sees * one.wary) / away;
        const before = one.alarm;
        one.alarm = alarmAfter(before, heard, seen, dt, sure);
        if (one.alarm >= ALARM.looks && one.alarm > before) {
          one.worry(0, ALARM.waits);
          if (!this.looking.has(one)) {
            this.looking.add(one);
            home.events.emit('preyLooks', { at: { ...at }, by: heard > seen ? 'heard' : 'seen' });
          }
        } else if (one.alarm < 0.1) this.looking.delete(one);
        // The gauges are about the one that is closest to noticing something.
        const score = Math.max(heard, seen) + one.alarm;
        if (score > danger) {
          danger = score;
          this.watcher = one;
          this.heard = heard;
          this.seen = seen;
        }
        this.alarm = Math.max(this.alarm, one.alarm);
        if (one.alarm >= 1) {
          home.events.emit('huntNoticed', { by: heard > seen ? 'heard' : 'seen', quarry: one.quarry });
          company.flee(position);
          this.looking.clear();
          this.alarm = 1;
          return;
        }
        if (one.isWhite && away < WHITE_STAG.bows) return this.meetWhite(one as Deer);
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

  /** Everybody makes a sound now and then. The further away, the less sure the hunter is where it came from. */
  private listen(dt: number): void {
    const { home } = this;
    const { rng } = home;
    const { position } = home.hero;
    for (const company of this.companies) {
      const { who, members } = company;
      const left = (this.untilSound.get(company) ?? 2) - dt;
      this.untilSound.set(company, left);
      if (left > 0) continue;
      this.untilSound.set(company, who === 'deer' ? rng.range(...HUNT.sounds) : rng.range(...HUNT.calls));
      const there = members.filter(({ stands, held }) => stands && held <= 0);
      if (!there.length) continue;
      const one = rng.pick(there);
      const { x, z } = one.body.position;
      const away = distance(position, { x, z });
      if (away > (who === 'deer' ? HUNT.heardFrom : HUNT.callsFrom)) continue;
      const blur = Math.max(0, away - 12) * HUNT.blur;
      const at = { x: x + rng.range(-blur, blur), z: z + rng.range(-blur, blur) };
      const sound: SoundId =
        who !== 'deer'
          ? who
          : one.flees || one.pose === 'walk'
            ? 'hoof'
            : rng.chance(0.3)
              ? 'snort'
              : 'leaves';
      home.events.emit('preyHeard', { at, away, sound, white: one.isWhite });
    }
  }

  // ---------- The shot ----------

  private aim(dt: number): void {
    const { home } = this;
    const { hero } = home;
    if (this.drawn === null) {
      this.target = this.findTarget();
      this.isClear = !!this.target && !this.isBehindTree(this.target.body.position);
      return;
    }
    const wasSteady = this.isSteady;
    this.drawn += dt;
    if (this.drawn > SHOT.holds) return this.lower();
    // A finger may bring the bow to another one.
    this.target = this.findTarget(1.5);
    this.isClear = !!this.target && !this.isBehindTree(this.target.body.position);
    if (this.isSteady && !wasSteady) home.events.emit('bowSteady', undefined);
    this.steered = Math.max(0, this.steered - dt);
    if (!this.target || this.steered) return;
    const way = angleDelta(this.look, headingTo(hero.position, this.target.body.position));
    this.look += damp(0, way, SHOT.follows, dt);
  }
  /** The one closest to the middle of the view. */
  private findTarget(further = 0): Prey | null {
    const { hero } = this.home;
    let found: Prey | null = null;
    let least: number = SHOT.cone;
    for (const one of this.prey) {
      if (!one.stands || one.flees || one.isWhite || one.held > 0) continue;
      const { position } = one.body;
      if (distance(position, hero.position) > this.shoots + further) continue;
      const off = Math.abs(angleDelta(this.look, headingTo(hero.position, position)));
      if (off >= least) continue;
      least = off;
      found = one;
    }
    return found;
  }
  /** How far an arrow goes. One with feathers flies further. */
  get shoots(): number {
    return SHOT.reach * (this.home.player.stock.nock === 'featherarrow' ? FEATHERED.further : 1);
  }
  /** The golden part of the ring for the one in sight. */
  get gold(): number {
    const { target, home } = this;
    if (!target) return 0;
    return goldFor({
      level: this.level,
      tier: home.player.gear.bow,
      away: distance(target.body.position, home.hero.position),
      reach: this.shoots,
      walks: target.pose === 'walk',
      size: QUARRIES[target.quarry].gold,
    });
  }
  /** The bow holds still: whoever lets go now hits. */
  get isSteady(): boolean {
    return this.drawn !== null && this.isClear && hitsAt(this.drawn, this.gold);
  }
  /** How wide the ring is, from 1 to 0. Null without one. */
  get ring(): number | null {
    return this.drawn === null ? null : (ringAt(this.drawn) ?? 1);
  }
  /** Whether somebody is there to shoot at. */
  get canDraw(): boolean {
    return this.active && !!this.target && this.isClear && this.pause <= 0 && this.drawn === null;
  }
  /** The thumb comes down on the button. Without an animal in view the string can be pulled too, to look along the arrow. */
  draw(): boolean {
    const { home } = this;
    const { player, hero, events } = home;
    if (!this.active || this.pause > 0 || this.drawn !== null) return false;
    if (!player.stock.arrows) {
      events.emit('huntRefused', { why: 'arrows' });
      return false;
    }
    this.drawn = this.steered = 0;
    hero.perform('draw', { speed: 0.85 / SHOT.draw, hold: true });
    events.emit('huntDraws', undefined);
    return true;
  }
  /** The thumb lets go. Before the string is pulled nothing happens. */
  loose(): void {
    const { drawn, target, home } = this;
    if (drawn === null) return;
    if (!target || drawn < SHOT.draw) return this.lower();
    const { player, hero, events } = home;
    const isHit = this.isClear && hitsAt(drawn, this.gold);
    this.drawn = null;
    this.pause = PAUSE;
    player.stock.loose();
    const from = { ...hero.position };
    const { position: at } = target.body;
    const away = distance(from, at);
    const seconds = away / SHOT.speed;
    const way = headingTo(from, at) + (isHit ? 0 : MISSES_BY * (home.rng.chance(0.5) ? 1 : -1));
    const flies = isHit ? away : away + 2.5;
    const to = { x: from.x + Math.sin(way) * flies, z: from.z + Math.cos(way) * flies };
    hero.stop();
    hero.perform('loose', { speed: 1 });
    if (isHit) target.hold(seconds + 0.1);
    player.gain('archery', HUNT.archeryXp);
    events.emit('arrowLoosed', { from, to, seconds, isHit, quarry: target.quarry });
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
  private hit(target: Prey, from: Vec2): void {
    const { player, events } = this.home;
    const { quarry } = target;
    const { deed, xp } = QUARRIES[quarry];
    target.fell();
    events.emit('preyFell', { at: { ...target.body.position }, quarry, first: !player.quests.did(deed) });
    this.scare(target, from);
    player.gain('hunting', xp);
    player.reach(deed);
    // A stag is a deer too.
    if (quarry === 'stag') player.reach('deer');
  }
  private miss(target: Prey, from: Vec2, to: Vec2): void {
    this.home.events.emit('arrowMissed', { at: to, from });
    this.scare(target, from);
  }
  /** Everybody who grazes with it runs. */
  private scare(target: Prey, from: Vec2): void {
    this.companies.find(({ members }) => members.includes(target))?.flee(from);
  }
}
