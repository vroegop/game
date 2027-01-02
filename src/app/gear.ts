import type { PictureId } from '../assets/pictures';
import {
  CAN_HOLDS,
  GRADES,
  isArmourSlot,
  isToolSlot,
  itemInfo,
  JEWEL_SLOTS,
  SLOT_IDS,
  TOOL_POWER,
  TOOL_YIELD,
  WEAPON_POWER,
  type ArmourSlot,
  type Grade,
  type SlotId,
  type Tier,
} from '../core/data';
import type { Copy, Items } from '../core/rules/items';
import { maxHearts } from '../core/rules/skills';

/** What a slot shows while nothing is in it, as a silhouette. */
export const SLOT_PICTURES = {
  helmet: 'helmet2',
  plate: 'plate2',
  gloves: 'gloves2',
  legs: 'legs2',
  boots: 'boots2',
  necklace: 'plainnecklace',
  ring: 'plainring',
  sword: 'sword2',
  bow: 'bow2',
  staff: 'staff2',
  axe: 'axe2',
  pick: 'pick2',
  hoe: 'hoe2',
  rod: 'rod',
} as const satisfies Record<SlotId, PictureId>;

/** What can be done with a slot that is empty. */
export const SLOT_HELPS: Record<ArmourSlot | 'necklace' | 'ring', string> = {
  helmet: 'Protects you in dungeons',
  plate: 'Protects you more than anything else',
  gloves: 'Makes you hit harder',
  legs: 'Protects you in dungeons',
  boots: 'Makes you walk faster',
  necklace: 'Helps with work at home, and can hold a precious stone',
  ring: 'Helps with work at home, and can hold a precious stone',
};

const round = (part: number) => Math.round(part * 100);
/** What all that is worn does together. The first two are whole numbers, and the rest parts of a hundred. */
export const STATS = {
  hearts: { name: 'hearts', picture: 'heart', read: (items, xp) => maxHearts(xp, items.hearts) },
  armour: { name: 'armour', picture: 'plate4', read: (items) => items.sum('armour') },
  sword: { name: 'sword', picture: 'sword4', read: (items) => round(items.powerOf('sword') - 1) },
  bow: { name: 'bow', picture: 'bow4', read: (items) => round(items.powerOf('bow') * items.draw - 1) },
  staff: {
    name: 'staff',
    picture: 'staff4',
    read: (items) => round(items.powerOf('staff') * items.draw - 1),
  },
  pace: { name: 'walking', picture: 'boots4', read: (items) => round(items.pace - 1) },
} as const satisfies Record<
  string,
  { name: string; picture: PictureId; read: (items: Items, combatXp: number) => number }
>;
export type StatId = keyof typeof STATS;
const isWhole = (id: StatId) => id === 'hearts' || id === 'armour';

/** What matters to this player: nobody without a bow has to read about bows. */
export const statsOf = ({ gear }: Items): StatId[] =>
  (Object.keys(STATS) as StatId[]).filter((id) => (id !== 'bow' && id !== 'staff') || gear[id] > 0);

export function statText(id: StatId, n: number): string {
  if (isWhole(id)) return `${n}`;
  return `${n < 0 ? '−' : '+'}${Math.abs(n)}%`;
}

/** One number, now and with something else on. */
export interface Change {
  name: string;
  picture: PictureId;
  from: string;
  to: string;
  better: boolean;
}
/** What the numbers of a tool are. Jewelry has none, and armour counts for the hero as a whole. */
function toolNumbers(
  slot: SlotId,
  tier: Tier,
  grade?: Grade,
): { name: string; picture: PictureId; n: number; text: string }[] {
  const picture = SLOT_PICTURES[slot];
  const fine = 1 + (grade ? GRADES[grade].power : 0);
  const plain = (name: string, n: number) => ({ name, picture, n, text: `${n}` });
  const part = (name: string, n: number) => ({ name, picture, n, text: `+${round(n - 1)}%` });
  if (slot === 'sword' || slot === 'bow' || slot === 'staff')
    return [plain('strength', WEAPON_POWER[slot][tier])];
  if (slot === 'axe') return [plain('strength', TOOL_POWER[tier]), part('wood', TOOL_YIELD[tier] * fine)];
  if (slot === 'pick') return [plain('strength', TOOL_POWER[tier]), part('ore', TOOL_YIELD[tier] * fine)];
  if (slot === 'hoe') return [plain('water', CAN_HOLDS[tier] + (grade ? GRADES[grade].water : 0))];
  return [];
}
/** What a tool can do, in numbers. */
export const toolFacts = ({ id, grade }: Copy): { name: string; picture: PictureId; text: string }[] =>
  toolNumbers(itemInfo(id).slot, itemInfo(id).tier, grade);

