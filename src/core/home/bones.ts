import { BONE_IDS, BONES, DIG, FIND_LEVELS, type BoneId } from '../data';
import { distance, type Vec2 } from '../math';
import type { Round } from '../rules/near';
import type { HomeSim, Offer } from './home';
import { edgeOf, firstFree } from './oldPlaces';

export interface BoneState {
  spot: number;
  /** Blows that it still takes. With 0 it stands in the village. */
  blows: number;
  found: boolean;
}
export type BonesState = Partial<Record<BoneId, BoneState>>;

/** A part of a mammoth, half in the ground. */
export class Bone implements Round {
  readonly id: BoneId;
  readonly info: (typeof BONES)[BoneId];
  readonly x: number;
  readonly z: number;
  readonly r = DIG.radius;
  readonly spot: number;
  blows: number;
  found: boolean;
  digging = false;
  private readonly home: HomeSim;

  constructor(home: HomeSim, id: BoneId, state: BoneState | undefined) {
    this.home = home;
    this.id = id;
    this.info = BONES[id];
    const { spots } = this.info;
    this.spot = state?.spot ?? firstFree(home, spots, DIG.clear);
    const [x, z] = spots[this.spot] ?? spots[0];
    this.x = x;
    this.z = z;
    this.blows = state?.blows ?? DIG.blows;
    this.found = state?.found ?? false;
  }

  get isOut(): boolean {
    return this.blows <= 0;
  }
  /** How far it is out of the ground, 0 to 1, in steps. */
  get part(): number {
    return Math.floor((1 - this.blows / DIG.blows) * DIG.steps) / DIG.steps;
  }
  get isNear(): boolean {
    return !this.isOut && distance(this, this.home.hero.position) < this.r + DIG.reach;
  }
  get offer(): Offer | null {
    if (!this.isNear || this.digging) return null;
    const { player } = this.home;
    if (!player.meets(FIND_LEVELS.bones))
      return {
        id: 'bones',
        label: `Opens at mining ${FIND_LEVELS.bones.level}`,
        ready: false,
        run: () => undefined,
      };
    const label = this.blows < DIG.blows ? 'Dig on' : 'Dig out the bones';
    return { id: 'bones', label, ready: true, run: () => this.dig() };
  }
  private dig(): void {
    const { home } = this;
    const { hero, events } = home;
    this.digging = true;
    home.holding = 'shovel';
    hero.look(this);
    const at = edgeOf(this, this.r, hero.position);
    hero.perform('dig', {
      speed: 1.25,
      onImpact: () => {
        if (this.isOut) return;
        this.blows -= 1;
        events.emit('boneDug', { bone: this.id, at, part: this.part });
        if (this.isOut) this.comesOut();
      },
      onDone: () => {
        if (!this.isOut && this.digging) return this.dig();
        this.stop();
        if (this.isOut) hero.perform('cheer', { speed: 1.1 });
        home.takeTool('axe');
      },
    });
  }
  private comesOut(): void {
    const { player, events } = this.home;
    const { bones } = this.home;
    const count = bones.out.length;
    bones.version += 1;
    const gems = DIG.gems + (bones.isWhole ? DIG.allGems : 0);
    player.stock.addGems(gems);
    events.emit('boneFound', { bone: this.id, at: { x: this.x, z: this.z }, count, gems });
    player.labour('mining', DIG.xp);
    player.reach('bones', count);
  }
  stop(): void {
    this.digging = false;
  }
}

/** All parts of the mammoth. Those that are out of the ground stand in the trading village. */
export class Bones {
  readonly list: readonly Bone[];
  /** Goes up when one comes out of the ground and is no longer in the way. */
  version = 0;
  private readonly home: HomeSim;

  constructor(home: HomeSim, state: BonesState) {
    this.home = home;
    this.list = BONE_IDS.map((id) => new Bone(home, id, state[id]));
  }
  save(): BonesState {
    const known = this.list.filter(({ found, blows }) => found || blows < DIG.blows);
    return Object.fromEntries(known.map(({ id, spot, blows, found }) => [id, { spot, blows, found }]));
  }

  get out(): readonly Bone[] {
    return this.list.filter(({ isOut }) => isOut);
  }
  get isWhole(): boolean {
    return this.out.length === this.list.length;
  }
  get obstacles(): readonly Round[] {
    return this.list.filter(({ isOut }) => !isOut);
  }
  get offer(): Offer | null {
    return this.list.find(({ isNear }) => isNear)?.offer ?? null;
  }
  covers(at: Vec2): boolean {
    return this.list.some((bone) => !bone.isOut && distance(bone, at) < DIG.clear);
  }
  update(): void {
    const { hero, player, events } = this.home;
    for (const bone of this.list) {
      if (bone.found || bone.isOut || distance(bone, hero.position) > DIG.finds) continue;
      bone.found = true;
      events.emit('bonesSeen', { bone: bone.id, first: !player.quests.did('bonesseen') });
      player.reach('bonesseen');
    }
  }
  stop(): void {
    for (const bone of this.list) bone.stop();
  }
}
