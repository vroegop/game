import type { PictureId } from '../assets/pictures';
import type { CAPTAIN_IDS } from '../core/data';
import {
  clientInfo,
  ORDER_THINGS,
  TRAITS,
  type ClientId,
  BONES,
  CURIOS,
  ELDER,
  ELDERS,
  FIND_LEVELS,
  MINERALS,
  TREE_FIND,
  type BoneId,
  type CurioId,
  type GeodeId,
  type MineralId,
  type TreeFindId,
  COAT_NAMES,
  COVE,
  CROPS,
  dungeonInfo,
  dungeonOf,
  entries,
  FAVORS,
  fishInfo,
  folkInfo,
  GOODS,
  GREAT_FIRES,
  HELPER_IDS,
  helperInfo,
  ISLE_IDS,
  isleInfo,
  ISLETS,
  itemInfo,
  LANDMARKS,
  LAYERS,
  livestockInfo,
  mealInfo,
  PERKS,
  pieceInfo,
  regionInfo,
  ROCKS,
  SKILLS,
  SMELT,
  stoneGives,
  STYLES,
  suitInfo,
  TIMBER,
  TRADER,
  VILLAGE,
  WAYSTONES,
  WHITE_STAG,
  WILD,
  type WILD_ONES,
  type BookPageId,
  type CropId,
  type EntryId,
  type FireId,
  type FishId,
  type FolkId,
  type Goods,
  type HelperId,
  type IsletId,
  type ItemId,
  type LandmarkId,
  type LivestockId,
  type MealId,
  type Needs,
  type OreId,
  type PieceId,
  type Rank,
  type RarityId,
  type RegionId,
  type RockKind,
  type StoneId,
  type StyleId,
  type SuitId,
  type WaystoneId,
  type WoodId,
} from '../core/data';
import type { Game } from '../core/game';
import type { HomeSim } from '../core/home/home';
import type { Player } from '../core/player';
import { landAt } from '../core/home/sea';
import {
  animalPicture,
  captainName,
  FIRE_PICTURES,
  itemPicture,
  landmarkPicture,
  trophyName,
  trophyPicture,
} from './names';

/** One place in the collection book, in words. */
export interface EntryWords {
  name: string;
  picture: PictureId;
  /** How to get it, or what it is once the player has it. */
  how: string;
  /** What the player did with it, such as the biggest fish. */
  record?: string | undefined;
  rarity?: RarityId;
  /** Until it was found, not even its name is given away. */
  secret?: true;
}

export const PAGE_PICTURES: Record<BookPageId, PictureId> = {
  fish: 'goldenCarp',
  crops: 'pumpkin',
  meals: 'pumpkinpie',
  animals: 'hen',
  materials: 'goldbar',
  stones: 'sapphire',
  gear: 'helmet4',
  home: 'house',
  trophies: 'trophyGrumm3',
  places: 'map',
  friends: 'heart',
  fires: 'greatfire',
  woods: 'nest',
  deep: 'mammoth',
  smithy: 'orderbook',
};
/** What a full page puts on the cabinet, as `EXHIBITS` in `render/craft/glory.ts` has it. */
export const EXHIBIT_NAMES: Record<BookPageId, string> = {
  fish: 'a golden carp',
  crops: 'a pumpkin',
  meals: 'a pumpkin pie',
  animals: 'a nest of eggs',
  materials: 'a bar of gold',
  stones: 'a large sapphire',
  gear: 'an iron helmet',
  home: 'a small house',
  trophies: 'a golden cup',
  places: 'a globe',
  friends: 'a red heart',
  fires: 'a lantern that never goes out',
  woods: 'a golden nest',
  deep: 'the head of a mammoth',
  smithy: 'a golden anvil',
};
/** How a page begins, for who has nothing on it yet. */
export const PAGE_BEGINS: Record<BookPageId, string> = {
  fish: 'Make a rod and cast where the water ripples',
  crops: 'Make a hoe and grow something in a field',
  meals: 'Cook something at a campfire',
  animals: 'Build a hen house and animals move in',
  materials: 'Everything you fell, mine and melt comes here',
  stones: 'Helpers find them in the Deep Mine',
  gear: 'Forge all five pieces of a suit, or a ring',
  home: 'Put something nice in your house',
  trophies: 'Beat a captain in a dungeon',
  places: 'Walk to parts of the map that you do not know',
  friends: 'Follow the smoke and give somebody a home',
  fires: 'Light the Great Fire in the middle of the isle',
  woods: 'Look for nests and hollow trunks when you fell trees',
  deep: 'Mine large deposits until a round stone falls out',
  smithy: 'Strike every time the metal is gold, and find Torben the smith',
};

