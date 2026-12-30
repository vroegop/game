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
  thatch: ['#d8643f', '#c65436'],
  thatchEdge: '#8f3b28',
  stone: ['#8f95aa', '#7f859b', '#9da3b6'],
  dust: ['#fff6e2', '#efe0c0'],
  smoke: ['#d8d2c8', '#efeae0'],
  earth: ['#4d3b2c', '#6d543a'],
  bones: ['#f3ead8', '#cfc4b0'],
  rock: {
    stone: ['#8d8f98', '#b8bac2'],
    ore: ['#e0804a', '#8d8f98', '#ffb37c'],
    iron: ['#8790ad', '#dfe8ff', '#a9b0d0'],
  },
  oreSpark: { stone: '#ffffff', ore: '#ffa860', iron: '#bcd2ff' },

  stick: '#8a5a33',
  binding: '#e3c58c',
  flintTint: '#b9c2d6',
  ironTint: '#e8f0ff',
  ironBarTint: '#c9d6ea',
  flintGoodTint: '#9aa4bd',
  copperTint: [2.9, 1.08, 0.42],
  ironRockTint: [1.5, 1.5, 1.75],
  ironNuggetTint: [2.1, 2.2, 2.4],
  blade: { copper: ['#f59a5c', '#c9683a'], iron: ['#e4eefb', '#a9bbd6'] },
  hilt: '#f4b93c',
  grip: '#6b3f2a',

  fish: { back: '#5b8fb0', belly: '#cfe3ea', fin: '#3f6f92', eye: '#1d1238' },
  grilled: { back: '#b8672f', belly: '#d98f4a', fin: '#8a4a22', eye: '#1d1238', stripe: '#6b3a1d' },

  seedShell: '#8a5a33',
  sprout: '#8fcf4a',
  sproutLeaves: ['#9ddb52', '#7fc43f'],
  stem: '#6fae3a',
  petals: ['#ffffff', '#ff9ec7', '#ffd34d', '#b79cff'],
  flowerHeart: '#ffd34d',
  flowerHeartOnYellow: '#e2803a',
  toadstool: { stem: '#fbeed6', cap: '#e2503c' },

  fire: '#ff9440',
  furnace: '#ff7a2b',
  lamp: '#ffab4a',
  pointLight: '#ffa552',
  flames: ['#ff7a2b', '#ffd257'],
  embers: ['#ffb04a', '#ff7a2b'],
  furnaceSparks: ['#ffb04a', '#ffe08a'],
  forge: ['#ffd257', '#ff8f3f', '#fff2c0'],
  armor: ['#dfe8ff', '#ffffff'],
  firefly: '#d9ff7a',
  pollen: '#fff3c4',

  portalHome: ['#b44cff', '#ff8bd8'],
  portalHomeSparks: ['#d79bff', '#ff9be0'],
  portalOpens: ['#c77bff', '#ff8bd8', '#ffffff'],
  portalWild: ['#19b98a', '#a8ffd6'],
  portalWildGlow: '#4fd1a5',
  portalWildSpark: '#8ff0c4',
  wildFireflies: ['#ff9a5e', '#ffcf7a', '#c79bff'],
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
    sapling: '#d3ec8a',
    rocks: { stone: '#8d8f98', ore: '#e0804a', iron: '#7f93c4' },
    wall: '#7a4d30',
    fog: ['#f7f6f4', '#e3e8ee', '#c3cedb'],
    roof: '#d8643f',
    regions: {
      vale: '#a5c95a',
      pines: '#86b562',
      meadows: '#bcd467',
      woods: '#dcb255',
      highlands: '#b4b98c',
    },
  },
  lighthouse: { wall: '#f6ecd9', stripe: '#d8553f', roof: '#a63d33', glass: '#ffe08a', rail: '#6d4a35' },
  regions: {
    vale: { grass: ['#8fbe52', '#79a84a'], dry: '#bcc25c' },
    pines: { grass: ['#6fa552', '#5a9150'], dry: '#8fae55' },
    meadows: { grass: ['#a8cb55', '#90b94c'], dry: '#d3cd62' },
    woods: { grass: ['#b9b04c', '#a3a348'], dry: '#d9a04c' },
    highlands: { grass: ['#94a873', '#829a6c'], dry: '#b3ad7c' },
  },
  islet: { grass: ['#8dbb5e', '#76a656'], dry: '#c6bd6a', sand: '#f3dca4' },
  sail: { cloth: '#fff1d6', stripe: '#e2603f', rope: '#e3c58c' },
  homeLand: { grass: ['#8fbe52', '#79a84a'], dry: '#bcc25c', sand: '#f3dca4' },
  homeSea: { shallow: '#5fd0cf', deep: '#2f8fb8', foam: '#f2fffb' },
  river: {
    shallow: '#7fdcd2',
    deep: '#3fa3c0',
    foam: '#f2fffb',
    bank: ['#b98f5e', '#8a6a4a'],
    lily: ['#5fae4a', '#79c257'],
    blossom: '#ffc2dc',
  },
  wildLand: { grass: ['#7d9a68', '#64856a'], dry: '#9a9a6a', sand: '#a08a72' },
  wildSea: { shallow: '#5a6bb0', deep: '#33407e', foam: '#c9c4f0' },
} as const;

/** The light of one part of the day. The game glides from one look to the next. */
export interface Look {
  sky: string;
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
export const looks = {
  day: {
    sky: '#9fe0ea',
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
    sky: '#33407e',
    sun: '#a3bcff',
    sunPower: 1.7,
    angle: [0.4, 1, 0.1],
    up: '#7f8ee2',
    down: '#4d4378',
    fill: 1.5,
    rim: '#8fb2ff',
    rimPower: 0.9,
    sea: '#5b6cb8',
    glow: 1,
  },
  wild: {
    sky: '#4a3a78',
    sun: '#ffb98c',
    sunPower: 2.7,
    angle: [-0.7, 0.62, -0.6],
    up: '#b3a6f5',
    down: '#6a5578',
    fill: 2.1,
    rim: '#ff7fb0',
    rimPower: 1,
    sea: '#8a78c8',
    glow: 1,
  },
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
