import type { CapeId, HallId } from '../core/data';

type Pair = readonly [string, string];
/** Their stone, what covers the floor, the cloth on the walls, the fire, what grows there, and what floats. */
interface HallColors {
  stone: string;
  floor: string;
  earth: string;
  cloth: Pair;
  flame: Pair;
  grows: readonly string[];
  motes: Pair;
}
const halls: Record<HallId, HallColors> = {
  cellar: {
    stone: '#8d86a6',
    floor: '#b59a80',
    earth: '#8a7062',
    cloth: ['#b8434a', '#d8c9b6'],
    flame: ['#ffb04a', '#ffe08a'],
    grows: ['#9a8f9e', '#7f7488'],
    motes: ['#ffd9a0', '#c7b3a0'],
  },
  roots: {
    stone: '#7f9377',
    floor: '#b3ad92',
    earth: '#94707a',
    cloth: ['#5f8a4a', '#d9d2a6'],
    flame: ['#4fe0a4', '#d2ffe6'],
    grows: ['#9a6a58', '#74505a'],
    motes: ['#8affd0', '#ffe9b0'],
  },
  chapel: {
    stone: '#7c95bd',
    floor: '#a3b4cc',
    earth: '#6c7d96',
    cloth: ['#4668b8', '#dfe8f5'],
    flame: ['#ffb45a', '#ffebb8'],
    grows: ['#4f9fa8', '#3c7f92'],
    motes: ['#a8e6ff', '#e2f8ff'],
  },
  amber: {
    stone: '#a27b74',
    floor: '#a88878',
    earth: '#94735a',
    cloth: ['#d9822b', '#ffe3ae'],
    flame: ['#ffa52e', '#ffe38a'],
    grows: ['#ffae2e', '#f08a1c', '#ffd06a'],
    motes: ['#ffcf6a', '#fff0b8'],
  },
  iron: {
    stone: '#747a90',
    floor: '#8f93a6',
    earth: '#6a6270',
    cloth: ['#8f2f3c', '#b9bccb'],
    flame: ['#ff6a3c', '#ffc46a'],
    grows: ['#5a5f74', '#464a5e'],
    motes: ['#ff9a5e', '#ffd29a'],
  },
  sand: {
    stone: '#dcb981',
    floor: '#ecd09a',
    earth: '#e0bd80',
    cloth: ['#2c93a0', '#fff0cf'],
    flame: ['#4fe0c8', '#d6fff2'],
    grows: ['#f0d596', '#e4c07c'],
    motes: ['#ffeebc', '#f6d48a'],
  },
  petal: {
    stone: '#c48fa8',
    floor: '#d9ccc6',
    earth: '#9c8a86',
    cloth: ['#e0629a', '#fff0f4'],
    flame: ['#ff8ac0', '#ffe0ee'],
    grows: ['#8a5a66', '#6e4454'],
    motes: ['#ffb3d4', '#fff0f6'],
  },
  ice: {
    stone: '#8fb6e0',
    floor: '#bcd9f0',
    earth: '#8fb0cf',
    cloth: ['#2f6cc8', '#eef8ff'],
    flame: ['#6ae0ff', '#e6fbff'],
    grows: ['#8fdcff', '#6fc4f4', '#c8f0ff'],
    motes: ['#ffffff', '#cdeeff'],
  },
  storm: {
    stone: '#7f76a8',
    floor: '#9f97b8',
    earth: '#66607c',
    cloth: ['#6a3fc0', '#ffe39a'],
    flame: ['#b98aff', '#f0dcff'],
    grows: ['#a98bff', '#8a6cf0', '#c9b5ff'],
    motes: ['#d7bcff', '#ffe9a8'],
  },
};

/**
 * 3D colors. Keep them in step with src/styles/tokens.css: together they are the art direction.
 * Colors above 1 (as numbers) are for tinting a dark texture to something brighter.
 */