/** Where each wood grows and each rock lies. The level is added to it. */
const GROWS: Record<WoodId, string> = {
  wood: 'From pines and round trees',
  oak: 'Oaks grow behind the beach and in the meadows',
  willow: 'Willows grow by the river',
  amberwood: 'Amber trees grow at the lakes and in the Amber Woods',
  blossom: 'From the pink trees on Blossom Isle',
  frostpine: 'From the white pines on Frostfell',
  starwood: 'Grows where stars fell, in the Highlands',
};
const LIES: Record<RockKind, string> = {
  stone: 'From grey rocks, everywhere',
  ore: 'From rocks with orange seams',
  tin: 'From pale seams in Harbor Vale and far away',
  iron: 'From rusty rock in the Highlands and the Stormcrags',
  gold: 'Lies on the Golden Coast',
  crystal: 'Lies on Frostfell',
  star: 'Falls at night in the Highlands',
};
/** A tree or a rock that a region is known for. */
const REGION_PICTURES: Record<RegionId, PictureId> = {
  vale: 'tree',
  pines: 'wood',
  meadows: 'mill',
  woods: 'treeAmberwood',
  highlands: 'starwood',
  golden: 'parasol',
  frost: 'treeFrostpine',
  blossom: 'blossom',
  giants: 'treeOak',
  heath: 'cow',
  lakes: 'treeWillow',
  downs: 'wheat',
  crags: 'iron',
  dunes: 'goldbar',
  glacier: 'crystal',
  petals: 'bonsai',
};

type WildOne = (typeof WILD_ONES)[number];
const WILD_WORDS: Record<WildOne, EntryWords> = {
  deer: {
    name: 'Deer',
    picture: 'deer',
    how: 'They graze by the water, far from every campfire. Hunt with a bow',
  },
  stag: { name: 'Stag', picture: 'stag', how: 'Walks alone, or with two deer. Hunt with a bow' },
  whitestag: {
    name: 'White stag',
    picture: 'whitestag',
    how: `Shows itself on some mornings. Hunting ${WHITE_STAG.level}`,
    rarity: 'legend',
  },
};

const level = ({ skill, level }: Needs) => `${SKILLS[skill].name} ${level}`;
const lower = (text: string) => text.replace(/^./, (c) => c.toLowerCase());
/** A name in the middle of a sentence. */
const within = (name: string) => name.replace(/^The /, 'the ');
const listed = (goods: Goods) =>
  entries(goods)
    .map(([good, n]) => `${n} ${GOODS[good].name.toLowerCase()}`)
    .join(', ');
const numbered = (id: string): [string, number] => {
  const at = id.lastIndexOf('-');
  return [id.slice(0, at), Number(id.slice(at + 1))];
};

/** What a piece still waits for, or that it can be built. */
export function pieceHow(id: PieceId): string {
  const { needs, giftOf, plan, fourFires, fromBones, masterOf, fromBook } = pieceInfo(id);
  if (fourFires) return 'Light all four Great Fires';
  if (fromBones) return 'Put the whole mammoth together';
  if (giftOf) return `${folkInfo(giftOf).name} shows you at ${FAVORS.gift} hearts`;
  if (plan) return `${TRADER.name} swaps the plan for it in ${VILLAGE.name}`;
  if (masterOf) return `Master ${SKILLS[masterOf].name.toLowerCase()}`;
  if (fromBook) return 'Fill your book';
  return needs ? `Build it from ${level(needs)} on` : 'Build it in your house';
}

