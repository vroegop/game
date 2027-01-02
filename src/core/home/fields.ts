import {
  bedsAt,
  CAN_HOLDS,
  GRADES,
  CROP_IDS,
  cropInfo,
  FIELD,
  FORAGE,
  HOE_BEDS,
  seedOf,
  type CropId,
  type QuestId,
  type GoodId,
} from '../data';
import { distance, type Vec2 } from '../math';
import {
  choreOf,
  givenBy,
  grow,
  harvest,
  isRipe,
  newSoil,
  perfectShare,
  sow,
  sownFor,
  water,
  type Chore,
  type Soil,
} from '../rules/fields';
import { levelOf } from '../rules/skills';
import type { MoveId } from '../sim/body';
import type { HomeSim, Offer } from './home';
import { HOME_RIVER, settledInland } from './island';
import type { Piece } from './pieces';

export type Bed = Piece & { soil: Soil };
export interface FieldsState {
  /** What the player sowed last. The quests lead to it, but nothing is sown before the player picks again. */
  crop: CropId;
  /** Beds that the watering can is still enough for. */
  can: number;
  /** Crops go in the earth instead of seeds, and give more seeds. */
  forSeeds: boolean;
}
/** What the player grew of one kind. */
export interface CropRecord {
  n: number;
  perfect: number;
}
export type CropBook = Partial<Record<CropId, CropRecord>>;
export const newFields = (): FieldsState => ({ crop: 'carrot', can: 0, forSeeds: false });

const MOVES: Record<Chore, { move: MoveId; speed: number }> = {
  till: { move: 'mine', speed: 1.9 },
  sow: { move: 'sow', speed: 2 },
  water: { move: 'pour', speed: 1.7 },
  harvest: { move: 'pickUp', speed: 2.1 },
};
/** How close to the middle of a bed the hero works. */
const STANDS = 1.1;
/** Someone who cannot reach a bed gives up after this many seconds. */
const PATIENCE = 2.6;

/** The player's fields: till, sow, water and harvest. Crops grow by themselves, also while the game is closed. */
export class Fields {
  /** Goes up when a bed looks different. */
  version = 0;
  /** What the player picked at this field. Null until they do, and again after they left. */
  crop: CropId | null = null;
  last: CropId;
  can: number;
  forSeeds: boolean;
  /** The player asked for work here with a tap or the button. */
  asked = false;
  /** Null when the hero does not work the land. */
  private bed: Bed | null = null;
  private going = false;
  private walkingTo = 0;
  /** The player heard once why the hero stands still. */
  private told = false;
  /** Sown since the choice. When that was a wrong tap, the right one still changes these. */
  private fresh: Bed[] = [];
  /** Seconds since the choice. */
  private chosenFor = 0;
  private readonly unreachable = new Set<Bed>();
  private list: Bed[] = [];
  /** What shows instead of the harvest while it grows. */
  private meanwhile: QuestId | null = null;
  /** The version of the pieces when the beds were listed. */
  private listed = -1;
  private readonly home: HomeSim;

  constructor(home: HomeSim, { crop, can, forSeeds }: FieldsState) {
    this.home = home;
    this.last = crop;
    this.can = can;
    this.forSeeds = forSeeds;
    for (const piece of home.pieces.list) if (piece.id === 'field') piece.soil ??= newSoil();
  }
  save(): FieldsState {
    return { crop: this.last, can: this.can, forSeeds: this.forSeeds };
  }

  get beds(): readonly Bed[] {
    const { pieces } = this.home;
    if (this.listed !== pieces.version) {
      this.listed = pieces.version;
      this.list = pieces.list.filter((p): p is Bed => p.soil !== undefined);
    }
    return this.list;
  }
  get level(): number {
    return levelOf(this.home.player.xp.farming).level;
  }
  get mostBeds(): number {
    return bedsAt(this.level);
  }
  get canHolds(): number {
    const { gear, items } = this.home.player;
    const grade = items.worn.hoe?.grade;
    return CAN_HOLDS[gear.hoe] + (grade ? GRADES[grade].water : 0);
  }
  knows(crop: CropId): boolean {
    return cropInfo(crop).level <= this.level;
  }
  /** What goes in the earth now: seeds, or the crop itself. Nothing before the player picked. */
  get sows(): GoodId | null {
    return this.crop && sownFor(this.crop, this.forSeeds);
  }
  private get canSow(): boolean {
    return this.sows !== null && this.home.player.stock.count(this.sows) > 0;
  }
  /** Something would grow faster with water. */
  get isThirsty(): boolean {
    return this.beds.some(({ soil }) => choreOf(soil) === 'water');
  }
  /** Beds wait for the player to pick something. */
  get asksForCrop(): boolean {
    return !this.crop && this.beds.some(({ soil }) => !soil.crop);
  }
  /** Everything the player can sow, and the next one that they cannot. */
  get choices(): CropId[] {
    const next = CROP_IDS.find((id) => !this.knows(id));
    return CROP_IDS.filter((id) => this.knows(id) || id === next);
  }