export const palette = {
  sun: '#fff3dc',
  gold: '#ffd257',
  goldLight: '#fff3b8',
  goldDeep: '#ff9a5e',
  marker: '#ffc83d',
  markerGlow: '#ff9a1f',
  ring: '#fff4dc',
  fits: '#9dffc9',
  blocked: '#ff8a70',
  outside: '#3a2a4d',
  fitsGlow: '#2ea66f',
  blockedGlow: '#e0321f',
  gem: '#ff3d68',
  gemLight: '#ffd0da',
  white: '#ffffff',

  wood: ['#b27a45', '#a06a37', '#ba844f'],
  woodEnd: '#e6bd84',
  post: '#83532b',
  chips: ['#e8b878', '#c98b4c'],
  leaves: ['#7fb244', '#9ccc5a'],
  leavesDown: ['#7fb244', '#5f9a3a', '#a5cf5c'],
  leavesGrown: ['#9ccc5a', '#d8f08a'],
  stone: ['#8f95aa', '#7f859b', '#9da3b6'],
  dust: ['#fff6e2', '#efe0c0'],
  smoke: ['#d8d2c8', '#efeae0'],
  bareEarth: '#b98f62',
  /** The glass of a house. */
  window: { day: '#7fa6b8', lit: '#ffc45e' },
  /** Around the room of the hero, on a phone that is too slow for the world outside. */
  indoors: '#2a1b46',
  /** Houses: walls, what holds them together, and two rows of the roof with its edge. */
  styles: {
    timber: { roof: ['#d8643f', '#c65436'], edge: '#8f3b28' },
    oak: {
      beam: ['#7d5433', '#6b4529', '#8a5f3b'],
      plaster: '#f6ead0',
      roof: ['#6f9a52', '#618947'],
      edge: '#3f5c33',
    },
    willow: {
      weave: ['#dccb95', '#c4b078'],
      post: '#8d7a55',
      roof: ['#d8c184', '#c7ae6f'],
      edge: '#8f7a48',
    },
    amberwood: {
      board: ['#c4553c', '#b34a34', '#cf6246'],
      trim: '#fbeed6',
      roof: ['#74525c', '#66464f'],
      edge: '#46303a',
    },
    stone: {
      wall: ['#9a9fae', '#868b9d', '#abb0bd'],
      trim: '#6f7488',
      roof: ['#5f7396', '#526585'],
      edge: '#3c4a66',
    },
    blossom: {
      wall: '#fff1ea',
      plank: ['#d98aa2', '#c97890'],
      trim: '#8d4a5f',
      petals: ['#ffb3cf', '#ff9ec4', '#ffd3e2'],
      roof: ['#e88aa9', '#d97698'],
      edge: '#8d4a5f',
    },
    golden: {
      wall: ['#f0dcae', '#e6cd98', '#f8eaca'],
      trim: '#f4b93c',
      roof: ['#f2b53a', '#e3a22d'],
      edge: '#a8691c',
    },
    ice: {
      wall: ['#b5e2f6', '#9fd4f0', '#cdeffb'],
      trim: '#82bfe4',
      cap: '#ecfbff',
      roof: ['#a9dcf5', '#93cdee'],
      edge: '#5f9ecb',
    },
    frostpine: {
      log: ['#7f93ad', '#6f829d', '#8ea2ba'],
      end: '#dfeefc',
      trim: '#50617c',
      snow: '#f7fbff',
      roof: ['#f4f9ff', '#e2edf9'],
      edge: '#8fa9c6',
    },
    starwood: {
      board: ['#5b4a96', '#4e3f86', '#6856a6'],
      trim: '#33285c',
      star: '#ffe39a',
      roof: ['#40346f', '#372c62'],
      edge: '#e8c46a',
    },
  },
  earth: ['#4d3b2c', '#6d543a'],
  bones: ['#f3ead8', '#cfc4b0'],
  socket: '#57413a',
  ivory: ['#c9a878', '#f6e3bd'],
  rock: {
    stone: ['#8d8f98', '#b8bac2'],
    ore: ['#e0804a', '#8d8f98', '#ffb37c'],
    tin: ['#a39a88', '#fff3d6', '#d8c8a4'],
    iron: ['#8790ad', '#dfe8ff', '#a9b0d0'],
    gold: ['#ffcf4a', '#8d8f98', '#fff0ae'],
    crystal: ['#8fdcff', '#e6fbff', '#6fb6ee'],
    star: ['#b79cff', '#fff3c4', '#5c4a8c'],
  },
  /**
   * Formations to mine: the rock, what grows in it, some of it in another color, and with `inside` how it looks where
   * a piece broke off.
   */
  /** The dark inside of a crack in a rock. */
  crack: '#2a1b33',
  veins: {
    stone: { rock: '#bfc1cb', metal: '#dadce4' },
    ore: { rock: '#94868a', metal: '#df7f50', rare: '#4fb79c' },
    tin: { rock: '#8d9191', metal: '#f3e6c4', rare: '#d9c08e' },
    iron: { rock: '#7f6b68', metal: '#8ea3c4', rare: '#d8703f' },
    gold: { rock: '#82768c', metal: '#ffc933', rare: '#ffe68a' },
    crystal: { rock: '#8295bd', metal: '#45b4ff', rare: '#2f6cf0', tip: '#9be6ff' },
    star: { rock: '#4f4374', metal: '#b79cff', rare: '#ffe9a0', inside: '#a582ff' },
  },
  /** A piece of ore in the hand, with the colors of its deposit. */
  ores: {
    tin: { rock: '#6d6462', light: '#ffeec2', pale: '#dcc592' },
    iron: { rock: '#566382', rust: '#d8703f', deep: '#a44a2c' },
  },
  /** The dark, cool foot of a formation. */
  veinShade: '#3d3358',
  /** The way into a hill: the rock around it, and what one sees inside. */
  adit: { rock: ['#77727a', '#656069'], inside: ['#3a3040', '#2a2233', '#1c1626'] },
  /** Stones that water made round. */
  pebbles: ['#b7b2b4', '#9da3b3', '#cdc3b6', '#8f8c99'],
  oreSpark: {
    stone: '#ffffff',
    ore: '#ffa860',
    tin: '#fff0cc',
    iron: '#bcd2ff',
    gold: '#ffe27a',
    crystal: '#c9f4ff',
    star: '#ffe9a8',
  },

  stick: '#8a5a33',
  binding: '#e3c58c',
  flintPick: ['#a5adc0', '#8f97ac'],
  flintTint: '#b9c2d6',
  ironBarTint: '#9298a3',
  steelBarTint: '#c3d2ea',
  froststeelBarTint: '#8ccdf0',
  embersteelBarTint: '#a83a2c',
  starBarTint: '#a98bff',
  flintGoodTint: '#9aa4bd',
  copperTint: [2.9, 1.08, 0.42],
  bronzeToolTint: [1.9, 0.8, 0.26],
  bronzeBarTint: '#935a22',
  steelToolTint: [1.75, 1.95, 2.3],
  copperArmorTint: [2.0, 0.78, 0.36],
  bronzeArmorTint: [1.35, 0.72, 0.2],
  steelArmorTint: [1.5, 1.6, 1.8],
  crystal: ['#8fdcff', '#6fc4f4', '#a9e8ff'],
  crystalTip: '#e6fbff',
  /** Star shards, their shining tips, and the burnt rock that they lie in. */
  star: ['#a98bff', '#8a6cf0', '#c9b5ff'],
  starTip: '#fff0b0',
  froststeelToolTint: [0.95, 2.1, 2.9],
  embersteelToolTint: [2.7, 0.5, 0.3],
  embersteelArmorTint: [1.6, 0.36, 0.26],
  starToolTint: [1.75, 1.3, 3.1],
  starArmorTint: [1.5, 1.05, 2.6],
  /** Fur on froststeel, and burnt metal that glows at its edges on embersteel. */
  frostFur: '#f2f7fd',
  burntSteel: { burnt: '#4a3038', glow: '#ff7a2c', hot: '#ffd76a' },
  /** The cape and the ribbons that go with them. */
  sashes: { froststeel: '#2f6fc4', embersteel: '#4d2a30' },
  froststeelArmorTint: [0.8, 1.25, 1.7],
  /** Logs of the better woods, with a leaf of their tree. */
  logs: {
    blossom: { bark: '#a8606f', end: '#ffd3dc', leaf: '#ff9ec4' },
    oak: { bark: '#553d30', end: '#c98f52', leaf: '#5f9640' },
    willow: { bark: '#a3a274', end: '#f3e8b6', leaf: '#c9e283' },
    amberwood: { bark: '#e6d2bb', end: '#f08a3c', leaf: '#ffab2e' },
    frostpine: { bark: '#5a6b86', end: '#dfeefc', leaf: '#ffffff' },
    starwood: { bark: '#3d3266', end: '#ffe39a', leaf: '#8a6cf0' },
  },
  /** What people order at the anvil: the wood of its handle, and the last touch. */
  orders: {
    woods: {
      wood: '#a8683f',
      oak: '#6b4630',
      willow: '#cfc887',
      amberwood: '#f09a48',
      blossom: '#f2a3bb',
      frostpine: '#8ea6c8',
      starwood: '#6a55a8',
    },
    grip: ['#8a4b2c', '#6b3620'],
    rivet: '#ffe2a0',
    hollow: '#3a3350',
    ember: '#b8321a',
    gold: '#ffc83d',
    rune: '#7fe8ff',
    shine: '#ffffff',
    book: '#8a4b2c',
  },
  acorn: { nut: '#c98a3c', cap: '#7a5230' },
  nail: ['#aeb8d0'],
  /** Wood and grip, by tier. */
  bows: {
    2: ['#9a5f38', '#5b7fc0'],
    3: ['#c98f52', '#4f7a38'],
    4: ['#d9cf96', '#7f9a45'],
    5: ['#f08a3c', '#7a4a2c'],
    6: ['#ffb3cb', '#a8606f'],
    7: ['#b9d4ee', '#4a5f86'],
    8: ['#8a6cf0', '#ffe39a'],
  },
  bowString: '#f3ead6',
  /** Leather by the metal of its studs: plain, iron, and so on. */
  leather: {
    2: '#a8703f',
    4: '#7d4e2e',
    5: '#565b70',
    6: '#3f7f9a',
    7: '#8c2f28',
    8: '#5d489c',
  },
  /** The wood of a staff by its metal, its grip, and the stone at its top. */
  staffs: {
    2: ['#9a5f38', '#5b7fc0', '#6fd0ff'],
    3: ['#c98f52', '#4f7a38', '#8fe05a'],
    4: ['#d9cf96', '#7f9a45', '#ffd24d'],
    5: ['#f08a3c', '#7a4a2c', '#ff7a4d'],
    6: ['#ffb3cb', '#fff0dc', '#ff6fa8'],
    7: ['#b9d4ee', '#f3f8ff', '#5fd6ff'],
    8: ['#8a6cf0', '#cfc4ff', '#ffe39a'],
  },
  /** Cloth by the metal of its trim. The first one is not dyed. */
  cloth: { 4: '#d9c49a', 5: '#4f74c4', 6: '#3fa7b8', 7: '#b23a36', 8: '#6a48b8' },
  loom: {
    frame: '#b47a48',
    dark: '#8a5a36',
    thread: '#fff6e0',
    cloth: '#f4e6c6',
    fold: '#e6d2a8',
    stripes: ['#5f8fd0', '#e2785a'],
  },
  rune: { stones: ['#8d93a8', '#7c8298', '#a2a8bb'], sign: '#7fe8ff' },
  /** The deep color first. */
  spells: {
    fire: ['#ff5a26', '#ff9a2e', '#ffe27a'],
    ice: ['#5fb8f5', '#d6f4ff'],
    lightning: ['#8f6bff', '#fff3a0'],
  },
  blade: {
    copper: ['#f59a5c', '#c9683a'],
    bronze: ['#b06e2a', '#744517'],
    iron: ['#aab0bb', '#7f8693'],
    steel: ['#d6e3f7', '#93a9cc'],
    gold: ['#ffd862', '#e0a02c'],
    embersteel: ['#ff7a3c', '#7d2620'],
    starmetal: ['#cbb8ff', '#7a5ce0'],
  },
  /** What captains leave behind. */
  parts: {
    ember: ['#ff6a24', '#ffc25a'],
    crust: '#4a3a44',
    brass: '#d99f3e',
    glass: ['#a98bff'],
    glassTip: '#efe2ff',
  },
  /** Bronze, silver and gold. */
  /** The cabinet of the collector: what its steps are lined with, and the globe on it. */
  cabinet: { cloth: '#7a2f52', sea: '#3f9fd0', land: '#7fb653' },
  /** Statues of the hero: stone, bronze, silver and gold. */
  statue: [
    { body: '#a0937f', band: '#73685a' },
    { body: '#ad7a42', band: '#5c8a74' },
    { body: '#e9f1ff', band: '#6f95d6' },
    { body: '#ffcb45', band: '#e39a24' },
  ],
  /** Capes and banners of mastery. The sign has its color, a darker and a lighter one. */
  capes: {
    woodcutting: { cloth: '#4f9448', deep: '#2f6a38', sign: ['#ffe9c4', '#a8683c', '#ffffff'] },
    mining: { cloth: '#5d76a8', deep: '#3d5180', sign: ['#ffe9c4', '#a8683c', '#ffffff'] },
    smelting: { cloth: '#6b2f3e', deep: '#4a1e30', sign: ['#ff7a2e', '#c9482a', '#ffe08a'] },
    smithing: { cloth: '#54495f', deep: '#372f45', sign: ['#d3d9e6', '#99a1b6', '#ffffff'] },
    building: { cloth: '#d98b3a', deep: '#ab6026', sign: ['#fff0d2', '#7c4427', '#ffffff'] },
    farming: { cloth: '#8fae36', deep: '#667f24', sign: ['#ffd257', '#f4f0c8', '#fff2b0'] },
    fishing: { cloth: '#2f9dc0', deep: '#1f6f96', sign: ['#ffe9c4', '#1d4a70', '#ffffff'] },
    hunting: { cloth: '#56643a', deep: '#3b4729', sign: ['#f3e2c2', '#9a6a3c', '#fff6e0'] },
    cooking: { cloth: '#d9566f', deep: '#a93655', sign: ['#fff0d2', '#7a2440', '#ffffff'] },
    carrying: { cloth: '#8f5d3f', deep: '#67402d', sign: ['#f4e3c8', '#d9a24a', '#ffffff'] },
    crafting: { cloth: '#a866bd', deep: '#7b4593', sign: ['#ffc4d6', '#f6dcae', '#ffffff'] },
    combat: { cloth: '#3f3350', deep: '#2a2138', sign: ['#ff5a63', '#c9303e', '#ffd0cc'] },
    swords: { cloth: '#c23a44', deep: '#8f2536', sign: ['#ffd257', '#8a4a2c', '#f6f8ff'] },
    archery: { cloth: '#2f7d68', deep: '#1f594c', sign: ['#f0b870', '#a8683c', '#fff6e0'] },
    magic: { cloth: '#5b4bd0', deep: '#3d3199', sign: ['#8ff0ff', '#55b8f0', '#ffffff'] },
    collector: { cloth: '#1f7f86', deep: '#145b66', sign: ['#ffd257', '#a05a2c', '#fff3da'] },
    keeper: { cloth: '#fff0d6', deep: '#e9c48c', sign: ['#ff8a2e', '#e9a52e', '#fff0a0'] },
  } as const satisfies Record<
    CapeId,
    { cloth: string; deep: string; sign: readonly [string, string, string] }
  >,
  medals: [
    ['#d08a4c', '#96592b'],
    ['#dfe6f2', '#a3aec4'],
    ['#ffd257', '#d9922b'],
  ],
  trophyWood: '#7a4a2c',
  /** `glow` is for sparks and patches, `color` for the band under the trophy. */
  captains: {
    grumm: { color: '#e2603f', glow: '#ff9a4a' },
    skitter: { color: '#3f9d8c', glow: '#8ff0c4' },
    whisper: { color: '#7d5fe0', glow: '#b79cff' },
  },
  hilt: '#f4b93c',
  grip: '#6b3f2a',

  fish: { back: '#5b8fb0', belly: '#cfe3ea', fin: '#3f6f92', eye: '#1d1238' },
  fishes: {
    perch: { back: '#7f9a4a', belly: '#e6e2b0', fin: '#e2703a' },
    bream: { back: '#9c8a6a', belly: '#eadfc4', fin: '#6e5a48' },
    trout: { back: '#a8794f', belly: '#ffc2a8', fin: '#c9574a' },
    pike: { back: '#4f7d52', belly: '#d9e6a8', fin: '#b8622f' },
    goldenCarp: { back: '#ffb52e', belly: '#ffe9a3', fin: '#ff7a3d' },
    herring: { back: '#6f8fb8', belly: '#eef4fa', fin: '#54719c' },
    mackerel: { back: '#2f8f94', belly: '#d8f0ee', fin: '#1f5f6e' },
    seaBass: { back: '#6d7894', belly: '#dfe3ef', fin: '#454f6e' },
    tuna: { back: '#2d4a8a', belly: '#cbd6ea', fin: '#f2c53d' },
    moonfish: { back: '#8c6bff', belly: '#ffd6f2', fin: '#ff5f9e' },
    carp: { back: '#a5702f', belly: '#f3d79a', fin: '#7c4a24' },
    eel: { back: '#3f4a3a', belly: '#c9c08a', fin: '#5b6b4a' },
    catfish: { back: '#54506b', belly: '#c8b9c9', fin: '#3b3650' },
    salmon: { back: '#6a7fa8', belly: '#ff9d86', fin: '#d2523f' },
    sunbream: { back: '#ffcf4a', belly: '#fff3c0', fin: '#f08a2c' },
    icecod: { back: '#8fd3ee', belly: '#f4fcff', fin: '#4f9fcf' },
    petalfish: { back: '#ff9ec4', belly: '#fff0f6', fin: '#d95f95' },
    lanternfish: { back: '#2d2a5a', belly: '#6ff0d0', fin: '#b6ffe6' },
    marlin: { back: '#274a9c', belly: '#dfe9ff', fin: '#5fb4ff' },
    halibut: { back: '#6b5a44', belly: '#e6d9bf', fin: '#4d3f30' },
    oarfish: { back: '#cfd8ea', belly: '#f7faff', fin: '#ff4d5e' },
    mossback: { back: '#4a7a3a', belly: '#c4b06a', fin: '#7fc43f' },
    sunscale: { back: '#ff9a1f', belly: '#ffe45c', fin: '#ff5a2e' },
    frostfang: { back: '#5fc8f5', belly: '#ffffff', fin: '#2d6fd0' },
    petalqueen: { back: '#ff6fae', belly: '#ffe1ef', fin: '#b83f9a' },
    deepking: { back: '#3a2470', belly: '#7a4fd0', fin: '#5cf0d8' },
  },
  /** Burnt logs with a bit of fire left in their ends. */
  charcoal: { bark: '#2e2a3a', light: '#4a4458', core: '#ffab52' },
  fineSand: { heap: '#f6dfa4', top: '#fff3cf', side: '#e2b96f', shell: '#ff9c8a', ridge: '#ffd9cc' },
  string: ['#e8cf9c', '#d1ab6c'],
  glowcap: { stem: '#e8f6ff', cap: '#43e0c8', spots: '#d4fff4' },
  potNet: '#d9c08a',
  grilled: { back: '#b8672f', belly: '#d98f4a', fin: '#8a4a22', eye: '#1d1238', stripe: '#6b3a1d' },

  plate: ['#fdf6ea', '#e3d5c4'],

  /** Fields: earth that is dry, tilled and watered (ridge and furrow), and what grows in it. */
  soil: { dry: '#a5794e', tilled: ['#8a5c38', '#6d4529'], wet: ['#5d3a26', '#452a1d'] },
  crops: {
    young: '#93d04f',
    leaf: '#6fb63a',
    dark: '#4c8f3c',
    potatoLeaf: '#5da044',
    reed: '#7fae4a',
    weed: '#8aa84a',
    seed: '#f0dcae',
    carrot: '#ff8a2b',
    potato: '#d9a766',
    potatoDark: '#c08d50',
    onion: '#e8b878',
    cotton: '#fffaf0',
    husk: '#a5794c',
    tomato: '#e8432f',
    wheat: ['#e3b548', '#ffd76a'],
    pumpkin: ['#ff8f2a', '#ee7a1c'],
  },
  mealBowl: '#c48a52',
  meals: {
    crust: '#c98440',
    crustLight: '#efb869',
    carrotsoup: '#ffae4d',
    stew: '#a5673a',
    creamsoup: '#fff0cf',
    beefstew: '#7d4128',
    steak: ['#8a4a2c', '#4a2618'],
    venison: ['#9c5a34', '#6e3a22'],
    chicken: ['#e39a45', '#c9772f'],
    broth: '#f2c25a',
    mutton: '#93502f',
    stewed: '#a9623c',
    gravy: '#8a4a2c',
    pancake: ['#f4c878', '#c67c38'],
    butter: '#ffe680',
    syrup: '#9a4a1e',
    omelette: ['#ffd560', '#f2b83f'],
    cake: '#e8414f',
  },
  /**
   * Every coat has the colors of the parts of an animal, in the order of `REGIONS` in tools/animals: coat, patches, light
   * parts, nose, hooves, horns, eyes, their shine, udder. The last one of each kind is rare.
   */
  coats: {
    cow: [
      ['#f6ead9', '#40303a', '#f6ead9', '#e79a94', '#4a3a42', '#ead7b0', '#1d1420', '#ffffff', '#eba39b'],
      ['#96604a', '#96604a', '#f2e0c6', '#e8a08f', '#4d3630', '#ecd9b0', '#1d1420', '#ffffff', '#eba39b'],
      ['#e2b076', '#e2b076', '#f7e6cb', '#d98f80', '#5b4237', '#f1e2c0', '#1d1420', '#ffffff', '#eba39b'],
      ['#c9a6d8', '#8a63b0', '#f3e4f4', '#f0a3b4', '#5a4270', '#ffe9a8', '#1d1420', '#ffffff', '#f3b0c0'],
    ],
    // Wool, face and legs, skin, nose, hooves.
    sheep: [
      ['#fdf3e0', '#57424c', '#f3cdb6', '#8d6a70', '#3c2d36', '', '#1d1420', '#ffffff', ''],
      ['#fff6e8', '#e9c3a2', '#f3cdb6', '#c98679', '#6b4c43', '', '#1d1420', '#ffffff', ''],
      ['#8f6c58', '#4f3a38', '#d9ab92', '#7d5a56', '#33262b', '', '#1d1420', '#ffffff', ''],
      ['#ffc4d6', '#fff0e2', '#ffdccb', '#e88a9b', '#b9788f', '', '#1d1420', '#ffffff', ''],
    ],
    // Feathers, wings and tail, breast, beak and legs, comb.
    hen: [
      ['#fbeeda', '#efd6b2', '#fff8ec', '#f2a33c', '', '#e2453f', '#1d1420', '#ffffff', ''],
      ['#c87743', '#8c4a31', '#dc9a5c', '#f2b04a', '', '#e2453f', '#1d1420', '#ffffff', ''],
      ['#5b4a5c', '#40324a', '#7c6a78', '#f2a33c', '', '#e2453f', '#1d1420', '#ffffff', ''],
      ['#ffd24d', '#ef9b2c', '#ffe88f', '#f08a3c', '', '#ff5a5a', '#1d1420', '#ffffff', ''],
    ],
    // Coat, spots, belly and tail, nose, hooves, antlers.
    deer: [
      ['#c67a42', '#ffeccb', '#f8e3c2', '#6b4038', '#4a3034', '', '#1d1420', '#ffffff', ''],
      ['#b0683c', '#f6dfba', '#f1d8b4', '#5c3733', '#432b31', '', '#1d1420', '#ffffff', ''],
    ],
    stag: [
      ['#a35f38', '#a35f38', '#eed3aa', '#563431', '#3f2a30', '#f0dcb4', '#1d1420', '#ffffff', ''],
      ['#8d5136', '#8d5136', '#e2c49c', '#4b2e2d', '#3a272d', '#e6cfa4', '#1d1420', '#ffffff', ''],
      // The white stag.
      ['#f4f1ff', '#f4f1ff', '#ffffff', '#a79bc4', '#8d84b4', '#cfe9ff', '#2b2a52', '#ffffff', ''],
    ],
  },
  /** Where the player's animals live. */
  barns: {
    hen: ['#ffd68a', '#f5c670'],
    sheep: ['#c98f58', '#b87d49'],
    cow: ['#c9503f', '#b94435'],
    trim: '#fff1d6',
    white: '#fff6e6',
    leg: '#8a5a3a',
    dark: '#3d2738',
    straw: ['#f0cf74', '#e3ba58', '#d9ab48'],
    feed: ['#e0b04f', '#ff9a3d', '#a8cf52'],
    roofs: {
      hen: ['#d9604a', '#c64f40'],
      sheep: ['#c99a4a'],
      cow: ['#6f6a88', '#625d7c'],
    },
  },
  basket: { weave: '#c98d4e', rod: '#e6b06a', rim: '#a8703c' },
  egg: { shell: ['#fff4e2', '#eebd92', '#ffe3c4'], white: '#fffaf0', yolk: '#ffb52e' },
  wool: { ball: '#fff3e0', thread: '#ecc9a0' },
  hide: { fur: '#f6ead9', spots: '#40303a', inside: '#c9966a' },
  milk: { bottle: '#fffaf0', glass: '#cfe6ee', cork: '#c48a52' },
  venison: { meat: '#a8383f', vein: '#f0d3a8', fat: '#f6e0c4' },
  /** What hens and sheep give on a hunt, and what is made of it. */
  game: {
    feather: {
      white: '#fff8ea',
      sand: '#f0d09c',
      brown: '#c98a52',
      dark: '#7a4c34',
      red: '#e0503f',
      quill: '#fffdf6',
    },
    chicken: { skin: '#f8cfa6', dark: '#ffd9b4' },
    mutton: { meat: '#cf4a58', bone: '#fff0dc' },
    fleece: { light: '#fffdf6', wool: '#f6ead4', under: '#dcc3a0' },
    pillows: ['#e8736a', '#f2b95c', '#6fa8d8', '#f6ead4'],
  },
  whiteStag: { glow: '#bfe2ff', shine: '#dff1ff' },
  /** What shows on the ground during a hunt: how far the hero is heard, and how far a deer sees, from calm to sure. */
  hunt: {
    noise: '#dff3ff',
    sight: ['#fff0c2', '#ffae3d', '#ff4d3a'],
    berries: ['#e2455c', '#c9344f'],
    thicket: ['#3f8f34', '#57a63c', '#2f7a30', '#74bb45'],
    twig: ['#d9bd92', '#c4a377', '#a98557'],
  },
  /** The ends of the bow and the arrow, as a hunter sees them from close by. */
  hunterBow: {
    horn: '#f3e6c8',
    hornDeep: '#6a4a38',
    arrow: { shaft: '#d9a869', feather: '#fff6e6', mark: '#e0503f', steel: '#c3cfe2', thread: '#7a4a34' },
  },
  /** What a hunter sees above the forest. */
  huntSky: { cloud: '#fff8ec', ridge: '#3f7a4c', star: '#dfe8ff' },
  /** The arrows in front of sheep: at the right distance, and too close. */
  herding: { calm: '#b9ffd2', hurried: '#ffb04d', feathers: ['#fff6e4', '#e9c79a', '#c98a52'] },
  antler: {
    horn: '#f0dcb4',
    silver: '#cfe6ff',
    shield: ['#9a5f37', '#6b3d27'],
    stone: ['#8f95aa', '#a6acbf'],
    moss: '#8fc04f',
    candle: '#fff3d6',
    flame: '#ffc35a',
  },
  beef: { meat: '#d8434a', vein: '#f3a9a0', fat: '#ffe6d0' },
  flour: { sack: '#fff3da' },
  seedBag: { cloth: '#b98250' },
  can: { body: '#5fa8d8', rim: '#3f7fb0' },
  water: ['#8fe0ff', '#c9f4ff', '#5fb8e8'],
  scarecrow: { shirt: '#4f86b8', patch: '#e2603f', straw: '#f0cf74', hat: '#a06a37' },

  seedShell: '#8a5a33',
  sprout: '#8fcf4a',
  sproutLeaves: ['#9ddb52', '#7fc43f'],
  stem: '#6fae3a',
  stemLeaf: '#7dbb42',
  petals: ['#ffffff', '#ff9ec7', '#ffd34d', '#b79cff'],
  flowerHeart: '#ffd34d',
  flowerHeartOnYellow: '#e2803a',

  /**
   * The Great Fires: their flames from the outside in, the light around them, the cloths on their board and what
   * hangs there, and their stones. Then the paper on the boards.
   */
  greatFire: {
    home: {
      flames: ['#f4431c', '#ff7d1f', '#ffb836', '#ffe895'],
      glow: '#ff7a2e',
      embers: ['#ffb04a', '#ff7a2b'],
      cloths: ['#e2503c', '#ffd34d', '#5fa8d8', '#8fcf4a'],
      stone: ['#8f95aa', '#7f859b', '#9da3b6'],
    },
    golden: {
      flames: ['#f78a12', '#ffb01f', '#ffd54a', '#fff3b8'],
      glow: '#ffa02e',
      embers: ['#ffe27a', '#ffb531'],
      cloths: ['#f08a3c', '#fff3d6', '#36a9a0', '#ffd34d'],
      stone: ['#e0bd84', '#cfa76e', '#ecd09c'],
    },
    blossom: {
      flames: ['#e83e6e', '#ff6f8a', '#ffa78c', '#ffe7c4'],
      glow: '#ff6a7c',
      embers: ['#ffb3c9', '#ff7d9b'],
      cloths: ['#d8433f', '#ff9ec4', '#fff3d6', '#8c6fd0'],
      stone: ['#a99fae', '#958b9d', '#bdb2c0'],
    },
    frost: {
      flames: ['#2f7df0', '#4fb4ff', '#9be6ff', '#f2fdff'],
      glow: '#4fa8ff',
      embers: ['#c6f3ff', '#6fc4f4'],
      cloths: ['#3f74c4', '#e6f2fb', '#8fdcff', '#a98bff'],
      stone: ['#8797b4', '#7586a6', '#9dacc6'],
    },
    /** Masts and sails around the Sun Bowl, red gates, and lanterns from paper to light. */
    sail: ['#fff3d6', '#f6a548'],
    rope: '#c9a36a',
    gate: ['#d8433f', '#a92f38'],
    roof: ['#4b4560', '#3b3650'],
    lantern: ['#fff0d2', '#ffc2d4', '#ffd98c'],
    lanternLit: ['#fff6d0', '#ffb7a6', '#ffe08a'],
    bough: ['#7d4f58', '#94626a'],
    petals: ['#ff9ec4', '#ffc2dc', '#ff85b3'],
    ice: ['#8fdcff', '#6fb6ee', '#c9f4ff'],
    frostWood: ['#e8eef6', '#cfd9e8', '#bccadd'],
    snow: '#f7fbff',
    sand: ['#f3dca4', '#e9cc8c'],
    paper: ['#fff3d6', '#ffe6b8', '#f6ecdf'],
    coal: '#3a3340',
    ash: '#6d6675',
  },

  /** In a mirror. */
  glassBlue: '#bfe6ff',

  fire: '#ff7a2e',
  furnace: '#ff7a2b',
  lamp: '#ff9a3c',
  pointLight: '#ff8f45',
  flames: ['#ff7a2b', '#ffd257'],
  embers: ['#ffb04a', '#ff7a2b'],
  furnaceSparks: ['#ffb04a', '#ffe08a'],
  forge: ['#ffd257', '#ff8f3f', '#fff2c0'],
  /** The fire beside an anvil. */
  coals: { dark: '#3a3340', ash: '#5d5463', bellows: '#8a4b32' },
  /** Leather, the cuff and its seam. */
  smithGloves: ['#b5622c', '#ecc88e', '#7d4630'],
  forgeSparks: ['#ff7a22', '#ff5316'],
  /** Metal on the anvil as it gets hotter, and what its cold skin looks like. */
  hotMetal: ['#2a0d0c', '#7d1a12', '#d9431a', '#ff8a1f', '#ffc42e'],
  coldMetal: '#5b4a55',
  /** Dark flakes that fall off it. */
  scale: ['#3b2f38', '#5b4a55'],
  /** Iron plates, which other metals tint. */
  armorIron: '#8d9698',
  armor: ['#dfe8ff', '#ffffff'],
  wardrobe: { light: '#ffffff', shade: '#b08a9e', sun: '#fff1d6', rim: '#a9b8ff' },
  gearChest: { wood: '#4f6296', iron: '#a9b4cc', field: '#b8443a', cross: '#f3e6c8' },
  /** Precious stones: their deepest color, the one that they have, and where they catch the light. None is red like gems. */
  stones: {
    amber: ['#b04e06', '#ff9a1f', '#ffe08a'],
    moonstone: ['#6f7fd0', '#bccbfa', '#ffffff'],
    jade: ['#0c6b46', '#27b872', '#a8f5c4'],
    aquamarine: ['#0c7f8f', '#2fd0cf', '#c6fff4'],
    sapphire: ['#14238f', '#2f58ea', '#9dbcff'],
    amethyst: ['#4d1a91', '#9a4be6', '#e2b8ff'],
    diamond: ['#4b9fe0', '#a9e4ff', '#ffffff'],
  },
  mineCart: {
    iron: '#5d5a6b',
    dark: '#2b2434',
    rim: '#7b7888',
    stone: ['#a9a6b3', '#8f8c9c'],
    ore: '#df7f50',
  },
  /** Bronze, its shade and where it shines. */
  plainJewel: ['#c98a4b', '#8a5527', '#e9b57c'],
  /** The stones that belong to gold jewelry. */
  jewels: {
    minerring: '#e0603c',
    forestring: '#4fae5c',
    harvestring: '#ffb52e',
    fishercharm: '#3f9fe0',
    carrierchain: '#c06be0',
    helperbell: '#e8f0ff',
  },
  firefly: '#d9ff7a',
  pollen: '#fff3c4',

  /** Old stones: the rock, moss, and the sign in it, asleep and awake. */
  waystone: {
    rock: ['#c3c8d8', '#a0a6ba', '#d2d6e2'],
    moss: '#7fa85a',
    asleep: '#767c92',
    awake: '#8ff5e0',
    glow: '#4fd1b5',
    sparks: ['#8ff5e0', '#d6fff5'],
  },

  hearts: ['#ff3d68', '#ff9ec7'],
  soul: '#8fe8ff',
  shockwave: ['#a6c8ff', '#ffffff'],
  bossFalls: ['#ffd257', '#ff8bd8', '#ffffff'],
  warning: '#ff3833',

  chart: {
    paper: '#f6e7c4',
    fold: '#e6cf9f',
    land: '#a5c95a',
    trail: '#b27a45',
    cross: '#e2503c',
    ink: '#6b4a34',
    sea: '#8fd0cc',
    shallow: '#f2fffb',
    sand: '#f3dca4',
    stone: '#b9b2a4',
    tree: '#5f9a45',
    treeShade: '#4a7c3c',
    autumnTree: ['#e0913f', '#b8692c'],
    oakTree: ['#3f7a34', '#2c5a28'],
    willowTree: ['#bcd873', '#8fae4a'],
    snowTree: ['#a9c6dc', '#7fa3c0'],
    starTree: ['#8a6cf0', '#5d45b0'],
    blossomTree: ['#ff9ec4', '#d9729c'],
    sapling: '#d3ec8a',
    rocks: {
      stone: '#8d8f98',
      ore: '#e0804a',
      tin: '#d8cba6',
      iron: '#7f93c4',
      gold: '#f2b92c',
      crystal: '#7fd3f7',
      star: '#a98bff',
    },
    wall: '#7a4d30',
    fog: ['#f7f6f4', '#e3e8ee', '#c3cedb'],
    regions: {
      vale: '#a5c95a',
      pines: '#86b562',
      meadows: '#bcd467',
      woods: '#dcb255',
      highlands: '#b4b98c',
      golden: '#ecc873',
      frost: '#eef3f8',
      blossom: '#b9d98a',
      giants: '#5f9358',
      heath: '#b79ac6',
      lakes: '#8fcaa4',
      downs: '#e3d272',
      crags: '#a3a6a8',
      dunes: '#f2dc9c',
      glacier: '#cfe6f7',
      petals: '#eab6cd',
    },
  },
  dark: '#2b2036',
  thorns: ['#4a3350', '#5d3f55', '#c98ba0'],
  lighthouse: {
    wall: '#f6ecd9',
    stripe: '#d8553f',
    roof: '#a63d33',
    glass: '#ffe08a',
    unlit: '#8fa3b8',
    rail: '#6d4a35',
  },
  regions: {
    vale: { grass: ['#86bb58', '#65a04e'], dry: '#bdc25e' },
    pines: { grass: ['#66a058', '#4f8a54'], dry: '#8fae55' },
    meadows: { grass: ['#9fc95c', '#80b552'], dry: '#d3cd62' },
    woods: { grass: ['#b9b04c', '#a3a348'], dry: '#d9a04c' },
    highlands: { grass: ['#94a873', '#829a6c'], dry: '#b3ad7c' },
    golden: { grass: ['#ecd08a', '#dfbf70'], dry: '#a9b85a' },
    frost: { grass: ['#e2ecff', '#c3d5f5'], dry: '#aec6ea' },
    blossom: { grass: ['#a9d67c', '#8fc46c'], dry: '#f0b9cc' },
    giants: { grass: ['#4c8a50', '#3b7448'], dry: '#6f9148' },
    heath: { grass: ['#a98bb8', '#8b9a72'], dry: '#c39ac4' },
    lakes: { grass: ['#7cc08d', '#5ea87c'], dry: '#a8c874' },
    downs: { grass: ['#d3c65c', '#b3bb55'], dry: '#e6c766' },
    crags: { grass: ['#8b9684', '#737f76'], dry: '#a39c86' },
    dunes: { grass: ['#f2dca0', '#e6c884'], dry: '#d9b26a' },
    glacier: { grass: ['#c9e4fb', '#a9cdf0'], dry: '#e8f3ff' },
    petals: { grass: ['#e6a9c6', '#b9cf86'], dry: '#f7c9da' },
  },
  /** Rain, the rings that it makes, and lightning. */
  storm: { rain: '#c4d6f2', flash: '#dfe8ff', bolt: '#f4f7ff' },
  /** What the trader brings: sails, the awning of the stall, and cushions. */
  trader: {
    sails: { cloth: '#ffe7ad', stripe: '#2f9c95' },
    hull: '#2f7f86',
    awning: ['#fff1d6', '#2f9c95'],
    counter: '#c98b4c',
    cloth: '#d8553f',
  },
  /** The trading village: paving, lamps, cloth and flowers. */
  village: {
    paving: ['#cfc3b4', '#bfb1a3', '#dcd1c2', '#b0a297'],
    kerb: '#9a8d86',
    iron: '#4a4458',
    /** Glass that lights up in the evening. No other part has exactly this color. */
    glass: '#ffe9b3',
    bunting: ['#e2503c', '#ffd34d', '#5fa8d8', '#8fcf4a', '#ff9ec7'],
    laundry: ['#fff6e6', '#7fb9e0', '#ffb3a0'],
    awning: ['#fff1d6', '#e06a8c'],
    basin: ['#c9c6cf', '#b3b0bd', '#dbd8df'],
    hive: ['#f0c65a', '#d9a53c'],
    hen: ['#fff4e2', '#d98a4a', '#8a5a3c'],
    beak: '#ff9a2e',
    comb: '#e2402f',
    statue: ['#ffcf4a', '#e0a02c'],
  },
  /** A buried treasure: paint on the ground, and the hole. */
  cross: '#e2402f',
  hole: ['#4a3322', '#8a6540', '#a57c50'],
  /** Beaches that differ from the ones at home. */
  sands: { golden: '#f9e2a2', frost: '#c9d3dd', blossom: '#f8e3cf' },
  /** Leaves that take the place of green. */
  foliage: { snow: '#e9f2fb', blossomRound: '#ffa9cb', blossomBlock: '#ff97bd', star: '#7f63e6' },
  oak: { trunk: ['#7a5535', '#69472b'], leaves: ['#4f8436', '#5f9640', '#73a84a'] },
  willow: { trunk: ['#94805f', '#83704f'], leaves: ['#93b551', '#a4c65f', '#b4d36d'] },
  palm: { trunk: ['#a8794a', '#8f6238'], leaf: ['#7fb53f', '#5f9a34'], nut: '#6b3f2a' },
  /** The seven oldest trees: bark from its grooves to its ridges, and leaves from the shade to the sun. */
  elders: {
    moss: ['#6f9a3c', '#8fb84c'],
    shelf: ['#f0d3a2', '#d98a4a'],
    heart: ['#5a2c1c', '#e8862e', '#ffcf5e', '#fff2b8'],
    wood: { bark: ['#5f3a29', '#8a5838', '#a87349'], leaves: ['#3f7f35', '#57993f', '#7dbb4c', '#a3d25c'] },
    oak: { bark: ['#4d3324', '#755036', '#94694a'], leaves: ['#3c6f35', '#4f8436', '#6da145', '#93c056'] },
    willow: { bark: ['#6c5c46', '#94805f', '#b3a079'], leaves: ['#7fa146', '#9dbf58', '#b9d870', '#d8ec92'] },
    amberwood: {
      bark: ['#8d7768', '#cdb8a2', '#efe0cb'],
      leaves: ['#c4551f', '#e67a26', '#ffa52e', '#ffcb52'],
    },
    blossom: {
      bark: ['#5c3742', '#8a5560', '#ad7480'],
      leaves: ['#d76a98', '#f089b2', '#ffaacb', '#ffd0e2'],
    },
    frostpine: {
      bark: ['#3d4a63', '#5a6b86', '#7d90ab'],
      leaves: ['#4f7f92', '#7fb0c4', '#c5e0ee', '#f4faff'],
    },
    starwood: {
      bark: ['#2b2450', '#453a78', '#6454a0'],
      leaves: ['#4a35a8', '#6b50d6', '#8d73f0', '#b9a4ff'],
    },
  },
  /** What a tree hides. */
  finds: {
    comb: ['#f2b53c', '#e29a2c', '#ffce62'],
    honey: '#ffb52e',
    bee: { body: '#ffc83a', stripe: '#4a2f2a', wing: '#f4fbff' },
    twigs: ['#9a7048', '#7d5836', '#b58a5a'],
    eggs: ['#9fdbe0', '#f6ecd6', '#8fcbd6'],
    hollow: ['#3a2026', '#8a5838', '#a87349'],
  },
  /** A plain crust outside with a seam that glitters, and a pale edge around what grows in it. */
  geodes: {
    geode: {
      crust: ['#8d8078', '#a3958b', '#776b66'],
      seam: ['#5a35a8', '#9a6cf0', '#dcc6ff'],
      band: ['#f2e6d4', '#cfae95'],
    },
    farstone: {
      crust: ['#b0926f', '#cbb08a', '#927659'],
      seam: ['#1d7f92', '#45c4cf', '#b9f4f0'],
      band: ['#fff3da', '#e2b98a'],
    },
    starstone: {
      crust: ['#453f66', '#5f5788', '#332e50'],
      seam: ['#e0942c', '#ffce5a', '#fff2b4'],
      band: ['#d9d2f4', '#8f84c0'],
    },
  },
  /** Deep, middle and light. */
  minerals: {
    rosequartz: ['#c9446f', '#f58aa8', '#ffd1da'],
    citrine: ['#c98212', '#ffc93e', '#fff2a8'],
    malachite: ['#0f6b4e', '#2ba873', '#8fe6b6'],
    bluelace: ['#4a78c2', '#9cc4f0', '#eef7ff'],
    smokequartz: ['#4c3a38', '#8c6f66', '#d0b9ab'],
    garnet: ['#7d1226', '#cc273f', '#ff8084'],
    tidecrystal: ['#1d7f92', '#45c4cf', '#b9f4f0'],
    suncrystal: ['#c04a1c', '#ff9a34', '#ffe08a'],
    icerose: ['#4f9fd6', '#a9def8', '#ffffff'],
    petalstone: ['#cf4f88', '#ff94be', '#ffe2ee'],
    nightbloom: ['#3b2390', '#7a52e0', '#d9b8ff'],
    stardust: ['#28225c', '#5a6ae0', '#ffe9a0'],
  },
  /** What lay forgotten in hollow trunks. */
  curios: {
    brass: ['#e9b84a', '#b07c2a', '#ffe09a'],
    silver: ['#c9d3e2', '#8d9ab4', '#f2f7ff'],
    face: '#fff6e0',
    needle: ['#d9452f', '#4a5a8c'],
    horse: ['#c98a4e', '#9a6233', '#e8b67a'],
    mane: '#6a4128',
    saddle: '#c23b4e',
    leather: '#7d4630',
    ribbon: '#4f9fd6',
  },
  syrup: { main: '#d9701f', light: '#f0942e', glass: '#d9ecec', cork: '#c89a62', label: '#fff1d6' },
  /** A soft pink light, and the cloth behind the crystals. */
  mushroomLamp: { stem: '#fff1dc', cap: '#ff8f6b', spots: '#ffe9b8' },
  caseCloth: ['#3a2f5c', '#5a4a86'],
  honeyPot: { clay: ['#c9764a', '#9f5636'], honey: '#ffb52e', light: '#ffd66b' },
  snowflake: '#ffffff',
  fallingPetal: '#ffc2dc',
  islet: { grass: ['#8dbb5e', '#76a656'], dry: '#c6bd6a', sand: '#f3dca4' },
  wind: '#fff8ea',
  brig: { hull: '#7b3f63', stripe: '#8a5bd0' },
  sail: { cloth: '#fff1d6', stripe: '#e2603f', rope: '#e3c58c' },
  homeLand: { grass: ['#86bb58', '#65a04e'], dry: '#bdc25e', sand: '#f3dca4' },
  homeSea: { shallow: '#5fd0cf', deep: '#2f8fb8', foam: '#f2fffb' },
  river: {
    shallow: '#7fdcd2',
    deep: '#3fa3c0',
    foam: '#f2fffb',
    bank: ['#b98f5e', '#8a6a4a'],
    lily: ['#5fae4a', '#79c257'],
    blossom: '#ffc2dc',
  },
  /** The halls below, by kind. */
  halls,
  /** What is the same in all of them. */
  hallBars: ['#4a4d5e', '#646a80'],
  powder: { staves: ['#b0703f', '#8a5230'], band: '#5d5a6b', cloth: '#d6402f', fuse: '#e3c58c' },
  barrelWood: ['#b0603c', '#8f4a30', '#8d93a0'],
  crateWood: ['#a85a3a', '#c07a4c', '#9aa0ac'],
  hallBones: ['#efe6d2', '#d8ccb4'],
  /** Light that falls in from above ground, and the way on. */
  /** Nobody knows how deep it is. */
  hallWater: '#1f5a66',
  /** What gives light in the Hollow Roots, its flowers, and the books that somebody left there. */
  hollowRoots: {
    glow: '#fff2b8',
    glowDeep: '#ffb648',
    heart: '#ffd27a',
    heartDeep: '#ff8458',
    fungus: '#c8ffd0',
    fungusDeep: '#4fd6a0',
    moss: '#5f9a5e',
    leaf: '#3f9468',
    petal: '#ffe9f6',
    petalDeep: '#c58be8',
    thorny: '#5b4060',
    thornTip: '#d9c6ae',
    below: '#173a33',
    vein: '#4a3844',
    books: ['#8f4b5f', '#4d6fa3', '#b98a3f', '#5d7f52', '#6e5590', '#c9b48c'],
    book: '#6e4a9a',
    page: '#fff3d6',
    line: '#9a7bc4',
  },
  sunkenChapel: {
    /** Every sign of a song has a light color and a deep one. */
    signs: {
      sun: ['#ffe08a', '#f09a2c'],
      moon: ['#e6f0ff', '#6f9ae8'],
      star: ['#ffc2ee', '#c04fb4'],
      drop: ['#b6ffe6', '#1fa88e'],
    },
    tide: ['#a8f0ff', '#2a86b8'],
    alarm: ['#ffe9b8', '#d98a2e'],
    /** Panes that only look nice. */
    panes: ['#2f5fc4', '#3f8fe0', '#6a4fc0', '#58c4e8', '#b04a9c', '#f0b650'],
    lead: '#141a33',
    pale: '#a9bfe0',
    deep: '#3a4a6c',
    candle: '#fff1d8',
    bronze: ['#e0a04a', '#a8642c'],
    copper: ['#5fb8a8', '#2f7a78'],
    brass: ['#ffcf5e', '#c4802c'],
    frame: ['#4c4560', '#6b6284'],
    wood: ['#7a5148', '#9a6a55'],
    wet: ['#3f5a7c', '#2b4264'],
    water: ['#0f3f5e', '#2f8fb0', '#d2f6ff'],
    moon: '#a9ccff',
    drum: ['#b0455e', '#f2e2c0', '#e0a04a'],
  },
  amberVaults: {
    /** From what light falls through to what lies deep inside. */
    honey: ['#ffdc8f', '#f7a325', '#b5560f', '#5e2410'],
    gold: ['#ffd257', '#c4832a'],
    wood: ['#54303a', '#754648'],
    /** Stones that are polished, and the dark between shelves. */
    pale: '#e9cfae',
    ink: '#2b1822',
    /** Sunlight in a hall, and how it starts at its middle. */
    beam: ['#ffb53a', '#fff6d2'],
    /** A crystal that no light fell on yet. */
    asleep: '#9a72d8',
    beetle: ['#1d8a86', '#37c29a', '#0f3b4c'],
    jewels: ['#e2574c', '#4aa8d8', '#62bd78', '#a873dc', '#fff0d8'],
    books: ['#8f3f46', '#3f6f8f', '#a8762e', '#4f7a5c', '#70508a', '#d9c199'],
    vases: ['#3f8f96', '#c9583f', '#e6d3b0', '#5f4a8a'],
    blanket: ['#b84a44', '#f0dcb0', '#3f6f8f'],
    mirror: ['#fff1cf', '#e3b377', '#9a6a5c'],
  },
  daylightBelow: '#ffd9a0',
  wayOn: '#ffd257',
} as const;

