import type { NailBarId } from './crafting';
import type { Goods, WoodId } from './goods';
import type { DeedId } from './quests';

/** What the people in Torben's book ask for. Nothing is the best at all of them. */
export const TRAITS = { strong: 'strong', light: 'light', pretty: 'beautiful' } as const;
export type TraitId = keyof typeof TRAITS;
export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];
export type Traits = Partial<Record<TraitId, number>>;

interface Part {
  traits: Traits;
  /** The deed that shows that the player knows it. */
  deed?: DeedId;
}
export type OrderBarId = NailBarId | 'starbar';
/** The tier is the one of the tool that shows what it is going to be. */
export const ORDER_METALS: Record<OrderBarId, Part & { tier: number; level: number; xp: number }> = {
  bar: { tier: 2, level: 1, xp: 250, traits: { strong: 1, light: 2, pretty: 3 } },
  bronzebar: {
    tier: 3,
    level: 10,
    xp: 700,
    traits: { strong: 3, light: 1, pretty: 4 },
    deed: 'forge:bronze',
  },
  ironbar: { tier: 4, level: 20, xp: 1600, traits: { strong: 5, light: 3, pretty: 1 }, deed: 'armor' },
  steelbar: { tier: 5, level: 30, xp: 5500, traits: { strong: 7, light: 3, pretty: 2 }, deed: 'forge:steel' },
  froststeelbar: {
    tier: 6,
    level: 40,
    xp: 10000,
    traits: { strong: 5, light: 7, pretty: 5 },
    deed: 'forge:froststeel',
  },
  embersteelbar: {
    tier: 7,
    level: 50,
    xp: 21000,
    traits: { strong: 9, light: 2, pretty: 7 },
    deed: 'forge:embersteel',
  },
  starbar: {
    tier: 8,
    level: 60,
    xp: 36000,
    traits: { strong: 7, light: 7, pretty: 9 },
    deed: 'forge:starmetal',
  },
};
export const ORDER_BAR_IDS = Object.keys(ORDER_METALS) as OrderBarId[];
export const ORDER_WOODS: Record<WoodId, Part> = {
  wood: { traits: { strong: 1, light: 1 } },
  oak: { traits: { strong: 3 }, deed: 'oak' },
  willow: { traits: { light: 3 }, deed: 'willow' },
  amberwood: { traits: { strong: 1, pretty: 3 }, deed: 'amberwood' },
  blossom: { traits: { light: 2, pretty: 3 }, deed: 'blossom' },
  frostpine: { traits: { strong: 3, light: 3 }, deed: 'frostpine' },
  starwood: { traits: { strong: 2, light: 2, pretty: 3 }, deed: 'starwood' },
};

/** The last touch. One opens between two metals, so every five levels of smithing bring something new. */
export const FINISHES = {
  plain: { name: 'Plain finish', level: 1, cost: {}, traits: {} },
  grip: { name: 'Leather grip', level: 5, cost: { hide: 1 }, traits: { strong: 1, light: 2 } },
  polish: { name: 'Polished', level: 15, cost: { sand: 2 }, traits: { light: 1, pretty: 3 } },
  rivets: { name: 'Riveted', level: 25, cost: { nails: 6 }, traits: { strong: 4, pretty: 1 } },
  hollow: { name: 'Hollow forged', level: 35, cost: { charcoal: 4 }, traits: { strong: 1, light: 5 } },
  inlay: { name: 'Gold inlay', level: 45, cost: { goldbar: 1 }, traits: { strong: 1, pretty: 6 } },
  runes: { name: 'Glowing runes', level: 55, cost: { rune: 20 }, traits: { strong: 3, light: 3, pretty: 4 } },
} as const satisfies Record<string, { name: string; level: number; cost: Goods; traits: Traits }>;
export type FinishId = keyof typeof FINISHES;
export const FINISH_IDS = Object.keys(FINISHES) as FinishId[];
export const finishInfo = (id: FinishId): { name: string; level: number; cost: Goods; traits: Traits } =>
  FINISHES[id];

/** What people order, with the bars and the wood that go into it. */
export const ORDER_THINGS = {
  sword: { name: 'sword', bars: 6, woods: 1 },
  axe: { name: 'axe', bars: 5, woods: 2 },
  pick: { name: 'pickaxe', bars: 5, woods: 2 },
  hoe: { name: 'hoe', bars: 4, woods: 3 },
} as const;
export type OrderThing = keyof typeof ORDER_THINGS;