  // ---------- Time ----------

  /** Returns how many beds became ripe. */
  pass(seconds: number, quiet = false): number {
    let ripe = 0;
    const { events, rng } = this.home;
    this.chosenFor += seconds;
    const ripening = seconds * this.home.greatFires.ripens;
    for (const bed of this.beds) {
      const { crop } = bed.soil;
      if (!crop || !grow(bed.soil, ripening, perfectShare(this.level, this.hasScarecrow(bed)), rng)) continue;
      ripe += 1;
      this.version += 1;
      if (quiet) continue;
      const last = !this.beds.some(({ soil }) => soil.crop === crop && soil.left > 0);
      events.emit('cropRipe', { bed, crop, last });
    }
    return ripe;
  }
  /** While everything grows there is nothing to do, so the next quest shows until the harvest. */
  giveWay(): void {
    const { player } = this.home;
    const { quests } = player;
    if (this.meanwhile === null && quests.pinned !== 'carrots') return;
    const grows = this.goal('carrot')?.do === 'ripen';
    if (grows && this.meanwhile === null) {
      quests.wait('carrots');
      this.meanwhile = quests.pinned;
      this.home.events.emit('questNext', undefined);
    } else if (!grows && this.meanwhile !== null) {
      quests.goOn('carrots');
      // Whoever chose something else by now is not called back.
      if (quests.pinned === this.meanwhile) player.pin('carrots');
      this.meanwhile = null;
    }
  }
  /** Rain falls on everything that lies under the sky. Returns whether it helped. */
  rain(): boolean {
    const wet = this.beds.filter(({ soil }) => water(soil)).length > 0;
    this.can = this.canHolds;
    this.version += 1;
    return wet;
  }
  private hasScarecrow(bed: Vec2): boolean {
    const { reach } = FIELD.scarecrow;
    return this.home.pieces.list.some((p) => p.id === 'scarecrow' && distance(p, bed) < reach);
  }

  // ---------- Where the hero is ----------

  /** The bed that the hero stands on. */
  get under(): Bed | null {
    return this.at(this.home.hero.position);
  }
  at({ x, z }: Vec2): Bed | null {
    return this.beds.find((bed) => Math.abs(bed.x - x) <= 1 && Math.abs(bed.z - z) <= 1) ?? null;
  }
  /** The bed that the hero stands on or beside. */
  get near(): Bed | null {
    const { position } = this.home.hero;
    if (!this.home.player.gear.hoe) return null;
    const bed = this.under ?? nearest(this.beds, position);
    return bed && distance(bed, position) < FIELD.reach ? bed : null;
  }
  /** Whether the hero is away from every bed. */
  get isLeft(): boolean {
    const { position } = this.home.hero;
    return !this.beds.some((bed) => distance(bed, position) < FIELD.leaves);
  }
  /** Every visit starts without a choice, so nothing is sown that the player did not pick this time. */
  watch(): void {
    if ((!this.crop && !this.forSeeds) || !this.isLeft) return;
    this.crop = null;
    this.forSeeds = false;
    this.home.events.emit('changed', undefined);
  }
  /** What the hero can do at a bed right now. */
  private choreAt(bed: Bed): Chore | null {
    const chore = choreOf(bed.soil);
    if (chore === 'water' && !this.can) return null;
    const { stock } = this.home.player;
    if (chore === 'sow' && !this.canSow) return null;
    return isRipe(bed.soil) && stock.isFull(givenBy(bed.soil)) ? null : chore;
  }
  /** The next bed with something to do: this one first, and then the closest. */
  private get next(): Bed | null {
    const { position } = this.home.hero;
    const isOpen = (bed: Bed) => !this.unreachable.has(bed) && this.choreAt(bed) !== null;
    if (this.bed && isOpen(this.bed)) return this.bed;
    const reach = this.going ? FIELD.next : FIELD.reach;
    const open = this.beds.filter(
      (bed) => distance(bed, position) < reach && isOpen(bed) && !HOME_RIVER.between(position, bed),
    );
    return nearest(open, position);
  }
  /** Whether letting go here starts work on the land. */
  get hasWork(): boolean {
    return this.home.player.gear.hoe > 0 && this.next !== null;
  }

  // ---------- Work ----------