const isOre = (id: string): id is RockKind => id in ROCKS;
const isWood = (id: string): id is WoodId => id in TIMBER;
export function material(id: string): EntryWords {
  if (isWood(id)) {
    const { needs } = TIMBER[id];
    return {
      name: GOODS[id].name,
      picture: id,
      how: [GROWS[id], needs && level(needs)].filter(Boolean).join('. '),
    };
  }
  if (isOre(id)) {
    const { needs } = ROCKS[id];
    return {
      name: GOODS[id].name,
      picture: id,
      how: [LIES[id], needs && level(needs)].filter(Boolean).join('. '),
    };
  }
  const ore = (Object.keys(SMELT) as OreId[]).find((ore) => SMELT[ore].gives === id)!;
  const { gives, needs, level: from } = SMELT[ore];
  return {
    name: GOODS[gives].name,
    picture: gives,
    how: `Melt ${listed(needs)} in a furnace${from > 1 ? `. Smelting ${from}` : ''}`,
  };
}
function gear(id: string): EntryWords {
  const suit = id as SuitId;
  const [first] = itemInfo(id as ItemId)?.forge?.needs ?? [];
  if (first)
    return {
      name: itemInfo(id as ItemId).name,
      picture: itemPicture(id as ItemId),
      how: `${itemInfo(id as ItemId).gives}. Forge it from ${level(first)} on`,
    };
  const { name, items } = suitInfo(suit);
  const [needs] = itemInfo(items[1]!).forge!.needs;
  return {
    name: `${name} suit`,
    picture: itemPicture(items[1]!),
    how: `Have all five pieces at the same time. From ${level(needs!)} on`,
  };
}
function place(id: string): EntryWords {
  if (id === COVE)
    return { name: VILLAGE.name, picture: 'village', how: 'A village by a bay, where traders live' };
  if (id in LANDMARKS)
    return {
      name: LANDMARKS[id as LandmarkId].name,
      picture: landmarkPicture(id as LandmarkId),
      how: id === 'wreck' ? 'It lies on a beach of Homestead Isle' : 'Old, tall and on Homestead Isle',
      secret: true,
    };
  const [what, which] = id.split('-') as [string, string];
  if (what === 'region') {
    const { name, isle } = regionInfo(which as RegionId);
    return {
      name,
      picture: REGION_PICTURES[which as RegionId],
      how: isle ? `A part of ${within(isleInfo(isle).name)}` : 'A part of Homestead Isle',
      secret: true,
    };
  }
  if (what === 'stone') {
    const [x, z] = WAYSTONES[which as WaystoneId].at;
    const isle = ISLE_IDS.find((isle) => landAt({ x, z }) === isle);
    return {
      name: WAYSTONES[which as WaystoneId].name,
      picture: 'waystone',
      how: `An old stone far out on ${isle ? within(isleInfo(isle).name) : 'Homestead Isle'}`,
      secret: true,
    };
  }
  return {
    name: ISLETS[which as IsletId].name,
    picture: 'raft',
    how: 'A small island close to home. A raft is enough',
    secret: true,
  };
}
function friend(id: string): EntryWords {
  if ((HELPER_IDS as string[]).includes(id))
    return {
      name: helperInfo(id as HelperId).name,
      picture: id as HelperId,
      how: 'A helper, who moves in when there is a bed for them',
      secret: true,
    };
  const { name, craft, isle } = folkInfo(id as FolkId);
  return {
    name,
    picture: id as FolkId,
    how: `${craft}. Lives by ${within(GREAT_FIRES[isle].name)}`,
    secret: true,
  };
}