/** The light of one part of the day. The game glides from one look to the next. */
export interface Look {
  sky: string;
  /** High up, which only shows from the ground. */
  zenith: string;
  sun: string;
  sunPower: number;
  /** Where the sun stands. */
  angle: readonly [number, number, number];
  up: string;
  down: string;
  fill: number;
  rim: string;
  rimPower: number;
  /** Colors the water. */
  sea: string;
  /** How strongly lamps glow. */
  glow: number;
}
/** Below the ground the light comes from above, a little warmer than the dark around it. */
function hallLooks<Id extends string>(
  halls: Record<Id, { dark: string; sun: string; up: string; down: string; rim: string }>,
): Record<`below-${Id}`, Look> {
  const entries = Object.entries(halls) as [Id, (typeof halls)[Id]][];
  return Object.fromEntries(
    entries.map(([id, { dark, ...light }]) => [
      `below-${id}`,
      {
        ...{ ...light, sky: dark, zenith: dark, sea: dark },
        ...{ sunPower: 2.5, angle: [-0.55, 1, -0.42], fill: 1.9, rimPower: 1, glow: 1 },
      },
    ]),
  ) as unknown as Record<`below-${Id}`, Look>;
}
export const looks = {
  /** Where only flowers give light. */
  'below-grove': {
    ...{ sky: '#0c1a1c', zenith: '#0c1a1c', sea: '#0c1a1c' },
    ...{ sun: '#8fc0c8', sunPower: 0.7, angle: [-0.55, 1, -0.42] },
    ...{ up: '#5f8a90', down: '#2c3a34', fill: 0.95, rim: '#7ad0c0', rimPower: 0.9, glow: 1 },
  },
  day: {
    sky: '#9fe0ea',
    zenith: '#3f9fd8',
    sun: '#ffe9c0',
    sunPower: 2.5,
    angle: [0.5, 1, -0.28],
    up: '#dff0ff',
    down: '#a58f63',
    fill: 1.55,
    rim: '#9fc4ff',
    rimPower: 0.5,
    sea: '#ffffff',
    glow: 0.3,
  },
  dawn: {
    sky: '#f7d3b0',
    zenith: '#7fb0d8',
    sun: '#ffd9a0',
    sunPower: 2.6,
    angle: [-0.62, 0.8, -0.35],
    up: '#ffe6d8',
    down: '#9a7f66',
    fill: 1.5,
    rim: '#ffd0a8',
    rimPower: 0.6,
    sea: '#ffeede',
    glow: 0.4,
  },
  dusk: {
    sky: '#f2a987',
    zenith: '#6f62b0',
    sun: '#ffb070',
    sunPower: 2.9,
    angle: [0.72, 0.72, -0.42],
    up: '#cbb2f2',
    down: '#8c5f62',
    fill: 1.45,
    rim: '#ff9ec4',
    rimPower: 0.8,
    sea: '#f0b3a8',
    glow: 0.75,
  },
  night: {
    sky: '#27336e',
    zenith: '#0f163f',
    sun: '#93b4ff',
    sunPower: 1.45,
    angle: [0.4, 1, 0.1],
    up: '#6d82e0',
    down: '#40407c',
    fill: 1.45,
    rim: '#8fb2ff',
    rimPower: 0.9,
    sea: '#5b6cb8',
    glow: 1,
  },
  storm: {
    sky: '#414c6b',
    zenith: '#28304e',
    sun: '#a4b6dc',
    sunPower: 0.6,
    angle: [0.4, 1, 0.1],
    up: '#7f93cc',
    down: '#4a4862',
    fill: 1.2,
    rim: '#90a8dc',
    rimPower: 0.45,
    sea: '#66799f',
    glow: 0.95,
  },
  ...hallLooks({
    cellar: { dark: '#1d1529', sun: '#ffdebc', up: '#b3a6d5', down: '#6e5861', rim: '#ff9a6a' },
    roots: { dark: '#14202a', sun: '#ffeccb', up: '#a9b4de', down: '#5c4a68', rim: '#7fe0b0' },
    chapel: { dark: '#101a33', sun: '#ebecec', up: '#aab5e1', down: '#5b5b74', rim: '#7fd0ff' },
    amber: { dark: '#2a1712', sun: '#ffe2b7', up: '#ceb3b9', down: '#7e5e53', rim: '#ffb04a' },
    iron: { dark: '#17131f', sun: '#ffdac1', up: '#a6a4c9', down: '#63525e', rim: '#ff6a4a' },
    sand: { dark: '#2b1c1c', sun: '#ffecc7', up: '#d2bec1', down: '#836b5c', rim: '#6fe6d2' },
    petal: { dark: '#2a1426', sun: '#ffe4df', up: '#ceb0d6', down: '#7e5b6c', rim: '#ff9ac8' },
    ice: { dark: '#0f2140', sun: '#f4f3ec', up: '#b0c1e8', down: '#616b88', rim: '#9be8ff' },
    storm: { dark: '#150f30', sun: '#efddec', up: '#ac9edf', down: '#5c4d74', rim: '#ffdf8a' },
  }),
} as const satisfies Record<string, Look>;
export type LookId = keyof typeof looks;
/** Part of the day (0 to 1) and its look. */
export const HOURS: readonly (readonly [number, LookId])[] = [
  [0, 'dawn'],
  [0.09, 'day'],
  [0.42, 'day'],
  [0.56, 'dusk'],
  [0.66, 'dusk'],
  [0.76, 'night'],
  [0.9, 'night'],
  [1, 'dawn'],
];