  /** The player walks on, or does something else. */
  stop(): void {
    this.bed = null;
    this.going = this.asked = this.told = false;
    this.fresh = [];
    this.walkingTo = 0;
    this.unreachable.clear();
  }
  /** Works on this bed and what lies around it, whatever the switch for automatic work says. */
  askFor(bed: Bed): boolean {
    if (!this.home.player.gear.hoe || !this.choreAt(bed)) return false;
    this.asked = this.going = true;
    this.bed = bed;
    return true;
  }
  /** Goes on with the land around the hero. Returns whether they stay with it. */
  work(dt: number): boolean {
    const { home } = this;
    if (!home.player.gear.hoe) return false;
    // Whoever stands on a field did not come for the tree beside it.
    if (!home.autoWork && !this.asked) return this.under !== null;
    const bed = this.next;
    if (!bed) {
      const stays = this.going || this.under !== null;
      if (!this.told && this.near) this.tellWhy();
      this.bed = null;
      return stays;
    }
    this.bed = bed;
    this.going = true;
    if (distance(bed, home.hero.position) <= STANDS) {
      this.walkingTo = 0;
      this.start(bed);
      return true;
    }
    this.walkingTo += dt;
    if (this.walkingTo > PATIENCE) {
      this.unreachable.add(bed);
      this.walkingTo = 0;
      return true;
    }
    home.approach(bed, dt);
    return true;
  }
  /** Why the hero stops while there is still something to do. */
  private tellWhy(): void {
    const { home } = this;
    const { position } = home.hero;
    this.told = true;
    const around = this.beds.filter((bed) => distance(bed, position) < FIELD.next);
    const { stock } = home.player;
    const full = around.map(({ soil }) => soil).find((soil) => isRipe(soil) && stock.isFull(givenBy(soil)));
    if (full && isRipe(full)) home.refuse(givenBy(full));
    else if (this.crop && !this.canSow && around.some(({ soil }) => choreOf(soil) === 'sow'))
      home.hint('no-seeds');
    else if (!this.can && around.some(({ soil }) => choreOf(soil) === 'water')) home.hint('empty-can');
  }
  private start(bed: Bed): void {
    const { home } = this;
    const { hero, player } = home;
    const chore = this.choreAt(bed)!;
    home.holdForField(chore);
    hero.look(bed);
    const { move, speed } = MOVES[chore];
    hero.perform(move, {
      speed: speed * player.speed('farming'),
      onImpact: () => this.stroke(bed, chore),
    });
  }
  /** A good hoe does a few beds at a time. */
  private stroke(bed: Bed, chore: Chore): void {
    const { hoe } = this.home.player.gear;
    const others = this.beds
      .filter((b) => b !== bed && distance(b, bed) < FIELD.stroke)
      .sort((a, b) => distance(a, bed) - distance(b, bed));
    let left = HOE_BEDS[hoe];
    for (const one of [bed, ...others]) {
      if (left <= 0) break;
      if (this.choreAt(one) !== chore || !this.home.pieces.list.includes(one)) continue;
      this.do(one, chore);
      left -= 1;
    }
  }
  private do(bed: Bed, chore: Chore): void {
    const { home, crop } = this;
    const { player } = home;
    const { soil } = bed;
    this.version += 1;
    switch (chore) {
      case 'till':
        soil.tilled = true;
        home.events.emit('tilled', { bed });
        if (player.rod && !player.stock.isFull('worm') && home.rng.chance(FORAGE.tilled))
          home.lay('worm', bed, 1);
        return this.gain(FIELD.xp.till);
      case 'sow':
        if (!crop || !player.stock.use(this.sows!)) return;
        sow(soil, crop, this.forSeeds);
        this.fresh.push(bed);
        home.events.emit('sown', { bed, crop });
        return this.gain(FIELD.xp.sow);
      case 'water':
        water(soil);
        this.can -= 1;
        home.events.emit('watered', { bed, first: !player.quests.did('watered') });
        player.reach('watered');
        return this.gain(FIELD.xp.water);
      case 'harvest':
        return this.pick(bed);
    }
  }
  private pick(bed: Bed): void {
    const { home } = this;
    const { player, events } = home;
    const { soil } = bed;
    if (!isRipe(soil)) return;
    const { crop, perfect, seeds } = soil;
    const what = givenBy(soil);
    const luck = player.items.bonus('harvest');
    const doubled = luck > 0 && home.rng.chance(luck);
    const n = harvest(soil) * (doubled ? 2 : 1);
    this.version += 1;
    player.noteCrop(crop, seeds ? 0 : n, perfect);
    events.emit('harvested', { bed, crop, what, n, perfect, doubled });
    home.scatter(what, n, bed);
    this.gain(cropInfo(crop).xp * (perfect ? 2 : 1));
    player.reach('harvest');
    player.reach(`grew:${crop}`);
    if (perfect) player.reach('perfect');
  }
  private gain(xp: number): void {
    const { player } = this.home;
    player.gain('farming', xp);
    player.reach('farming', this.level);
  }