const HIDDEN: Record<TreeFindId, readonly [picture: PictureId, how: string]> = {
  bees: ['honey', 'A golden nest under the leaves, with bees around it. Fell the tree for honey'],
  nest: ['nest', 'It lies on top of round trees. Fell the tree for feathers'],
  hollow: ['hollowtrunk', 'Something shines at the foot of a tree. There are coins in it'],
};
function inWoods(id: string, home: HomeSim): EntryWords {
  if (id.startsWith('elder-')) {
    const wood = id.slice(6) as WoodId;
    const { name, where, needs } = ELDERS[wood];
    const elder = home.elders.list.find((one) => one.id === wood)!;
    return {
      name,
      picture: `elder-${wood}`,
      how: `${where}. Heartwood from ${level(needs)} on`,
      record: elder.found ? `${elder.left} of ${ELDER.holds} pieces of heartwood in it` : undefined,
    };
  }
  if (id in TREE_FIND) {
    const find = id as TreeFindId;
    const [picture, how] = HIDDEN[find];
    return {
      name: TREE_FIND[find].name,
      picture,
      how: `${how}. From ${level(FIND_LEVELS[TREE_FIND[find].opens])} on`,
    };
  }
  const { name, tells } = CURIOS[id as CurioId];
  const isFound = home.player.finds.curios.includes(id as CurioId);
  return {
    name,
    picture: id as CurioId,
    how: isFound ? tells : 'Somebody hid it in a hollow trunk, long ago',
    secret: true,
  };
}
const IN_STONE: Record<GeodeId, string> = {
  geode: 'Grows in geodes, from large deposits',
  farstone: 'Grows in far geodes, from large deposits on the far isles',
  starstone: 'Grows in star geodes, from fallen stars',
};
function inDeep(id: string, { finds }: Player, home: HomeSim): EntryWords {
  if (id.startsWith('bone-')) {
    const bone = id.slice(5) as BoneId;
    const { name, where } = BONES[bone];
    const isOut = home.bones.out.some((one) => one.id === bone);
    return {
      name: `Mammoth: ${lower(name)}`,
      picture: `bone-${bone}`,
      how: isOut
        ? `It lay ${lower(where)}. Now it stands in ${VILLAGE.name}`
        : `${where}. ${level(FIND_LEVELS.bones)}`,
    };
  }
  const mineral = id as MineralId;
  const { name, in: geode } = MINERALS[mineral];
  const n = finds.minerals[mineral];
  return {
    name,
    picture: mineral,
    how: IN_STONE[geode],
    record: n ? `${n} found` : undefined,
    ...(geode === 'starstone' && { rarity: 'legend' as const }),
  };
}

/** What each of them ordered looks like, in another metal for everybody. */
const ORDERED: Record<ClientId, ItemId> = {
  marten: 'sword2',
  berta: 'axe4',
  lise: 'sword8',
  pim: 'hoe3',
  gruff: 'pick5',
  fabio: 'sword3',
  hilda: 'sword5',
  amarant: 'axe8',
  nia: 'hoe2',
  bodo: 'axe7',
  quill: 'pick6',
  rider: 'sword7',
};
function atSmithy(id: string, home: HomeSim): EntryWords {
  if (id === 'fine')
    return { name: 'Something fine', picture: 'hammer', how: 'Strike three times while the metal is gold' };
  if (id === 'masterpiece')
    return {
      name: 'A masterpiece',
      picture: itemPicture('sword6'),
      how: 'Now and then something fine turns out even better, and gets a name',
      rarity: 'legend',
    };
  const client = id as ClientId;
  const { name, thing, wishes, thanks } = clientInfo(client);
  const [one, two] = wishes.map((trait) => TRAITS[trait]);
  const [short] = name.split(',') as [string];
  const isPleased = home.orders.pleased.includes(client);
  return {
    name: short,
    picture: itemPicture(ORDERED[client]),
    how: isPleased
      ? `“${thanks}”`
      : `Wants ${/^[aeiou]/.test(ORDER_THINGS[thing].name) ? 'an' : 'a'} ${ORDER_THINGS[thing].name}, ${one} and ${two}. Look in Torben’s book`,
  };
}

