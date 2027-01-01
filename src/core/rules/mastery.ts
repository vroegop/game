import {
  ALL_STARS,
  CAPE_STARS,
  GREAT_CAPES,
  isGreatCape,
  MASTERS,
  MASTERY,
  SKILL_IDS,
  SKILLS,
  type CapeId,
  type DeedId,
  type Feat,
  type SkillId,
} from '../data';
import type { Quests } from './quests';
import { levelOf, type Xp } from './skills';

/** One feat of a skill, with how far the player is. */
export interface FeatState {
  text: string;
  count: number;
  of: number;
  done: boolean;
}

/** Skills with a feat that counts this deed. */
const COUNTED = new Map<DeedId, SkillId[]>();
for (const skill of SKILL_IDS)
  for (const feat of MASTERY[skill] as readonly Feat[])
    if ('deed' in feat) COUNTED.set(feat.deed, [...(COUNTED.get(feat.deed) ?? []), skill]);
export const skillsFor = (deed: DeedId): readonly SkillId[] => COUNTED.get(deed) ?? [];

/** What the player has done to master each skill. All of it follows from the XP and the counted deeds, so a save never lists it. */
export class Mastery {
  private readonly xp: Xp;
  private readonly quests: Quests;

  constructor(xp: Xp, quests: Quests) {
    this.xp = xp;
    this.quests = quests;
  }

  feats(skill: SkillId): FeatState[] {
    return (MASTERY[skill] as readonly Feat[]).map((feat) => {
      const isLevel = 'level' in feat;
      const of = isLevel ? feat.level : feat.of;
      const count = Math.min(of, isLevel ? levelOf(this.xp[skill]).level : this.quests.times(feat.deed));
      const text = isLevel ? `Reach ${SKILLS[skill].name.toLowerCase()} ${of}` : feat.text;
      return { text, count, of, done: count >= of };
    });
  }
  stars(skill: SkillId): number {
    return this.feats(skill).filter(({ done }) => done).length;
  }
  hasCape(id: CapeId): boolean {
    return !isGreatCape(id) && this.stars(id) >= CAPE_STARS;
  }
  isMaster(skill: SkillId): boolean {
    return this.stars(skill) === ALL_STARS;
  }
  /** Skills with a cape, and those with all stars. */
  get capes(): SkillId[] {
    return SKILL_IDS.filter((id) => this.hasCape(id));
  }
  get masters(): SkillId[] {
    return SKILL_IDS.filter((id) => this.isMaster(id));
  }
  /** The skill that is closest to its cape, or to all stars once every skill has one. */
  get closest(): SkillId | null {
    const open = (most: number) =>
      SKILL_IDS.filter((id) => this.stars(id) < most).sort((a, b) => this.part(b) - this.part(a))[0];
    return open(CAPE_STARS) ?? open(ALL_STARS) ?? null;
  }
  /** The feat that is closest to done. */
  nextFeat(skill: SkillId): FeatState | null {
    const open = this.feats(skill).filter(({ done }) => !done);
    return open.sort((a, b) => b.count / b.of - a.count / a.of)[0] ?? null;
  }
  /** How far the feats of a skill are together, 0 to 1. */
  private part(skill: SkillId): number {
    return this.feats(skill).reduce((sum, { count, of }) => sum + count / of, 0) / ALL_STARS;
  }
}

export const capeName = (id: CapeId, isMaster = true): string =>
  isGreatCape(id)
    ? GREAT_CAPES[id].name
    : `${isMaster ? 'Master’s cape' : 'Cape'} of ${SKILLS[id].name.toLowerCase()}`;
/** What the player is called in a cape. Only a master has a title. */
export const capeTitle = (id: CapeId, isMaster: boolean): string =>
  isGreatCape(id) ? GREAT_CAPES[id].title : isMaster ? MASTERS[id] : '';