  /** Ripe crops come out of the ground as the hero walks through them. */
  walkOver(): void {
    const { player } = this.home;
    const bed = player.gear.hoe ? this.under : null;
    if (bed && isRipe(bed.soil) && !player.stock.isFull(givenBy(bed.soil))) this.pick(bed);
  }

  /**
   * Chooses what to sow, or nothing. Right after another choice, what the hero sowed since then comes out again, so
   * a wrong tap costs nothing. Later it stays, because then the player wants something else in the other beds.
   */
  choose(crop: CropId | null, forSeeds = this.forSeeds): boolean {
    if (crop && !this.knows(crop)) return false;
    const { stock } = this.home.player;
    if (this.chosenFor > FIELD.undo) this.fresh = [];
    this.chosenFor = 0;
    this.crop = crop;
    this.last = crop ?? this.last;
    this.forSeeds = forSeeds;
    this.told = false;
    // Whoever picks a crop wants it sown, also when work does not start by itself.
    if (crop && !this.home.autoWork && this.near) this.asked = true;
    for (const { soil } of this.fresh) {
      if (!soil.crop || soil.left <= 0 || (soil.crop === crop && soil.seeds === forSeeds)) continue;
      stock.refund({ [sownFor(soil.crop, soil.seeds)]: 1 });
      if (crop && stock.use(this.sows!)) sow(soil, crop, forSeeds);
      else Object.assign(soil, { crop: null, left: 0, seeds: false });
    }
    this.version += 1;
    this.home.events.emit('cropChosen', undefined);
    return true;
  }

  // ---------- Water ----------

  /** The can fills by itself at a river, the sea or a well. */
  fill(): void {
    const { home, canHolds } = this;
    if (this.can >= canHolds) return;
    if (!this.isAtWater(home.hero.position)) return;
    const wasLow = this.can <= canHolds / 3;
    this.can = canHolds;
    home.events.emit('canFilled', { wasLow });
  }
  private isAtWater(p: Vec2): boolean {
    const { shore, well } = FIELD;
    if (HOME_RIVER.edge(p.x, p.z, shore) < shore || settledInland(p.x, p.z) < shore) return true;
    return this.home.pieces.list.some((o) => o.id === 'well' && distance(o, p) < well);
  }
  /** The closest place to fill the can. */
  get waterPlace(): Vec2 {
    const { position } = this.home.hero;
    const wells = this.home.pieces.list.filter((p) => p.id === 'well');
    return nearest<Vec2>([...wells, HOME_RIVER.nearest(position)], position)!;
  }

  /** What the button shows here: the seeds, or work when it does not start by itself. */
  get offer(): Offer | null {
    const { home } = this;
    const bed = this.near;
    if (!bed) return null;
    if (!home.autoWork && !this.asked) {
      const next = this.next;
      const run = () => void this.askFor(next!);
      if (next) return { id: 'work', label: 'Work the field', ready: true, run };
    }
    const menu = { id: 'field', piece: bed } as const;
    return { id: 'field', label: 'Field', ready: true, menu, run: () => undefined };
  }
  /** For the quests: where something can be done, with a crop if it matters which. */
  goal(crop?: CropId): { do: 'farm' | 'sow' | 'seeds' | 'fill' | 'ripen'; bed: Bed } | null {
    const { position } = this.home.hero;
    const closest = (test: (bed: Bed) => boolean) => nearest(this.beds.filter(test), position);
    const chore = (bed: Bed) => this.choreAt(bed);
    const wanted = crop ?? this.crop ?? this.last;
    const { stock } = this.home.player;
    const canSow = stock.count(seedOf(wanted)) > 0 || (wanted === this.crop && this.canSow);
    const ripe = closest((bed) => chore(bed) === 'harvest' && (!crop || bed.soil.crop === crop));
    if (ripe) return { do: 'farm', bed: ripe };
    const thirsty = closest(({ soil }) => choreOf(soil) === 'water');
    if (thirsty) return { do: this.can ? 'farm' : 'fill', bed: thirsty };
    const grows = this.beds.some(({ soil }) => soil.crop && (!crop || soil.crop === crop) && soil.left > 0);
    const open = closest(({ soil }) => !soil.tilled || (!soil.crop && canSow));
    // What is asked for grows already, but there is room for more.
    if (open) return { do: open.soil.tilled ? 'sow' : 'farm', bed: open };
    const empty = closest(({ soil }) => !soil.crop);
    if (empty && !grows) return { do: 'seeds', bed: empty };
    const bed = closest(() => true);
    return bed && { do: grows ? 'ripen' : 'farm', bed };
  }
}

function nearest<T extends Vec2>(list: readonly T[], from: Vec2): T | null {
  let best: T | null = null;
  for (const one of list) if (!best || distance(one, from) < distance(best, from)) best = one;
  return best;
}