/** How one thing stands in the book: its name, its picture, how to get it, and what the player did with it. */
export function entryWords(entry: EntryId, { player, home }: Game): EntryWords {
  const [page, id] = entry.split(':') as [BookPageId, string];
  switch (page) {
    case 'fish': {
      const { name, rarity, lives } = fishInfo(id as FishId);
      const caught = player.fish[id as FishId];
      return {
        name,
        picture: id as FishId,
        how: lives,
        rarity,
        record: caught && `Biggest ${caught.best} cm, ${caught.n} caught`,
      };
    }
    case 'crops': {
      const crop = id as CropId;
      const grown = player.crops[crop];
      const isle = ISLE_IDS.find((isle) => WILD[isle].crops.includes(crop))!;
      return {
        name: GOODS[crop].name,
        picture: crop,
        how: `Grows wild on ${within(isleInfo(isle).name)}. Farming ${CROPS[crop].level}`,
        record: grown && `${grown.n} grown, ${grown.perfect} perfect`,
      };
    }
    case 'meals': {
      const { name, cost, level, perk } = mealInfo(id as MealId);
      return {
        name,
        picture: id as MealId,
        how: `${listed(cost)}. Cooking ${level}`,
        record: perk && PERKS[perk].text,
      };
    }
    case 'animals': {
      if (id in WILD_WORDS) return WILD_WORDS[id as WildOne];
      const [who, coat] = numbered(id) as [LivestockId, number];
      const { young, home: barn } = livestockInfo(who);
      const names = COAT_NAMES[who];
      const isRare = coat === names.length - 1;
      return {
        name: names[coat]!,
        picture: animalPicture(who, coat),
        how: isRare
          ? `Rare. Hope for a ${young} in the morning. Hearts help a little`
          : `From the wild, or born at your ${pieceInfo(barn).name.toLowerCase()}`,
        ...(isRare && { rarity: 'legend' as const }),
      };
    }
    case 'materials':
      return material(id);
    case 'stones': {
      const layer = LAYERS.findIndex(({ stone }) => stone === id);
      return {
        name: GOODS[id as StoneId].name,
        picture: id as StoneId,
        how: `Lies in the ${lower(LAYERS[layer]!.name).replace(/^the /, '')} of the Deep Mine, layer ${layer + 1}`,
        record: `In jewelry: ${lower(stoneGives({ id: id as StoneId, size: 1 }))}`,
      };
    }
    case 'gear':
      return gear(id);
    case 'home': {
      if (!id.startsWith('style-'))
        return {
          name: pieceInfo(id as PieceId).name,
          picture: id as PieceId,
          how: pieceHow(id as PieceId),
        };
      const style = id.slice(6) as StyleId;
      const wall = (
        style === 'timber' ? 'wall' : `wall${style[0]!.toUpperCase()}${style.slice(1)}`
      ) as PieceId;
      const { needs } = pieceInfo(wall);
      return {
        name: STYLES[style],
        picture: wall,
        how: needs ? `Walls of this kind, from ${level(needs)} on` : 'Build a wall',
      };
    }
    case 'trophies': {
      const [captain, rank] = numbered(id) as [(typeof CAPTAIN_IDS)[number], Rank];
      return {
        name: trophyName(captain, rank),
        picture: trophyPicture(captain, rank),
        how: `Beat ${captainName(captain)} in ${dungeonInfo(dungeonOf(captain, rank)).name.replace('The', 'the')}`,
      };
    }
    case 'woods':
      return inWoods(id, home);
    case 'smithy':
      return atSmithy(id, home);
    case 'deep':
      return inDeep(id, player, home);
    case 'places':
      return place(id);
    case 'friends':
      return friend(id);
    case 'fires': {
      const fire = id as FireId;
      const { name } = GREAT_FIRES[fire];
      const { step, info, isFound } = home.greatFires.of(fire);
      return {
        name,
        picture: FIRE_PICTURES[fire],
        how: fire === 'home' ? 'In the middle of Homestead Isle' : `On ${within(isleInfo(fire).name)}`,
        record: isFound && step ? `Step ${step} of ${info.steps.length}` : undefined,
      };
    }
  }
}