interface ClientInfo {
  name: string;
  thing: OrderThing;
  /** What matters to them, the most important first. */
  wishes: readonly [TraitId, TraitId];
  text: string;
  thanks: string;
}
/** Who writes in the book. Saves hold their id, so never rename one. */
export const CLIENTS = {
  marten: {
    name: 'Captain Marten',
    thing: 'sword',
    wishes: ['pretty', 'light'],
    text: 'A sword for above my bunk. It should shine, and not fall on my head.',
    thanks: 'It catches the morning sun. The crew salutes it!',
  },
  berta: {
    name: 'Berta the woodcutter',
    thing: 'axe',
    wishes: ['strong', 'light'],
    text: 'I fell trees from dawn to dusk. My arms would like to come home too.',
    thanks: 'One blow, one tree. Well, nearly.',
  },
  lise: {
    name: 'Lise, the bride',
    thing: 'sword',
    wishes: ['pretty', 'strong'],
    text: 'We cut the cake with it. It is a very large cake.',
    thanks: 'Everybody cried. Because of the sword, I think.',
  },
  pim: {
    name: 'Old Pim',
    thing: 'hoe',
    wishes: ['light', 'strong'],
    text: 'My back is older than I am. Something light, if you can.',
    thanks: 'I did the whole field before lunch!',
  },
  gruff: {
    name: 'Gruff the miner',
    thing: 'pick',
    wishes: ['strong', 'pretty'],
    text: 'The last one broke. My wife hangs this one up when I retire, so make it nice.',
    thanks: 'The mountain is afraid of me now.',
  },
  fabio: {
    name: 'Fabio, an actor',
    thing: 'sword',
    wishes: ['light', 'pretty'],
    text: 'The hero swings it for three hours. Every evening. The hero is me.',
    thanks: 'They clapped for the sword. I bowed anyway.',
  },
  hilda: {
    name: 'Sergeant Hilda',
    thing: 'sword',
    wishes: ['strong', 'light'],
    text: 'No ribbons. It holds, and it is fast. That is all.',
    thanks: 'Good. That is a big word for me.',
  },
  amarant: {
    name: 'Lady Amarant',
    thing: 'axe',
    wishes: ['pretty', 'light'],
    text: 'I open the new forest path with it. One snip at a ribbon, darling.',
    thanks: 'Nobody looked at my hat. Wonderful!',
  },
  nia: {
    name: 'Nia, seven years old',
    thing: 'hoe',
    wishes: ['light', 'pretty'],
    text: 'For my pumpkin. His name is Bert. I can carry a small one.',
    thanks: 'Bert says thank you. He is very big now.',
  },
  bodo: {
    name: 'Bodo, who is very tall',
    thing: 'axe',
    wishes: ['strong', 'pretty'],
    text: 'They all break when I hold them. And nobody ever makes me a nice one.',
    thanks: 'It did not break! And it is beautiful!',
  },
  quill: {
    name: 'Professor Quill',
    thing: 'pick',
    wishes: ['light', 'strong'],
    text: 'I carry it up every hill, and forty books besides. The books have to come.',
    thanks: 'I found a fossil. It looked at the pickaxe first.',
  },
  rider: {
    name: 'A rider without a name',
    thing: 'sword',
    wishes: ['strong', 'pretty'],
    text: 'For somebody who rules far away. I may not say more. They are rather strict.',
    thanks: 'They nodded. They never nod.',
  },
} as const satisfies Record<string, ClientInfo>;
export type ClientId = keyof typeof CLIENTS;
export const CLIENT_IDS = Object.keys(CLIENTS) as ClientId[];
export const clientInfo = (id: ClientId): ClientInfo => CLIENTS[id];

export const ORDER_BOOK = {
  /** Torben's book holds so many, and every night fills it again. */
  open: 3,
  /** What a blow on gold adds to everything that they wish for. */
  perBlow: 1,
  /** How many of the blows an order counts on, above what the right parts give. */
  counted: 2,
  /** Torben tries so many ways to make it, and asks for the best of them. */
  tries: 5,
  /** Coins for each point of worth of what the right parts cost. More than for gear at a stall, which is 3. */
  coins: 4.5,
  /** What they pay when nothing, one thing or both are as they wished. */
  pays: [0.5, 0.75, 1],
} as const;
