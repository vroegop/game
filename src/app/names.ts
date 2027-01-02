import type { PictureId } from '../assets/pictures';
import {
  captainInfo,
  entries,
  folkInfo,
  forgedFor,
  helperInfo,
  itemOf,
  livestockInfo,
  GOODS,
  isGreatCape,
  MEDALS,
  pieceInfo,
  timberOf,
  trophyOf,
  type CapeId,
  type CaptainId,
  type FireId,
  type LandmarkId,
  type LivestockId,
  type ItemId,
  type MinerId,
  type QuestGroup,
  type WareId,
  type Loot,
  type Rank,
  type Tier,
  type TreeKind,
  isDungeon,
  type DungeonId,
  type SiteId,
} from '../core/data';
import { isHelper } from '../core/home/deepMine';
import type { HomeSim } from '../core/home/home';
import type { KeeperWhy } from '../core/home/keepers';
import { whoIn } from '../core/home/livestock';

/** Every item has a picture with its own name, except the first rod. */
export const itemPicture = (id: ItemId): PictureId => (id === 'rod1' ? 'rod' : id);
/** The tool that the player has now, or the first one there is. */
export const toolPicture = (tool: WareId, tier: Tier): PictureId =>
  itemPicture((itemOf(tool, tier) ?? forgedFor(tool)[0]!).id);

/** Anyone who lives with the player. */
export const nameOf = (id: MinerId): string => (isHelper(id) ? helperInfo(id) : folkInfo(id)).name;

/** An animal of the player, in its own colors. */
export const animalPicture = (who: LivestockId, coat = 0): PictureId =>
  coat ? (`${who}${coat}` as PictureId) : who;

/** The Great Fires as they look when they burn. */
export const FIRE_PICTURES = {
  home: 'greatfire',
  golden: 'sunbowl',
  blossom: 'lanterntree',
  frost: 'icecrown',
} as const satisfies Record<FireId, PictureId>;

/** The lines of the quest list. */
export const QUEST_GROUP_PICTURES = {
  start: 'ember',
  craft: 'anvil',
  fire: 'greatfire',
  golden: 'sunbowl',
  blossom: 'lanterntree',
  frost: 'icecrown',
  farm: 'carrot',
  explore: 'map',
  mend: 'hammer',
  home: 'house',
  hunt: 'board',
  wild: 'dungeon',
  river: 'fish',
  finds: 'heartwood',
  glory: 'statue4',
} as const satisfies Record<QuestGroup, PictureId>;

/** An oak is also a kind of wood, so the Great Oak has a picture with another name. */
export const landmarkPicture = (id: LandmarkId): PictureId => (id === 'oak' ? 'greatoak' : id);

export const upperFirst = (text: string) => text.replace(/^./, (c) => c.toUpperCase());
/** The cape of a skill, or one of the two great ones. */
export const capePicture = (id: CapeId, isMaster = false): PictureId =>
  `cape${upperFirst(id)}${isMaster && !isGreatCape(id) ? 'Master' : ''}` as PictureId;
/** The statue of the hero after so many quarters of the book. */
export const statuePicture = (stage: number): PictureId =>
  stage > 1 ? (`statue${stage}` as PictureId) : 'statue';

/** What a tree is known by, as far as it matters to a player: which wood it gives. */
export function treePicture(kind: TreeKind): PictureId {
  switch (timberOf(kind).gives) {
    case 'oak':
      return 'treeOak';
    case 'willow':
      return 'treeWillow';
    case 'amberwood':
      return 'treeAmberwood';
    case 'frostpine':
      return 'treeFrostpine';
    case 'starwood':
      return 'treeStarwood';
    case 'blossom':
      return 'blossom';
    default:
      return 'tree';
  }
}

/** Everything in a chest or a swap, with a picture and in words. */
export function lootLines({ goods = {}, seeds = 0, gems = 0, plan, map }: Loot): LootLine[] {
  const lines: LootLine[] = entries(goods).map(([good, n]) => ({
    picture: good,
    n,
    name: GOODS[good].name,
  }));
  if (seeds) lines.push({ picture: 'seed', n: seeds, name: seeds > 1 ? 'Tree seeds' : 'Tree seed' });
  if (gems) lines.push({ picture: 'gem', n: gems, name: gems > 1 ? 'Gems' : 'Gem' });
  if (plan) lines.push({ picture: plan, n: 1, name: pieceInfo(plan).name });
  if (map) lines.push({ picture: 'treasuremap', n: 1, name: 'Treasure map' });
  return lines;
}
export interface LootLine {
  picture: PictureId;
  n: number;
  name: string;
}
/** For example "4 gems, 2 tree seeds and a plan for a lava lamp". */
export function lootWords({ plan, map, ...rest }: Loot): string {
  const parts = lootLines(rest).map(({ n, name }) => `${n} ${name.toLowerCase()}`);
  if (plan) parts.push(`a plan for a ${pieceInfo(plan).name.toLowerCase()}`);
  if (map) parts.push('a treasure map');
  const last = parts.pop() ?? '';
  return parts.length ? `${parts.join(', ')} and ${last}` : last;
}

/** The trophy of a captain, with the rim of its rank. */
export const trophyPicture = (captain: CaptainId, rank: Rank | 0): PictureId =>
  `${trophyOf(captain)}${rank > 1 ? rank : ''}` as PictureId;
/** The crypt above it. The first one stands for all of them. */
export const dungeonPicture = (id: DungeonId): PictureId => (id === 'cellar' ? 'dungeon' : `dungeon-${id}`);
export const sitePicture = (id: SiteId): PictureId =>
  isDungeon(id) ? dungeonPicture(id) : landmarkPicture(id);
export const captainName = (id: CaptainId) => `${captainInfo(id).name} ${captainInfo(id).title}`;
export const trophyName = (id: CaptainId, rank: Rank) => `${MEDALS[rank]} trophy of ${captainInfo(id).name}`;

/** In a few words: what somebody does for the player now. */
export function workText(home: HomeSim, id: MinerId): string {
  const build = home.crew.list.find(({ by }) => by === id);
  if (build) return isDungeon(build.id) ? 'Clears rubble' : 'Builds';
  const work = home.workOf(id);
  if (work === 'mine') return 'Digs';
  const helper = home.helpers.find((one) => one.id === id);
  if (helper?.isOut) return 'Is out';
  if (helper?.haul) return 'Holds goods';
  if (helper?.tired) return 'Asleep';
  if (!work) return isHelper(id) ? 'Is free' : 'At home';
  const herds = new Set(home.livestock.keepers.of(id).map(whoIn));
  return herds.size > 1 ? 'With animals' : `With ${livestockInfo([...herds][0]!).herd.toLowerCase()}`;
}

/** Why a keeper cannot go on, in a few words. */
export const STUCK: Record<KeeperWhy, string> = {
  noChest: 'Needs a chest',
  full: 'Chest is full',
  noFeed: 'No feed left',
};