/** What would be different with it on, the bonus of a whole suit included. */
export function changesWith(items: Items, copy: Copy, combatXp: number): Change[] {
  const { slot, tier } = itemInfo(copy.id);
  const then = toolNumbers(slot, tier, copy.grade);
  const tools = toolNumbers(slot, items.tierOf(slot), items.worn[slot]?.grade).map(
    ({ name, picture, n, text }, i) => ({
      name,
      picture,
      from: text,
      to: then[i]!.text,
      better: then[i]!.n > n,
    }),
  );
  const after = items.tryOn(copy);
  const worn = statsOf(items).map((id) => {
    const { name, picture, read } = STATS[id];
    const [from, to] = [read(items, combatXp), read(after, combatXp)];
    return { name, picture, from: statText(id, from), to: statText(id, to), better: to > from };
  });
  return [...tools, ...worn].filter(({ from, to }) => from !== to);
}

/** Whether something is better than what is worn in its place. Leather and metal are each for something else. */
export const gains = (items: Items, copy: Copy) => itemInfo(copy.id).tier > 0 && items.isBetter(copy);

export interface Pile {
  copy: Copy;
  /** Where the first of them is. */
  index: number;
  n: number;
}
/** Equal things on one pile, in the order of the body and the best first. */
export function pilesOf(copies: readonly Copy[]): Pile[] {
  const piles: Pile[] = [];
  for (const [index, copy] of copies.entries()) {
    const same = piles.find((pile) => isSame(pile.copy, copy));
    if (same) same.n += 1;
    else piles.push({ copy, index, n: 1 });
  }
  const place = ({ copy }: Pile) => SLOT_IDS.indexOf(itemInfo(copy.id).slot);
  const tier = ({ copy }: Pile) => itemInfo(copy.id).tier;
  return piles.sort(
    (a, b) => place(a) - place(b) || tier(b) - tier(a) || (b.copy.grade ?? 0) - (a.copy.grade ?? 0),
  );
}
export const isSame = (a: Copy, b: Copy) =>
  a.id === b.id &&
  a.grade === b.grade &&
  a.title === b.title &&
  a.stone?.id === b.stone?.id &&
  a.stone?.size === b.stone?.size;

export const isTool = ({ id }: Copy) => isToolSlot(itemInfo(id).slot);
export const isJewel = ({ id }: Copy) => (JEWEL_SLOTS as readonly SlotId[]).includes(itemInfo(id).slot);

/** What good work adds to it. */
export function finerBy({ id, grade }: Copy): string {
  if (!grade) return '';
  const { power, armour, part, water } = GRADES[grade];
  const { slot, stats } = itemInfo(id);
  const more = (n: number) => `${Math.round(n * 100)}%`;
  if (slot === 'axe' || slot === 'pick') return `Good work adds ${more(power)} to what it brings`;
  if (slot === 'hoe') return `Good work adds room for ${water} more beds of water`;
  if (slot === 'rod') return 'Good work adds a bit of time to every pull';
  if (slot === 'ring' || slot === 'necklace') return `Good work makes it ${more(power)} stronger`;
  if (!isArmourSlot(slot)) return `Good work makes it hit ${more(power)} harder`;
  return `Good work adds ${stats.armour ? `${armour} armour` : more(part)}`;
}
