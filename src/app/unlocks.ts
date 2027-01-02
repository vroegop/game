import type { PictureId } from '../assets/pictures';
import {
  finishInfo,
  type FinishId,
  BAITS,
  BOOSTS,
  GOODS,
  itemInfo,
  itemOf,
  pieceInfo,
  SMELT,
  SPELLS,
  STYLES,
  TIERS,
  type BoostId,
  type FindLevelId,
  type HeatId,
  type SpellId,
  type Unlock,
} from '../core/data';
import { itemPicture } from './names';

export const BOOST_PICTURES: Record<BoostId, PictureId> = {
  blade: 'sword2',
  heal: 'barrel',
  reach: 'sabre',
  calm: 'shieldLong',
  feet: 'banner',
  wave: 'hammer',
  luck: 'gem',
  guard: 'plate4',
  fury: 'sword5',
  thief: 'trophy',
  frost: 'sword6',
  sweep: 'sword4',
  twin: 'arrow',
  surge: 'rune',
  hands: 'bow4',
};
const CATCHES = {
  sea: ['Fishing at sea', 'raft'],
  more: ['One more fish from every catch', 'fish'],
  night: ['Night and storm fish', 'eel'],
  legends: ['Legends of the islands', 'mossback'],
  deep: ['Fishing in deep water', 'oarfish'],
  most: ['Yet another fish from every catch', 'halibut'],
  master: ['The King of the Deep', 'deepking'],
} as const;

const FINDS: Record<FindLevelId, readonly [name: string, picture: PictureId]> = {
  creak: ['Tap a tree that shakes for one more log', 'tree'],
  nest: ['Nests of bees and birds in trees', 'nest'],
  hollow: ['Hollow trunks with something in them', 'hollowtrunk'],
  elder: ['Heartwood from elder trees', 'heartwood'],
  two: ['Two finds in one tree', 'honey'],
  elderstar: ['Heartwood from the Elder Star', 'starwood'],
  glint: ['Tap a cracked piece and two break', 'pick2'],
  geode: ['Geodes in large deposits', 'geode'],
  bones: ['Dig up old bones', 'bones'],
  farstone: ['Rare geodes on the far isles', 'farstone'],
  powder: ['A powder keg breaks five pieces', 'powderkeg'],
  starstone: ['Star geodes in fallen stars', 'starstone'],
};
const HEATS: Record<HeatId, readonly [name: string, picture: PictureId]> = {
  charcoal: ['Charcoal, so bars melt faster', 'charcoal'],
  sand: ['Fine sand, for now and then a bar more', 'sand'],
  hotter: ['Charcoal burns even hotter', 'charcoal'],
  purer: ['Sand gives a bar more often', 'sand'],
  lasting: ['Half of your charcoal is left over', 'charcoal'],
  both: ['Charcoal and sand in the same fire', 'furnace'],
};
/** What each of them uses up, and nothing for who wants it plain. */
export const FINISH_PICTURES: Record<FinishId, PictureId> = {
  plain: 'hammer',
  grip: 'hide',
  polish: 'sand',
  rivets: 'nails',
  hollow: 'charcoal',
  inlay: 'goldbar',
  runes: 'rune',
};
const SPELL_PICTURES: Record<SpellId, PictureId> = {
  fire: 'spellFire',
  ice: 'spellIce',
  lightning: 'spellLightning',
};

/** What a skill level opens, in words. */
export function unlockName(unlock: Unlock): string {
  switch (unlock.type) {
    case 'piece': {
      const { name, role, style } = pieceInfo(unlock.id);
      return role === 'wall' && style ? STYLES[style] : name;
    }
    case 'wood':
    case 'rock':
      return GOODS[unlock.id].name;
    case 'bar':
      return GOODS[SMELT[unlock.id].gives].name;
    case 'hold':
      return `You can hold ${TIERS[unlock.tier].toLowerCase()}`;
    case 'item':
      return itemInfo(unlock.id).name;
    case 'crop':
    case 'meal':
      return GOODS[unlock.id].name;
    case 'boost':
      return `${BOOSTS[unlock.id].name} in a dungeon`;
    case 'find':
      return FINDS[unlock.id][0];
    case 'heat':
      return HEATS[unlock.id][0];
    case 'finish':
      return `${finishInfo(unlock.id).name}, a last touch for what people order`;
    case 'spell':
      return `${SPELLS[unlock.id].name}, a spell for your staff`;
    case 'bait':
      return `${BAITS[unlock.id].name} as bait`;
    case 'hunt':
      return 'The white stag shows itself';
    case 'catch':
      return CATCHES[unlock.id][0];
  }
}
export function unlockPicture(unlock: Unlock): PictureId {
  switch (unlock.type) {
    case 'item':
      return itemPicture(unlock.id);
    case 'bar':
      return SMELT[unlock.id].gives;
    case 'hold':
      return itemPicture(itemOf('sword', unlock.tier)!.id);
    case 'boost':
      return BOOST_PICTURES[unlock.id];
    case 'catch':
      return CATCHES[unlock.id][1];
    case 'find':
      return FINDS[unlock.id][1];
    case 'heat':
      return HEATS[unlock.id][1];
    case 'finish':
      return FINISH_PICTURES[unlock.id];
    case 'spell':
      return SPELL_PICTURES[unlock.id];
    case 'bait':
      return BAITS[unlock.id].good;
    default:
      return unlock.id;
  }
}
