import type { PictureId } from '../assets/pictures';
import {
  clientInfo,
  ALL_STARS,
  BOOK_STAGES,
  bookPage,
  CAPE_STARS,
  GREAT_CAPES,
  MASTERS,
  type BookPageId,
  BUTTONS_FROM,
  CALM_UNTIL,
  captainInfo,
  CHAPTERS,
  entries,
  GOODS,
  GRADE,
  HARVEST,
  seedOf,
  pieceInfo,
  worksAs,
  ISLETS,
  captainOf,
  dungeonInfo,
  isDungeon,
  isleInfo,
  rankOf,
  SCOUT,
  isIslet,
  outerName,
  LANDMARKS,
  REPAIRS,
  REGIONS,
  VILLAGE,
  VILLAGE_STEPS,
  WAYSTONES,
  ENERGY,
  mealInfo,
  PERKS,
  regionInfo,
  SKILLS,
  TIERS,
  UNLOCKS,
  unlocksOf,
  BAITS,
  BOND,
  KEEPER,
  livesIn,
  livestockInfo,
  type LivestockId,
  type QuarryId,
  fishInfo,
  boatInfo,
  isLegend,
  RARITIES,
  FAVORS,
  FIRE_IDS,
  GREAT_FIRE,
  GREAT_FIRES,
  HARBOR,
  folkInfo,
  itemInfo,
  itemOf,
  layerInfo,
  TRADER,
  type BoatId,
  BONE_IDS,
  BONES,
  CURIOS,
  ELDERS,
  FIND_LEVELS,
  MINERAL_IDS,
  MINERALS,
  WOOD_IDS,
  type TreeFindId,
  type WareId,
  type Goods,
  type LooseId,
  type SkillId,
  type SurpriseId,
  type Loot,
  type Tier,
  helperInfo,
  WAYS,
} from '../core/data';
import { nameOfCopy } from '../core/rules/items';
import type { Emitter } from '../core/events';
import type { GameEvents, HintId } from '../core/gameEvents';
import { CHOICES, FIGHT_TIPS, HALL_TIPS, PUZZLE_ASKS, PUZZLE_HINTS, SOLVED_AGAIN } from './dungeonWords';
import { isGreat } from '../core/dungeon/plan';
import { siteName } from '../core/home/crew';
import type { WhyStays } from '../core/home/livestock';
import type { SoundId, WhyNoHunt } from '../core/home/stalk';
import { regionAt } from '../core/home/layout';
import { landAt, outerAt } from '../core/home/sea';
import { isRestored } from '../core/home/plants';
import { angleDelta, clamp, distance, headingTo, type Vec2 } from '../core/math';
import { mealGives } from '../core/rules/energy';
import { capeName } from '../core/rules/mastery';
import { levelOf } from '../core/rules/skills';
import { dangerOf } from '../core/rules/rooms';
import { audio, type SoundCue } from '../platform/audio';
import { haptic, type HapticCue } from '../platform/haptics';
import {
  capePicture,
  captainName,
  dungeonPicture,
  FIRE_PICTURES,
  itemPicture,
  landmarkPicture,
  lootWords,
  sitePicture,
  statuePicture,
  toolPicture,
  trophyPicture,
  nameOf,
} from './names';
import { entryWords, EXHIBIT_NAMES, PAGE_PICTURES } from './book';
import { finerBy } from './gear';
import { cheer, clearBanner, got, note, say } from './messages';
import { BOW_SAYS } from './circles';
import { useGame } from './store';
import { unlockName, unlockPicture } from './unlocks';

/** The voices of the animals at home. */
const CALLS = { hen: 'cluck', sheep: 'baa', cow: 'moo' } as const satisfies Record<LivestockId, SoundCue>;
const FIRST_GIFTS: Record<LivestockId, readonly [string, string]> = {
  hen: ['Your first eggs', 'For omelettes and cake. Full hens lay more, also while you are away'],
  sheep: ['Your first wool', 'The loom makes cloth of it. It grows back while they eat'],
  cow: ['Milk from your own cow', 'She has more soon, as long as there is food in the trough'],
};
/** What the player hears and feels. Most events need no more than this. */
const CUES: Partial<Record<keyof GameEvents, readonly [SoundCue, HapticCue?]>> = {
  treeHit: ['chop', 'light'],
  treeFalls: ['creak'],
  treeDown: ['crash', 'heavy'],
  rockHit: ['rock', 'light'],
  loadBreaks: ['crack', 'medium'],
  rockBreaks: ['crumble', 'heavy'],
  treeShakes: ['groan', 'light'],
  pieceCracks: ['split', 'medium'],
  knackTapped: ['perfect', 'medium'],
  kegLit: ['fuse', 'light'],
  kegBursts: ['boom', 'heavy'],
  geodeFell: ['glint', 'success'],
  elderFound: ['spirit', 'success'],
  elderHit: ['hew', 'light'],
  heartwoodCut: ['level', 'heavy'],
  bonesSeen: ['horn', 'success'],
  boneDug: ['dig', 'light'],
  boneFound: ['crumble', 'success'],
  hint: ['no'],
  refused: ['no', 'medium'],
  forgeBlow: ['forge', 'medium'],
  metalLaid: ['fire', 'light'],
  itemWorn: ['snap', 'medium'],
  itemTakenOff: ['back', 'light'],
  itemSold: ['coin', 'light'],
  goodsSold: ['coin', 'light'],
  coinsSpent: ['coin', 'light'],
  nailsMade: ['snap', 'light'],
  arrowsMade: ['snap', 'light'],
  runesMade: ['snap', 'light'],
  needleMade: ['level', 'success'],
  practised: ['chop', 'light'],
  weaponDrawn: ['snap', 'light'],
  shot: ['snap', 'light'],
  casting: ['magic', 'light'],
  spellChosen: ['tap', 'light'],
  quiverEmpty: ['no'],
  arrowsFound: ['part', 'light'],
  jobTaken: ['back', 'light'],
  stationGrown: ['level', 'success'],
  anvilGrown: ['level', 'success'],
  barsSaved: ['gem', 'light'],
  orderDone: ['coin', 'success'],
  barMore: ['gem', 'light'],
  gemsSpent: ['gem', 'light'],
  ghostMoved: ['snap', 'light'],
  pieceMoved: ['build', 'light'],
  pieceTaken: ['crumble', 'light'],
  storageGrown: ['level', 'success'],
  seedPlanted: ['build', 'light'],
  housePlanned: ['snap', 'light'],
  dungeonCleared: ['crumble', 'success'],
  dungeonMarked: ['spirit', 'light'],
  waystoneFound: ['portal', 'success'],
  movedQuickly: ['portal', 'medium'],
  crateBroken: ['crash', 'light'],
  coinPicked: ['coin', 'light'],
  floatLands: ['plop'],
  fishBites: ['plop', 'light'],
  floatSinks: ['splash', 'heavy'],
  fishGone: ['no'],
  fishFights: ['splash', 'heavy'],
  potEmptied: ['plop', 'success'],
  fishCaught: ['splash', 'success'],
  gemsFished: ['gem', 'success'],
  cookingStarted: ['fire'],
  campfireLit: ['fire', 'success'],
  dockFed: ['thud', 'light'],
  boatBuilt: ['build', 'medium'],
  boatFetched: ['plop', 'light'],
  boatUpgraded: ['build', 'success'],
  boatMended: ['build', 'medium'],
  harborGrown: ['crash', 'success'],
  repairFed: ['thud', 'light'],
  fireFed: ['thud', 'light'],
  favorDone: ['perfect', 'success'],
  boarded: ['splash', 'light'],
  sailSet: ['snap', 'light'],
  landed: ['thud', 'light'],
  tilled: ['dig', 'light'],
  sown: ['snap', 'light'],
  watered: ['sprinkle', 'light'],
  harvested: ['pluck', 'light'],
  wildPicked: ['pluck', 'light'],
  cowMoos: ['moo'],
  ropeThrown: ['lasso', 'light'],
  cowRoped: ['snap', 'medium'],
  ropeSlips: ['back', 'light'],
  cowBumped: ['moo', 'light'],
  henFlees: ['flap', 'light'],
  henStumbles: ['cluck'],
  henClose: ['notice', 'light'],
  henHops: ['flap', 'medium'],
  henSlips: ['flap', 'heavy'],
  henCaught: ['perfect', 'success'],
  henDown: ['cluck', 'light'],
  henEscapes: ['flap', 'medium'],
  sheepWalk: ['baa', 'light'],
  sheepScared: ['baa', 'medium'],
  animalCaught: ['perfect', 'success'],
  catchRefused: ['no', 'medium'],
  cowStays: ['no', 'medium'],
  cowMilking: ['squirt', 'light'],
  cowMilked: ['perfect', 'success'],
  huntStarts: ['hunt', 'medium'],
  huntRefused: ['no', 'light'],
  huntEnds: ['back'],
  huntDraws: ['pull', 'light'],
  bowSteady: ['snap', 'light'],
  bowLowered: ['back'],
  arrowLoosed: ['loose', 'medium'],
  twigSnaps: ['twig', 'heavy'],
  preyLooks: ['notice', 'medium'],
  huntNoticed: ['bark', 'heavy'],
  preyFell: ['perfect', 'success'],
  preyGone: ['thud'],
  animalTaken: ['thud', 'medium'],
  arrowMissed: ['thud', 'light'],
  whiteStagBows: ['spirit', 'success'],
  whiteStagLeaves: ['spirit'],
  cooked: ['perfect', 'light'],
  ate: ['eat', 'light'],
  fellAsleep: ['lullaby'],
  morning: ['morning', 'light'],
  questDone: ['perfect', 'light'],
  levelUp: ['level', 'success'],
  boostTaken: ['level'],
  foeRises: ['crumble'],
  foeWarns: ['warn'],
  gemPicked: ['gem', 'light'],
  partPicked: ['part', 'medium'],
  foeLeaps: ['leap'],
  foeBlinks: ['magic'],
  heroHurt: ['hurt', 'heavy'],
  blowGuarded: ['forge', 'medium'],
  crateHit: ['chop', 'light'],
  chestOpened: ['chest', 'success'],
  gemsWashed: ['gem', 'light'],
  dug: ['dig', 'light'],
  capeWorn: ['snap', 'medium'],
  prizeTaken: ['gem', 'success'],
  traded: ['perfect', 'success'],
  giftTaken: ['chest', 'success'],
  minerSent: ['snap', 'light'],
  keeperChosen: ['snap', 'light'],
  helperSent: ['perfect', 'light'],
  helperGave: ['chest', 'success'],
  mineEmptied: ['chest', 'success'],
  mineTippedOut: ['crumble', 'light'],
  lunchPacked: ['perfect', 'light'],
  mineImproved: ['level', 'success'],
  mineProps: ['build', 'medium'],
  wallBlow: ['rock', 'medium'],
  layerOpened: ['crash', 'heavy'],
  stoneSet: ['level', 'success'],
};
const aTool = (gear: WareId, tier: Tier) =>
  `${/^[EI]/.test(TIERS[tier]) ? 'an' : 'a'} ${itemOf(gear, tier)!.name.toLowerCase()}`;
const TRAINING: Partial<Record<SkillId, string>> = {
  woodcutting: 'Other trees teach you',
  mining: 'Other rocks teach you',
};
/** Under what the can says, wherever the player asks about it. */
export const CAN_FILLS = 'It fills by itself at the river, the sea or a well';
export const WATER_HELPS = 'Watered crops ripen twice as fast';
const HINTS: Record<HintId, (about: GameEvents['hint']) => [string, string]> = {
  'needs-axe': () => ['You need something sharp', 'Look for flint by the river'],
  'needs-pickaxe': () => ['You need a pickaxe', 'Flint from the river and two wood make one'],
  'needs-better-pickaxe': ({ tier = 1 }) => [`You need ${aTool('pick', tier)}`, 'Forge one at the anvil'],
  'needs-level': ({ good, needs: { skill, level } = { skill: 'mining', level: 1 } }) => [
    `${good ? GOODS[good].name : 'This'} takes ${SKILLS[skill].name.toLowerCase()} ${level}`,
    `You are level ${levelOf(useGame.getState().game.player.xp[skill]).level}. ${TRAINING[skill] ?? ''}`,
  ],
  'empty-can': () => ['The watering can is empty', CAN_FILLS],
  'needs-better-axe': ({ tier = 1 }) => [`You need ${aTool('axe', tier)}`, 'Forge one at the anvil'],
  'no-seeds': () => {
    const { last, forSeeds } = useGame.getState().game.home.fields;
    const name = GOODS[last].name.toLowerCase();
    return forSeeds
      ? [`No ${name} to plant`, 'Sow seeds, or choose another crop']
      : [`No ${name} seeds left`, `Plant ${name} for more seeds, or look for wild ones`];
  },
};

/** For example "3 minutes" or "4 min 20 s". */
const ORDER_SAID = ['Well, it is something.', 'Nice, but not quite it.', 'Just what I wanted!'] as const;
export function duration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const text = `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
    return minutes % 60 ? `${text} ${minutes % 60} min` : text;
  }
  if (rest) return minutes ? `${minutes} min ${rest} s` : `${rest} seconds`;
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

/** For example "12 wood, 5 stone and 2 copper ore". */
export function listOf(goods: Goods): string {
  return inWords(entries(goods).map(([good, n]) => `${n} ${GOODS[good].name.toLowerCase()}`));
}
export function inWords(all: readonly string[]): string {
  const last = all.at(-1) ?? '';
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${last}` : last;
}

export function skillPicture(skill: SkillId): PictureId {
  const { gear } = useGame.getState().game.player;
  switch (skill) {
    case 'woodcutting':
      return toolPicture('axe', gear.axe);
    case 'mining':
      return toolPicture('pick', gear.pick);
    case 'smelting':
      return 'furnace';
    case 'smithing':
      return 'anvil';
    case 'building':
      return 'hammer';
    case 'farming':
      return toolPicture('hoe', Math.max(2, gear.hoe) as Tier);
    case 'fishing':
      return toolPicture('rod', useGame.getState().game.player.rod);
    case 'hunting':
      return 'stag';
    case 'cooking':
      return 'grilled';
    case 'carrying':
      return 'pack';
    case 'combat':
      return 'shieldLong';
    case 'swords':
      return toolPicture('sword', Math.max(2, gear.sword) as Tier);
    case 'archery':
      return toolPicture('bow', gear.bow);
    case 'magic':
      return toolPicture('staff', gear.staff);
    case 'crafting':
      return 'needle';
  }
}
const HARDER: Partial<Record<SkillId, string>> = {
  archery: 'Your arrows hit 10% harder',
  magic: 'Your spells hit 10% harder',
};
export const percent = (part: number) => `${Math.round(part * 100)}%`;
/** Faster work, more wood and ore, or both. */
export const workText = (faster: number, more: number) =>
  [faster > 0.001 && `${percent(faster)} faster work`, more > 0.001 && `${percent(more)} more wood and ore`]
    .filter(Boolean)
    .join(', ');
export const looseName = (what: LooseId) => (what === 'seed' ? 'Tree seed' : GOODS[what].name);

/** Paces from which the hammer of a helper sounds. */
const HEARS_HAMMER = 9;
/** The new tool, the choice of quests and the level of the smith go first. */
const SKILLS_AFTER_MS = 7500;
/** A new button is told when the name of the chapter is gone. */
const NEWS_AFTER_MS = 4000;
/** The chapter that begins on the second morning, and how long its day number shows before the camera rises. */
const MORNING = 1;
const WORLD_AFTER_MS = 2200;

/** Until the first copper tool, messages that can wait stay away from the next step. */
const isLearning = () => useGame.getState().game.player.quests.learning;
/** Until the first neighbour lives here, news that no one asked for waits for the morning. */
const isCalm = () => useGame.getState().game.player.quests.calm;

/** Events of the simulation in; sound, vibration and messages out. */
export function connectFeedback(events: Emitter<GameEvents>): void {
  for (const type of Object.keys(CUES) as (keyof GameEvents)[]) {
    const [sound, touch] = CUES[type]!;
    events.on(type, () => {
      audio.play(sound);
      if (touch) haptic(touch);
    });
  }
  connectHome(events);
  connectHunt(events);
  connectDungeon(events);
  connectSurprises(events);
  connectGlory(events);
  connectFinds(events);
}

function connectHome(events: Emitter<GameEvents>): void {
  /** Levels of today, for the next morning. */
  const learned = new Map<SkillId, number>();
  // The backpack itself tells how much there is of everything else.
  events.on('gained', ({ what, n }) => {
    if (what === 'seed') got(what, looseName(what), n);
    if (what === 'string')
      proud('string', 'A piece of string', 'With three wood it makes a fishing rod, by the river');
  });
  events.on('pickedUp', () => {
    audio.playPickup();
    haptic('light');
  });
  events.on('tossed', ({ delay }) => window.setTimeout(() => audio.playPickup(), 320 + delay * 1000));
  events.on('refused', ({ good, packFull }) => {
    const { player, home } = useGame.getState().game;
    const { stock } = player;
    if (packFull) {
      const where = stock.hasChest
        ? 'Walk past your chest to empty it'
        : stock.byBoat && stock.holdFree
          ? 'Go on board to put it in the hold'
          : home.isHoused
            ? 'Bring it to a chest, or build one here'
            : 'Build with it. A chest comes after your house';
      return say('Your backpack is full', where, { bad: true, picture: 'pack' });
    }
    const more = stock.nextUpgrade(good) ? 'Make more room at the chest, or use some' : 'Use some first';
    say(`${GOODS[good].name} storage full`, more, { bad: true, picture: good });
  });
  events.on('autoWorkSet', ({ on }) =>
    say(
      on ? 'Automatic work on' : 'Automatic work off',
      on ? 'You chop and mine when you stand still' : 'Tap a tree or rock to work on it',
      { picture: 'axe2' },
    ),
  );
  let knowsVeins = false;
  events.on('rockBreaks', ({ rock }) => {
    // Stars have to fall again, and islets are renewed as a whole.
    if (knowsVeins || rock.whole === 1 || !isRestored(rock)) return;
    knowsVeins = true;
    say('This vein is empty', 'It gets a little back every night', { picture: rock.kind });
  });
  events.on('hint', (about) => say(...HINTS[about.id](about)));
  events.on('nailsMade', ({ n }) => got('nails', 'Nails', n));
  events.on('arrowsFeathered', ({ n }) => got('featherarrow', 'Feathered arrows', n));
  events.on('arrowsMade', ({ n }) => got('arrow', 'Arrows', n));
  events.on('runesMade', ({ n }) => got('rune', 'Runes', n));
  events.on('arrowsFound', ({ n }) => note('arrow', `${n} ${n > 1 ? 'arrows' : 'arrow'} found back`));
  events.on('quiverEmpty', ({ weapon }) =>
    weapon === 'staff'
      ? say('No runes left', 'Make more at the anvil, from stone', { bad: true, picture: 'rune' })
      : say('No arrows left', 'Make more at the anvil, from wood and a bar', { bad: true, picture: 'arrow' }),
  );
  events.on('needleMade', () =>
    say('You have a needle', 'Now you can work cloth, and put metal studs on leather', { picture: 'needle' }),
  );
  events.on('levelUp', ({ skill, level, before }) => {
    const { trip } = useGame.getState().game;
    // Smithing opens what the next quest is about, and the rest is told after the first copper tool.
    if (isCalm() && !(isLearning() && skill === 'smithing')) return void learned.set(skill, level);
    const title = `${SKILLS[skill].name} level ${level}`;
    const opens = unlocksOf(skill).filter((unlock) => unlock.level > before && unlock.level <= level);
    const [first] = opens;
    // It goes up together with the skill of a weapon, which has more to say. New hearts show by themselves.
    if (skill === 'combat' && !first) return;
    if (skill === 'carrying')
      return say(
        title,
        [
          `Your backpack holds ${useGame.getState().game.player.stock.carry} now`,
          ...opens.map(unlockName),
        ].join('. '),
        { picture: first ? unlockPicture(first) : 'pack' },
      );
    if (first) {
      const names = opens.map(unlockName).join(' and ');
      say(title, trip ? `Next time: ${names}` : `Opens: ${names}`, { picture: unlockPicture(first) });
    } else if (trip)
      say(title, HARDER[skill] ?? 'You hit 10% harder', {
        picture: skillPicture(skill),
      });
    else note(skillPicture(skill), title);
  });

  events.on('toolMade', ({ gear, tier }) =>
    proud(
      toolPicture(gear, tier),
      itemOf(gear, tier)!.name,
      gear === 'axe' ? 'Your flint has a handle now' : 'Walk up to a rock and let go',
    ),
  );
  events.on('forged', ({ item, worn, copy }) => {
    const { gives } = itemInfo(item);
    const isMaster = copy.grade === GRADE.master;
    const place = worn ? gives : 'It is in your gear bag. Wear it, store it or sell it';
    const made = isMaster ? `A masterpiece! ${finerBy(copy)}` : finerBy(copy);
    proud(itemPicture(item), nameOfCopy(copy), made || place);
  });
  events.on('orderDone', ({ client, met, coins, isFirst }) => {
    const { name, thanks } = clientInfo(client);
    if (isFirst) proud('orderbook', name, `“${thanks}” ${coins} coins`);
    else say(name, `${ORDER_SAID[met]} ${coins} coins`, { picture: 'coin' });
  });
  events.on('hotBlow', ({ good }) => {
    audio.play(good ? 'ring' : 'clank');
    haptic(good ? 'heavy' : 'light');
  });
  events.on('gearChestOpened', () => useGame.getState().openSheet('gearchest'));
  events.on('rodMade', () =>
    proud('rod', 'Fishing rod', 'Cast where the river ripples, and pull when the float goes under'),
  );
  // From high above nobody can see the float.
  events.on('floatLands', () => useGame.setState({ overview: false }));
  events.on('kitchenOpened', () => useGame.getState().openSheet('kitchen'));
  events.on('fishCaught', ({ fish, size, news, left }) => {
    const { name, rarity } = fishInfo(fish);
    audio.play('perfect');
    if (isLegend(fish)) proud(fish, name, `${size} cm. The only one there is. Hang it on a wall at home`);
    else if (news === 'new') say(name, `${size} cm, the first in your book`, { picture: fish });
    else if (RARITIES[rarity].pulls > 1)
      say(name, `${size} cm. ${news ? 'Your biggest!' : `${RARITIES[rarity].name} catch!`}`, {
        picture: fish,
      });
    else note(fish, news ? `${name}, ${size} cm. Your biggest!` : `${name}, ${size} cm`);
    lastOne(left);
  });
  events.on('baitUsed', ({ bait, left }) => {
    if (!left) note(BAITS[bait].good, `That was your last ${BAITS[bait].name.toLowerCase()}`);
  });
  events.on('gemsFished', ({ n, left }) => {
    say(n > 1 ? 'Two gems!' : 'A gem!', 'On the line instead of a fish', { picture: 'gem' });
    lastOne(left);
  });
  const lastOne = (left: number) => {
    if (!left) note('fish', 'No more fish here today');
  };
  events.on('ate', ({ meal }) => {
    const { perk } = mealInfo(meal);
    const { faster, more } = mealGives(useGame.getState().game.player.energy.boost);
    const also = [perk && PERKS[perk].text, more > 0 && `${percent(more)} more wood and ore`].filter(Boolean);
    say(
      `You work ${percent(faster)} faster`,
      also.length ? `${also.join(', ')}, until you sleep` : 'Until you sleep',
      { picture: meal },
    );
  });
  events.on('cropRipe', ({ bed, crop, last }) => {
    if (!last) return;
    // Who stands in the field sees it.
    if (distance(bed, useGame.getState().game.home.hero.position) < 5) return audio.play('perfect');
    note(crop, `Your ${GOODS[crop].name.toLowerCase()} ${crop === 'wheat' ? 'is' : 'are'} ripe`);
  });
  events.on('harvested', ({ what, n, perfect, doubled }) => {
    if (doubled) note('harvestring', `${n} instead of ${n / 2}`);
    if (!perfect || doubled) return;
    audio.play('perfect');
    haptic('success');
    note(what, `Perfect! ${n} instead of ${n / 2}`);
  });
  events.on('wildCame', ({ crop, at }) => {
    const { name } = GOODS[crop];
    const where = REGIONS[regionAt(at.x, at.z)].name;
    say(`Wild ${name.toLowerCase()} in the ${where.replace(/^The /, '')}`, 'Pick them for your first seeds', {
      picture: seedOf(crop),
    });
  });
  events.on('wildPicked', ({ crop, first }) => {
    if (first)
      say('Seeds!', `One seed grows into ${HARVEST.crops} crops in your field`, { picture: seedOf(crop) });
  });
  events.on('cowMilked', ({ first }) => {
    if (first)
      say('Fresh milk!', 'More tomorrow. Later a cow can live with you too, in a cow shed', {
        picture: 'milk',
      });
  });
  events.on('cowRoped', ({ first }) => {
    if (first) say('On the rope!', 'Walk to the pen. The cow comes along behind you', { picture: 'lasso' });
  });
  events.on('cowStays', ({ why }) => sayStays('cow', why));
  events.on('henFlees', ({ first }) => {
    if (first && !told.has('hen'))
      say('After it!', 'It runs in circles, and stumbles now and then. That is when you catch up', {
        picture: 'hen',
      });
    told.add('hen');
  });
  events.on('henSlips', () => note('hen', 'Too early! It got away'));
  events.on('henEscapes', () => note('hen', 'You can hold one hen. The other one ran off'));
  events.on('henCaught', ({ why, first }) => {
    if (why) return sayStays('hen', why, true);
    if (first) proud('hen', 'Got it!', 'Carry it into the pen of your hen house');
    else note('hen', 'Got it! Carry it to the pen');
  });
  events.on('sheepWalk', ({ why, first }) => {
    if (!first || told.has('sheep')) return;
    told.add('sheep');
    if (why === 'noHome')
      return say('Wild sheep', 'They walk ahead of you. Build a sheepfold, and bring them into its pen', {
        picture: 'sheep',
      });
    if (!why)
      say('Sheep walk away from you', 'Stay behind them, and push them towards your pen', {
        picture: 'sheep',
      });
  });
  events.on('sheepScared', ({ first }) => first && note('sheep', 'Too close! Keep some distance'));
  events.on('animalCaught', ({ who, name, first, isCrowded }) => {
    const { name: kind, herd } = livestockInfo(who);
    if (first) return proud(who, `${name} moves in!`, FIRST_CAUGHT[who]);
    if (isCrowded)
      return say(`${name} moves in`, `Too many ${herd.toLowerCase()} for young ones. A larger pen helps`, {
        picture: who,
      });
    note(who, `${kind} ${name} moves in`);
  });
  events.on('catchRefused', ({ why }) =>
    note('pen', why === 'full' ? 'This pen is full. Make it bigger' : 'Hens do not live in this pen'),
  );
  events.on('animalCalls', ({ who }) => audio.play(CALLS[who]));
  events.on('animalGave', ({ who, good, first }) => {
    audio.playPickup();
    haptic('light');
    if (first) {
      const [title, text] = FIRST_GIFTS[who];
      say(title, text, { picture: good });
    }
  });
  events.on('animalPetted', ({ who, name, hearts }) => {
    audio.play(CALLS[who]);
    haptic('light');
    if (hearts === BOND.hearts) proud('heart', 'Best friends', `${name} walks along with you in the pen now`);
    else if (hearts) note('heart', `${name} likes you more`);
  });
  events.on('penChanged', ({ what }) => {
    audio.play(what === 'removed' ? 'back' : 'snap');
    haptic('light');
  });
  events.on('penRefused', () => {
    audio.play('no');
    haptic('light');
  });
  events.on('animalLeft', ({ name, coins }) => {
    audio.play(coins ? 'coin' : 'back');
    note(
      coins ? 'coin' : 'heart',
      coins ? `${name} moved to the village, ${coins} coins` : `${name} moved on`,
    );
  });
  events.on('troughFilled', ({ delay }) =>
    window.setTimeout(
      () => {
        audio.play('thud');
        haptic('light');
      },
      (delay + 0.34) * 1000,
    ),
  );
  events.on('cropChosen', () => {
    audio.play('tap');
    haptic('light');
  });
  events.on('watered', ({ first }) => {
    if (first)
      say('Watered!', 'Crops in dark earth ripen twice as fast, until the harvest', { picture: 'can' });
  });
  events.on('canFilled', ({ wasLow }) => {
    if (!wasLow) return;
    audio.play('splash');
    haptic('light');
    note('can', `Water for ${useGame.getState().game.home.fields.can} beds`);
  });
  events.on('built', ({ piece }) => {
    window.setTimeout(() => {
      audio.play('build');
      haptic('medium');
    }, 170);
    const { pieces, fields } = useGame.getState().game.home;
    if (piece.id === 'field' && fields.beds.length === 1)
      say('Your first field', 'Stand beside it, and you work the land by yourself', { picture: 'field' });
    const who = livesIn(piece.id);
    if (who) say(`A ${pieceInfo(piece.id).name.toLowerCase()}`, EMPTY_HOME[who], { picture: piece.id });
    if (piece.id === 'campfire')
      proud('campfire', 'A new camp', 'Build a house with your bed beside the fire');
    if (piece.id === 'greatfurnace') proud(piece.id, 'Twin furnace', 'Two bars melt at the same time now');
    if (piece.id === 'greatchest')
      proud(piece.id, 'Clockwork chest', 'Half as much room again, for everything');
    if (piece.id === 'spiritlamp')
      proud(piece.id, 'Spirit lantern', 'A bright camp all night. You work on here when you are tired');
    const { wonFrom } = pieceInfo(piece.id);
    if (wonFrom) {
      const { hunts } = useGame.getState().game.player;
      note(trophyPicture(wonFrom, hunts.rankOf(wonFrom)), `${captainInfo(wonFrom).name} on your wall`);
    }
    if (piece.id !== 'chest') return;
    const others = pieces.list.filter((p) => worksAs(p.id, 'chest') && p !== piece);
    if (others.some((p) => landAt(p) === landAt(piece)))
      proud('chest', 'Another chest', 'It opens the same storage as the others on this island');
    else if (others.length)
      proud('chest', 'A chest on a new island', 'What is in it stays here, until you ship it');
    else proud('chest', 'Your own chest', 'Walk past it to empty your backpack');
  });
  const ADDED = { furnace: 'fire', mill: 'crumble', loom: 'snap' } as const;
  events.on('jobAdded', ({ station }) => {
    audio.play(ADDED[station.id]);
    haptic('light');
  });
  events.on('jobsDone', ({ station }) => {
    // The mill is far from most camps, and nobody hears it there.
    if (station.id === 'furnace') {
      audio.play('fire');
      const { home, player } = useGame.getState().game;
      const isLast = !station.work.queue.length && !home.works.open && !player.quests.learning;
      if (isLast) note(station.work.out.at(-1)!, 'Your bars are done');
      return;
    }
    if (station.id === 'loom') {
      if (!station.work.queue.length) note('cloth', 'Your cloth is done');
      return;
    }
    if (useGame.getState().game.home.works.open?.id === 'mill') audio.play('crumble');
    else if (!station.work.queue.length) note('flour', 'The mill has ground all your wheat');
  });
  events.on('stationGrown', ({ station: { id }, places, isLargest }) => {
    const { works } = useGame.getState().game.home;
    if (id === 'furnace' && isLargest && works.isNextSecond)
      return proud(
        'furnace',
        `Room for ${places} bars`,
        'It cannot grow more. Now you can build one at another campfire',
      );
    say(
      `Room for ${places}`,
      id === 'mill' ? 'Fill the mill and come back later' : 'Fill it up and do something else',
      {
        picture: id,
      },
    );
  });
  events.on('anvilGrown', ({ saves, isBest }) =>
    say(
      `Saves ${percent(saves)} of your bars`,
      isBest ? 'There is no better anvil' : 'Watch for the golden sparks',
      {
        picture: 'anvil',
      },
    ),
  );
  events.on('barMore', ({ good, n }) => got(good, `${GOODS[good].name} more`, n));
  events.on('barsSaved', ({ good, n }) => got(good, `${GOODS[good].name} saved`, n));
  events.on('trophyFell', ({ piece }) =>
    say('The trophy came down', 'Hang it again from the build menu', { picture: piece.id }),
  );
  events.on('storageGrown', ({ good, limit }) =>
    say(`Room for ${limit}`, `${GOODS[good].name} has its own space`, { picture: good }),
  );
  events.on('roomClosed', ({ state }) => {
    const { home } = useGame.getState().game;
    if (state === 'small')
      return say('A small room', 'A house needs four squares of floor', { picture: 'house' });
    if (state === 'blocked')
      return say('Nobody can reach the bed', 'Keep a way free from the doorway', {
        bad: true,
        picture: 'bed',
      });
    if (state === 'house') return;
    const [guest] = home.strangers.promised;
    if (home.isHoused)
      proud(
        'house',
        'Another house!',
        guest ? `Put a bed inside and ${guest.name} moves in` : 'With a bed inside, someone could live here',
      );
    else proud('house', 'A home!', 'Now put your bed inside');
  });
  events.on('playerMovedIn', () =>
    proud('bed', 'Your own house', 'Now you can build everything around this fire'),
  );
  events.on('campOpened', () =>
    proud('house', 'This camp is yours too', 'Now you can build everything around this fire'),
  );
  events.on('regionEntered', ({ region, isNew }) => {
    if (isCalm()) note('map', REGIONS[region].name);
    else say(REGIONS[region].name, isNew ? 'A new part of your map' : '', { picture: 'map' });
    if (isNew) audio.play('perfect');
  });
  events.on('landmarkFound', ({ id }) =>
    proud(landmarkPicture(id), LANDMARKS[id].name, `Repair it for ${lowerFirst(REPAIRS[id].gives)}`),
  );
  events.on('waystoneFound', ({ id, found }) =>
    proud(
      'waystone',
      WAYSTONES[id].name,
      found > 1 ? 'It shows you the land around it' : 'Tap it on your map to move back here quickly',
    ),
  );
  events.on('repairBlow', ({ move }) => {
    audio.play(move === 'mine' ? 'rock' : move === 'chop' ? 'chop' : 'fire');
    haptic('light');
  });
  events.on('repairStep', ({ id, step, of }) => {
    audio.play('build');
    haptic('medium');
    // After a helper, `siteBuilt` tells what comes next.
    if (!('blows' in REPAIRS[id].steps[step - 1]!)) return;
    if (step < of) say(LANDMARKS[id].name, `Step ${step} of ${of} done`, { picture: landmarkPicture(id) });
  });
  events.on('buildBegan', ({ id, helper, seconds }) => {
    audio.play('perfect');
    if (isDungeon(id) && useGame.getState().sheet === 'dungeon') return;
    const time = duration(Math.ceil(seconds / 60) * 60);
    say(
      isDungeon(id) ? `${helper.name} clears the rubble` : `${helper.name} builds`,
      isDungeon(id)
        ? `It takes ${time}. You don't have to wait here`
        : `${upperFirst(siteName(id))} takes ${time}`,
      {
        picture: helper.id,
      },
    );
  });
  events.on('buildWaits', ({ id }) => {
    const { helpers, strangers } = useGame.getState().game.home;
    const [guest] = strangers.list;
    if (helpers.length)
      return say('Your helpers are busy', `They build ${siteName(id)} after that`, { picture: 'hammer' });
    proud(
      'hammer',
      'Everything is here',
      guest?.promised
        ? `Now it takes a helper. Build a home for ${guest.name} first`
        : 'Now it takes a helper. Follow the smoke in the Whispering Pines',
    );
  });
  events.on('siteBuilt', ({ id, helper }) => {
    // That has a moment of its own.
    if (isDungeon(id)) return;
    const place = siteName(id);
    // Nobody can go there from the middle of a fight.
    if (useGame.getState().game.trip) return note(sitePicture(id), `${helper.name} is done at ${place}`);
    say(`${helper.name} is done`, `Come and see ${place}. It needs you again`, {
      picture: sitePicture(id),
    });
  });
  events.on('rattleDigs', ({ seconds }) => {
    const { game, sheet } = useGame.getState();
    // Its page says the same.
    if (sheet === 'dungeon') return;
    const { helpers } = game.home;
    const time = duration(Math.ceil(seconds / 60) * 60);
    say(
      `${SCOUT.name} clears the rubble`,
      `${helpers.length ? 'Your helpers have no time. ' : ''}It takes ${time}. You don't have to wait here`,
      { picture: 'rattle' },
    );
  });
  const isHeard = (at: Vec2) => distance(useGame.getState().game.home.hero.position, at) < HEARS_HAMMER;
  events.on('helperBlow', ({ helper, site }) => {
    if (isHeard(helper.body.position)) audio.play(site !== 'mine' && isDungeon(site) ? 'rock' : 'thud');
  });
  events.on('rubbleBlow', ({ at }) => {
    if (isHeard(at)) audio.play('rock');
  });
  events.on('repaired', ({ id }) => {
    proud(landmarkPicture(id), REPAIRS[id].title, REPAIRS[id].gift);
    if (id === 'lighthouse') window.setTimeout(showClearedMap, MAP_AFTER_MS);
  });
  events.on('seedPlanted', () => {
    const { repairs } = useGame.getState().game.home;
    if (repairs.isDone('oak')) note('greatoak', 'The Great Oak helps it grow');
  });
  events.on('dockBuilt', () =>
    proud('dock', 'The dock is ready', `Build a raft from ${listOf(boatInfo('raft').cost)}`),
  );
  events.on('boatBuilt', ({ boat }) =>
    onceClosed(() => proud(boat, `Your own ${boatInfo(boat).name.toLowerCase()}`, BOAT_NEWS[boat])),
  );
  events.on('boatUpgraded', ({ boat, name }) => {
    const { speed, hold } = useGame.getState().game.home.boat.now;
    onceClosed(() => proud(boat, name, `Speed ${speed.toFixed(1)}, and room for ${hold} on board`));
  });
  events.on('boatMended', () => {
    const { id } = useGame.getState().game.home.boat;
    say('As good as new', 'Your boat sails at full speed again', { picture: id! });
  });
  events.on('windAgainst', () =>
    say(
      'Straight into the wind',
      'No boat can do that. Steer to one side of the red, and later to the other',
      {
        picture: useGame.getState().game.home.boat.id!,
      },
    ),
  );
  events.on('goesRound', () =>
    say('Round and round', 'Drag straight up, or tap the wheel, to put the rudder in the middle', {
      picture: useGame.getState().game.home.boat.id!,
    }),
  );
  events.on('holdOpened', () => useGame.getState().openSheet('ship'));
  events.on('harborGrown', ({ level }) =>
    onceClosed(() =>
      proud('harbor', HARBOR[level]!.name, 'Storms damage a boat at your dock less often now'),
    ),
  );
  events.on('outerReached', ({ id, isNew }) => {
    const name = outerName(id);
    if (isNew)
      proud(
        'map',
        name,
        isIslet(id)
          ? 'Fresh rocks, and nobody else around'
          : `Only here you find ${GOODS[regionInfo(id).tide!.good].name.toLowerCase()}. You can build here too`,
      );
    else say(name, '', { picture: 'map' });
  });
  events.on('seaTooWide', ({ boat }) => {
    if (boat === 'raft') say('The open sea', 'It takes a sailboat to go on', { bad: true, picture: 'raft' });
    else say('Nothing but mist', 'The wind turns you back', { bad: true, picture: boat });
  });
  events.on('questDone', ({ quest: { icon, text, gems }, pinned }) => {
    // In a dungeon the news of the room goes first.
    if (useGame.getState().game.trip)
      return void window.setTimeout(
        () => say('Quest done', gems ? `You get ${gems} gems` : text, { picture: icon }),
        2300,
      );
    if (gems) got('gem', 'Gems', gems);
    if (pinned) return;
    if (isCalm()) note(icon, text);
    else say('Quest done', text, { picture: icon });
  });
  events.on('chapterBegan', ({ chapter }) => {
    useGame.setState({ questNews: true });
    if (chapter === null)
      cheer('map', 'The wide world', 'Now you choose. Tap your quest to see all the others');
    else {
      const { name, icon, text } = CHAPTERS[chapter]!;
      const tell = () => cheer(icon, name, text);
      if (chapter === MORNING) window.setTimeout(() => showWorld(tell), WORLD_AFTER_MS);
      else tell();
    }
    if (chapter === BUTTONS_FROM.zoom)
      window.setTimeout(() => note('map', 'New: look from above'), NEWS_AFTER_MS);
    if (chapter === BUTTONS_FROM.autoWork)
      window.setTimeout(() => note('axe2', 'New: switch automatic work'), NEWS_AFTER_MS);
    const { player } = useGame.getState().game;
    const opened = UNLOCKS.filter((unlock) => unlock.type === 'piece' && player.meets(unlock)).length;
    if (chapter !== CALM_UNTIL || !opened) return;
    const tell = () =>
      say('Your skills grew', `They opened ${opened} things to build`, { picture: 'hammer' });
    window.setTimeout(tell, SKILLS_AFTER_MS);
  });
  events.on('tired', ({ stage }) => {
    const { home, player } = useGame.getState().game;
    if (!player.energy.slows) {
      if (stage === 1 || stage === ENERGY.steps)
        say('You need some rest', 'Build a house with a bed to sleep in', { picture: 'bed' });
      return;
    }
    const where = home.hearths.isCold
      ? 'Your campfire is out. Light it, and then sleep'
      : home.isHoused
        ? 'Your bed is waiting'
        : player.energy.restsLeft
          ? 'Rest by a fire, or build a house with a bed'
          : 'Build a house with a bed to sleep in';
    if (stage === 1) say('Getting sleepy', where, { picture: 'bed' });
    if (stage === ENERGY.steps)
      say('Worn out', 'You work at half speed until you sleep', { bad: true, picture: 'bed' });
  });
  events.on('comfortChanged', ({ comfort, up }) => {
    if (!up) return note('house', `Comfort ${comfort}`);
    audio.play('perfect');
    say(`Comfort ${comfort}`, `You stay awake for ${duration(useGame.getState().game.home.night.awake)}`, {
      picture: 'house',
    });
  });
  events.on(
    'morning',
    ({ day, back, washedUp, comfort, tide, ore, star, surprise, gifts, watered, born, passed }) => {
      const abroad = !!outerAt(useGame.getState().game.home.hero.position);
      const news = [
        surprise && aboutSurprise(surprise),
        star && 'A star fell in the Highlands.',
        tide[0] && `The tide brought new rocks to ${ISLETS[tide[0]].name}.`,
        gifts.length > 0 && aboutGifts(gifts),
        watered && 'The rain watered your fields.',
        back[0] && `${inWords(back.map((id) => helperInfo(id).name))} came back in the night.`,
        washedUp > 0 &&
          (abroad ? 'The sea left something on the beach.' : 'The river left something on its banks.'),
        day > 1 && !comfort && 'Furniture in your house makes your days longer.',
      ].filter(Boolean);
      // On a line of its own, because other news often takes the place in the message.
      for (const { who, name, rare } of born)
        note(who, `${name} was born${rare ? ', in a rare color!' : `, a ${livestockInfo(who).young}`}`);
      for (const { who, name, heir } of passed)
        note(who, `Old ${name} fell asleep for good. ${heir} takes over`);
      if (ore) note('mine', `${ore} ore from the mine`);
      if (surprise?.id === 'trader') window.setTimeout(() => audio.play('bell'), 1300);
      const better = [...learned].map(([skill, level]) => `${SKILLS[skill].name.toLowerCase()} ${level}`);
      learned.clear();
      const told =
        isCalm() && !surprise
          ? better.length > 0 && upperFirst(inWords(better.slice(0, 3)))
          : news.slice(0, surprise ? 1 : 2).join(' ');
      // The first mornings only tell what the player got better at.
      cheer(surprise ? SURPRISE_PICTURES[surprise.id] : 'bed', `Day ${day}`, told || 'You feel fresh again');
    },
  );
  events.on('campfireLow', ({ nights }) => {
    if (nights)
      say('Your fire burns low', 'It has wood for one more night. Stand beside it to add some', {
        picture: 'campfire',
      });
    else
      say('Your campfire went out', 'Light it with two wood. You cannot sleep without a fire', {
        bad: true,
        picture: 'campfire',
      });
  });
  events.on('woodAdded', ({ delay }) =>
    window.setTimeout(
      () => {
        audio.play('thud');
        haptic('light');
      },
      (delay + 0.4) * 1000,
    ),
  );
  events.on('campfireLit', () =>
    say('The fire burns again', 'Add more wood for the next nights', { picture: 'campfire' }),
  );
  events.on('helperSent', ({ helper, way }) =>
    say(
      `${helper.name} goes ${WAYS[way].words}`,
      `Back in ${duration(Math.round(helper.timeLeft / 10) * 10)}`,
      {
        picture: helper.id,
      },
    ),
  );
  events.on('helperBack', ({ helper }) => {
    const { trip } = useGame.getState().game;
    if (trip) return note(helper.id, `${helper.name} is back`);
    audio.play('bell');
    say(`${helper.name} is back`, `With ${listOf(helper.haul ?? {})} for you`, { picture: helper.id });
  });
  events.on('helperGave', ({ helper, over }) => {
    if (entries(over).length)
      say('Your storage is full', `${upperFirst(listOf(over))} lies beside ${helper.name}`, {
        bad: true,
        picture: 'chest',
      });
    else if (helper.tired) note(helper.id, `${helper.name} goes to bed until tomorrow`);
  });
  events.on('strangerTalks', () => useGame.getState().openSheet('talk'));
  events.on('helperMovedIn', ({ helper }) =>
    proud(helper.id, `${helper.name} moves in`, 'Walk up to them, and choose what they fetch for you'),
  );
  events.on('fireBlow', ({ move }) => {
    audio.play(move === 'mine' ? 'rock' : 'fire');
    haptic('light');
  });
  events.on('fireFound', ({ fire }) => {
    const { name, isle } = GREAT_FIRES[fire];
    audio.play('level');
    const { isLit } = useGame.getState().game.home.greatFire;
    proud(
      FIRE_PICTURES[fire],
      isLit ? `You found ${lowerFirst(name)}` : `An old fire on ${isle}`,
      isLit
        ? 'The Great Fire of this isle. Bring it back to life'
        : 'It sleeps until the Great Fire at home burns',
    );
  });
  events.on('fireStep', ({ fire, step, of }) => {
    audio.play('build');
    haptic('medium');
    const about = GREAT_FIRES[fire].steps[step - 1]?.done;
    if (step < of && about) proud(FIRE_PICTURES[fire], ...about);
  });
  events.on('fireWaits', ({ fire, folk }) =>
    say(
      'Everything is here',
      `It takes ${folk} more ${folk === 1 ? 'neighbour' : 'neighbours'} on ${GREAT_FIRES[fire].isle} to finish it`,
      { picture: FIRE_PICTURES[fire] },
    ),
  );
  events.on('fireLit', ({ fire, lit }) => {
    audio.play('portal');
    const { name, lit: news } = GREAT_FIRES[fire];
    proud(FIRE_PICTURES[fire], `${name} burns!`, news);
    if (lit < FIRE_IDS.length) return;
    window.setTimeout(() => {
      if (!isFree()) return;
      useGame.getState().playScene('fourfires');
      onceClosed(() =>
        proud(
          'fourlamp',
          'All four Great Fires burn!',
          `${GREAT_FIRE.gems} gems, and every day is another minute longer`,
        ),
      );
    }, FINALE_AFTER_MS);
  });
  events.on('folkCame', ({ id }) => proud(id, 'Someone came back!', `New smoke rises ${folkInfo(id).place}`));
  events.on('folkTalks', ({ id }) => {
    useGame.setState({ talkingTo: id });
    useGame.getState().openSheet('folk');
  });
  events.on('folkMovedIn', ({ neighbor: { id, name } }) =>
    proud(id, `${name} lives here now`, folkInfo(id).gives),
  );
  events.on('boardOpened', () => useGame.getState().openSheet('board'));
  events.on('favorDone', ({ id, gems, hearts, up }) => {
    got('gem', 'Gems', gems);
    if (!up) return;
    const { name, gift } = folkInfo(id);
    const news =
      hearts === FAVORS.gift
        ? `Now you can build: ${pieceInfo(gift).name.toLowerCase()}`
        : hearts === FAVORS.more
          ? 'You get more from them every morning'
          : hearts === FAVORS.hearts.length
            ? 'Best friends for life'
            : 'You are getting to know each other';
    // The sheet covers messages, so this waits until it is closed.
    onceClosed(() => proud(id, `${hearts} ${hearts === 1 ? 'heart' : 'hearts'} with ${name}`, news));
  });
  connectMine(events);
  events.on('anvilOpened', () => useGame.getState().openSheet('anvil'));
  connectEntrances(events);
}

/** From this far the bones of a small skeleton rattle. */
const HEARS_BONES = 26;
function connectEntrances(events: Emitter<GameEvents>): void {
  const home = () => useGame.getState().game.home;
  /** Bones that rattle somewhere. A player with sound on hears where to look. */
  const rattle = ({ x, z }: Vec2, cue: SoundCue = 'bones') => {
    const { position } = home().hero;
    const away = distance({ x, z }, position);
    if (away > HEARS_BONES) return;
    // The camera looks along the line between both axes, so this is how far to the right it is.
    const side = (x - position.x - (z - position.z)) * Math.SQRT1_2;
    audio.playFrom(cue, clamp(side / 9, -0.9, 0.9), 1.1 - (away / HEARS_BONES) * 0.8);
  };
  events.on('entranceOpened', ({ id }) => useGame.getState().lookInto(id));
  events.on('dungeonFound', ({ id }) => {
    const { name, difficulty } = dungeonInfo(id);
    const { dungeons } = home();
    const text = dungeons.open.has(id)
      ? 'The way down is open'
      : dungeons.canClear(id)
        ? 'Somebody has to clear the rubble first'
        : `Beat difficulty ${dungeonInfo(dungeons.before(id)).difficulty} first, then you can clear it`;
    onceClosed(() => proud(dungeonPicture(id), name, `Difficulty ${difficulty}. ${text}`));
  });
  events.on('dungeonMarked', ({ id }) => {
    const { name, isle } = dungeonInfo(id);
    const where = isle ? ` on ${isleInfo(isle).name}` : '';
    onceClosed(() => note(dungeonPicture(id), `${name}${where} is on your map now`));
  });
  events.on('dungeonCleared', ({ id }) => {
    const { name } = dungeonInfo(id);
    // Nobody can go there from the middle of a fight.
    if (useGame.getState().game.trip)
      return note(dungeonPicture(id), `The way into ${lowerFirst(name)} is clear`);
    onceClosed(() => proud(dungeonPicture(id), 'The way is clear', `${name} waits for you`));
  });
  events.on('scoutCame', ({ id, at }) => {
    rattle(at);
    const { found } = home().dungeons;
    // The first one is told. After that everybody knows who it is.
    if (!found.size && id === 'cellar')
      say('Something rattles', `A little skeleton waves at you. Follow ${SCOUT.name}`, {
        picture: 'rattle',
      });
    else note('rattle', `${SCOUT.name} is back, and wants to show you something`);
  });
  events.on('scoutCalls', ({ at }) => rattle(at));
  events.on('scoutSinks', ({ at }) => rattle(at, 'dig'));
}

const NO_HUNT: Record<WhyNoHunt, readonly [string, string]> = {
  home: ['Too close to home', 'Nobody hunts near campfires and the village'],
  bow: ['You need a bow', 'Make one at the anvil'],
  arrows: ['You have no arrows', 'Make some at the anvil, from wood and a bar'],
  gone: ['Nobody left to hunt here', 'They are back tomorrow morning'],
  empty: ['No animals around here', 'Deer love the river. Look further along the water'],
};
const HUNT_SOUNDS: Record<SoundId, SoundCue> = {
  hoof: 'hoof',
  snort: 'snort',
  leaves: 'rustle',
  cow: 'moo',
  sheep: 'baa',
  hen: 'cluck',
};
/** What to do with what the first one of each kind gives. */
const FIRST_PREY: Record<QuarryId, string> = {
  deer: 'Roast the venison, and make leather of the hide',
  stag: 'Roast the venison. Antlers make fine furniture for your house',
  cow: 'Cook the beef at a fire, and make leather of the hide',
  sheep: 'Mutton makes a good stew, and the loom makes cloth of wool',
  hen: 'Roast the chicken. At the anvil the feathers make arrows fly further',
};
/** Paces at which a sound is almost gone. */
const SILENT_FROM = 105;

function connectHunt(events: Emitter<GameEvents>): void {
  const home = () => useGame.getState().game.home;
  /** From the side where it is for who looks through the eyes of the hunter. What is behind them sounds a little softer. */
  const playAt = (cue: SoundCue, at: Vec2, more = 1) => {
    const { hero, stalk } = home();
    const off = angleDelta(stalk.look, headingTo(hero.position, at));
    const away = clamp(1 - distance(hero.position, at) / SILENT_FROM, 0.12, 1);
    audio.playFrom(cue, -0.9 * Math.sin(off), more * away * (0.86 + 0.14 * Math.cos(off)));
  };
  events.on('hunterSteps', ({ loud }) => audio.playFrom('step', 0, 0.1 + loud * 0.5));
  events.on('huntStarts', ({ first }) => {
    clearBanner();
    audio.hush(true);
    if (first) window.setTimeout(() => home().stalk.active && useGame.getState().openSheet('stalk'), 900);
  });
  events.on('huntRefused', ({ why }) =>
    say(...NO_HUNT[why], { bad: true, picture: why === 'arrows' ? 'arrow' : 'deer' }),
  );
  events.on('huntEnds', ({ why }) => {
    audio.hush(false);
    if (why === 'home') say('The hunt is over', 'Nobody hunts this close to a fire', { picture: 'campfire' });
  });
  events.on('preyHeard', ({ at, sound, white }) =>
    playAt(white ? 'gem' : HUNT_SOUNDS[sound], at, white ? 0.8 : 1),
  );
  events.on('preyFlees', ({ at, who }) => playAt(who === 'hen' ? 'flap' : 'gallop', at));
  events.on('huntNoticed', ({ by, quarry }) =>
    say(
      by === 'heard' ? 'It heard you' : 'It saw you',
      by === 'heard' ? 'Push lightly, and mind the wind' : 'Come from behind, and hide in bushes',
      {
        bad: true,
        picture: quarry,
      },
    ),
  );
  events.on('arrowMissed', ({ at }) => {
    playAt('twig', at);
    say('Missed', `The arrow broke. Let go when ${BOW_SAYS()}`, { bad: true, picture: 'arrow' });
  });
  events.on('preyFell', ({ quarry, first }) => {
    if (first) proud(quarry, `Your first ${quarry}`, FIRST_PREY[quarry]);
  });
  events.on('whiteStagSeen', () =>
    window.setTimeout(
      () =>
        say('Somebody saw a white stag', 'Go on a hunt, and come very close to it', { picture: 'whitestag' }),
      5200,
    ),
  );
  events.on('whiteStagBows', ({ first }) =>
    window.setTimeout(
      () =>
        first
          ? proud('whitestag', 'The white stag', 'It bows to you, and leaves one of its antlers')
          : say('The white stag knows you', 'It leaves you ten gems', { picture: 'whitestag' }),
      1700,
    ),
  );
}

function connectMine(events: Emitter<GameEvents>): void {
  events.on('mineOpened', () => useGame.getState().openSheet('mine'));
  events.on('mineTipped', ({ at }) => {
    const { hero } = useGame.getState().game.home;
    if (distance(hero.position, at) < HEARS_HAMMER) audio.play('crumble');
  });
  // With the sheet open the player sees all of this happen.
  const tell = (...words: Parameters<typeof say>) => {
    if (useGame.getState().sheet !== 'mine') say(...words);
  };
  events.on('mineDug', ({ good, isFirst }) => {
    if (isFirst)
      onceClosed(() =>
        proud(good, 'Amber!', 'Your crew found a precious stone. Look down the mine and empty the cart'),
      );
  });
  events.on('mineFull', () =>
    tell('The mine cart is full', 'Empty it at the mine, or from the list of helpers', {
      picture: 'minecart',
    }),
  );
  events.on('keeperStuck', ({ id, who, why }) => {
    const herd = livestockInfo(who).herd.toLowerCase();
    const { gives } = livestockInfo(who);
    const [title, text, picture] = (
      {
        noChest: [
          `${nameOf(id)} needs a chest`,
          'Food for the animals comes from it, and the rest goes in',
          'chest',
        ],
        full: [
          `No room for more ${GOODS[gives].name.toLowerCase()}`,
          `${nameOf(id)} waits with your ${herd}. Use some, or make more room`,
          gives,
        ],
        noFeed: [
          `Nothing left to feed your ${herd}`,
          `${nameOf(id)} takes crops from your chest, and leaves ${KEEPER.spares} of each`,
          livestockInfo(who).loves,
        ],
      } as const
    )[why];
    tell(title, text, { picture, bad: true });
  });
  events.on('mineWall', () =>
    tell('Your crew found a wall', 'Something new lies behind it. Look down the mine', { picture: 'mine' }),
  );
  events.on('mineChest', ({ depth, stone }) =>
    tell(`An old chest at ${depth} metres`, `${GOODS[stone].name}s, in your cart now`, { picture: stone }),
  );
  events.on('mineProps', () =>
    onceClosed(() =>
      say('The roof is held up', 'Go to the mine, and break the wall with your pickaxe', { picture: 'mine' }),
    ),
  );
  events.on('layerOpened', ({ layer, stone, gems }) => {
    const { name, text } = layerInfo(layer);
    proud(stone, name, `${text}. You found ${GOODS[stone].name.toLowerCase()} and ${gems} gems`);
  });
}

const BOAT_NEWS: Record<BoatId, string> = {
  raft: 'Go on board. Drag up for sail, and sideways for the rudder',
  sailboat: 'Now you can cross the open sea',
  brig: 'No storm and no island is too far for this one',
};
/** The fireworks of the last fire come first. */
const FINALE_AFTER_MS = 5200;
/** For example "Poppy brought 1 grilled fish. Wren brought 2 tree seeds." */
const aboutGifts = (gifts: GameEvents['morning']['gifts']) =>
  gifts
    .map(({ id, loot }) => {
      const what = loot.seeds
        ? `${loot.seeds} ${loot.seeds === 1 ? 'tree seed' : 'tree seeds'}`
        : listOf(loot.goods ?? {});
      return `${folkInfo(id).name} brought ${what}.`;
    })
    .join(' ');

/** What a home for animals is for, right after it was built. */
const EMPTY_HOME: Record<LivestockId, string> = {
  hen: 'Catch wild hens, and carry them into the pen',
  sheep: 'Walk behind wild sheep, and push them into the pen',
  cow: 'Lead a wild cow into the pen with a lasso',
};
const FIRST_CAUGHT: Record<LivestockId, string> = {
  hen: 'Fill the trough, and it lays eggs. Two can have chicks',
  sheep: 'Fill the trough, and you can shear wool. Two can have lambs',
  cow: 'Fill the trough, and she gives milk. Two can have calves',
};
/** What was explained since the game opened, so that nobody hears it with every try. */
const told = new Set<LivestockId>();
/** Why an animal from the wild cannot come home. `isHeld` when the player has it already. */
function sayStays(who: LivestockId, why: WhyStays, isHeld = false): void {
  const { home, herd, name } = livestockInfo(who);
  const house = pieceInfo(home).name.toLowerCase();
  const lock = useGame.getState().game.home.lockOn(home);
  const title = {
    noHome: `A ${name.toLowerCase()} needs a ${house}`,
    far: `Your ${house} is too far away`,
    full: `The pen of your ${herd.toLowerCase()} is full`,
  }[why];
  const text = {
    noHome: lock ? `${lock}. Work on your field to get there` : 'Build one at a campfire, under Animals',
    far: `${herd} do not cross the sea. Build a ${house} on this island`,
    full: 'Make the pen larger first. Farming levels give more squares',
  }[why];
  say(title, text, { picture: home, bad: !isHeld });
}
const upperFirst = (text: string) => text.replace(/^./, (c) => c.toUpperCase());
/** To go on with inside a sentence. */
export const lowerFirst = (text: string) => text.replace(/^./, (c) => c.toLowerCase());

/** The words about the lighthouse go first. */
const MAP_AFTER_MS = 4300;
/** The second morning shows how large the isle is, and then the map is there. */
function showWorld(then: () => void): void {
  if (isFree()) useGame.getState().playScene('morning');
  onceClosed(() => {
    then();
    window.setTimeout(() => note('map', 'New: your map'), NEWS_AFTER_MS);
  });
}
/** Whether the player stands at home with nothing going on. */
function isFree(): boolean {
  const { sheet, scene, game, screen } = useGame.getState();
  const { home, trip } = game;
  return (
    !sheet &&
    !scene &&
    !trip &&
    screen.current === 'home' &&
    !home.input.amount &&
    !home.isPlanning &&
    !home.night.now
  );
}
/** The fog clears before the eyes of the player, unless they are doing something else already. */
function showClearedMap(): void {
  if (!isFree()) return;
  const { openSheet } = useGame.getState();
  openSheet('map');
}

/** A big moment, with music. */
function proud(picture: PictureId, title: string, text: string): void {
  cheer(picture, title, text);
  audio.play('fanfare');
  haptic('success');
}

const SURPRISE_PICTURES: Record<SurpriseId, PictureId> = { storm: 'flotsam', trader: 'trader' };
function aboutSurprise({
  id,
  lucky,
  chest,
  damaged,
}: NonNullable<GameEvents['morning']['surprise']>): string {
  if (id === 'trader') {
    const [wanted] = useGame.getState().game.home.surprises.trader.market.wanted;
    return [
      `${TRADER.name} has new goods in ${VILLAGE.name}${lucky ? ', and a gift for you' : ''}.`,
      wanted ? `They pay extra for ${GOODS[wanted].name.toLowerCase()} now.` : '',
    ].join(' ');
  }
  if (damaged)
    return `The storm damaged your boat. It sails slowly until you repair it.${chest ? ' But there is a treasure chest on the beach!' : ''}`;
  return chest
    ? 'The storm left a wreck on the beach, with a treasure chest!'
    : 'The storm left a wreck on the beach.';
}

/** Seconds between the lightning far away and its thunder. */
const THUNDER_FAR = 2.2;

function connectSurprises(events: Emitter<GameEvents>): void {
  events.on('stormGathers', () => {
    // In bed they hear it by themselves.
    if (useGame.getState().game.home.night.now) return;
    audio.play('rumble');
    const { boat } = useGame.getState().game.home;
    const risky = boat.built && !boat.atDock;
    say(
      'Clouds over the sea',
      risky
        ? 'A storm comes tonight. Your boat is safer at the dock'
        : 'A storm comes tonight. Your home is safe',
      { picture: 'flotsam' },
    );
  });
  events.on('lightning', ({ near }) => {
    const seconds = (1 - near) * THUNDER_FAR;
    window.setTimeout(() => audio.play(near > 0.5 ? 'thunder' : 'rumble'), seconds * 1000);
  });
  events.on('crateHit', ({ breaks }) => {
    if (!breaks) return;
    audio.play('crash');
    haptic('medium');
  });
  events.on('gemsWashed', ({ n }) => got('gem', 'Gems', n));
  events.on('chestOpened', ({ loot }) => proud('trunk', 'A treasure chest!', gotAll(loot)));
  events.on('treasureFound', ({ loot }) => {
    // The chest comes out of the ground first.
    window.setTimeout(() => {
      audio.play('chest');
      proud('trunk', 'Buried treasure!', gotAll(loot));
    }, 650);
  });
  events.on('mapFound', () =>
    onceClosed(() => proud('treasuremap', 'A treasure map', 'The cross on your map shows where to dig')),
  );
  events.on('traderTalks', () => {
    audio.play('bell');
    useGame.getState().openSheet('trade');
  });
  events.on('villageFound', () =>
    proud(
      'village',
      VILLAGE.name,
      `${TRADER.name} trades at the striped stall. +${VILLAGE.gems} gems as a welcome`,
    ),
  );
  events.on('villageGrew', ({ step }) => {
    const { name, text, gives } = VILLAGE_STEPS[step - 1]!;
    onceClosed(() => proud('village', name, `${text}${/[!?]$/.test(text) ? '' : '.'} ${gives}`));
  });
}
/** Things that say by themselves that they are new: a level, a big message, or the legend itself. */
const TOLD: readonly BookPageId[] = ['fish', 'places', 'friends', 'fires', 'trophies'];
/** Stars, capes and the collection book. What was done is enough to get them, and the gems wait in the menu. */
/** What trees and deposits hide, elder trees and old bones. */
/** How often words explain the right moment while the game is open. */
const LESSONS = 4;
function connectFinds(events: Emitter<GameEvents>): void {
  const FIRST_IN_TREE: Record<TreeFindId, readonly [PictureId, string, string]> = {
    bees: ['honey', 'Honey!', 'Look for hives in other trees. You see them from afar'],
    nest: ['nest', 'A bird’s nest', 'The feathers in it make arrows fly further. Look up, there are more'],
    hollow: ['hollowtrunk', 'This trunk was hollow', 'Somebody hid something here, long ago'],
  };
  // Nothing but the tree and the rock say when, so words explain it until somebody did it, and not over and over.
  let lessons = LESSONS;
  const teach = (...words: Parameters<typeof say>) => {
    if (!useGame.getState().game.home.knack.teaches || !lessons) return;
    lessons--;
    say(...words);
  };
  events.on('treeShakes', () =>
    teach('The tree shakes!', 'Tap it now for one more log', { picture: 'tree' }),
  );
  events.on('pieceCracks', () =>
    teach('The rock cracks!', 'Tap the crack now, and two pieces break', { picture: 'pick2' }),
  );
  events.on('treeGave', ({ find, first, curio, coins }) => {
    if (find === 'bees') audio.play('buzz');
    if (find === 'nest') audio.play('flap');
    if (coins) audio.play('coin');
    haptic('success');
    if (curio) {
      const { name, tells } = CURIOS[curio];
      return void window.setTimeout(() => proud(curio, name, tells), 1500);
    }
    if (first) say(FIRST_IN_TREE[find][1], FIRST_IN_TREE[find][2], { picture: FIRST_IN_TREE[find][0] });
    else if (coins) note('hollowtrunk', `${coins} coins in a hollow trunk`);
  });
  events.on('geodeFell', ({ geode, first }) => {
    const { name } = GOODS[geode];
    if (first) say('A round stone', 'Open it at an anvil to see what glitters inside', { picture: geode });
    else note(geode, `${name}! Open it at an anvil`);
  });
  events.on('geodeOpened', ({ mineral, isNew, coins }) => {
    audio.play('crack');
    audio.play(isNew ? 'level' : 'gem');
    haptic(isNew ? 'success' : 'medium');
    const { name } = MINERALS[mineral];
    const { finds } = useGame.getState().game.player;
    const known = MINERAL_IDS.filter((id) => finds.minerals[id]).length;
    if (isNew) cheer(mineral, name, `${known} of ${MINERAL_IDS.length} crystals, and ${coins} coins`);
    else note(mineral, `${name}, ${coins} coins`);
  });
  events.on('elderFound', ({ elder, found }) =>
    proud(
      `elder-${elder}`,
      ELDERS[elder].name,
      found > 1
        ? `${found} of ${WOOD_IDS.length} elder trees. It stays on your map`
        : 'The oldest tree of its kind. Cut heartwood from it, and it grows back',
    ),
  );
  events.on('heartwoodCut', ({ elder, left, first }) => {
    if (first)
      say('Heartwood!', 'It glows by itself. Build lamps and a clock of it', { picture: 'heartwood' });
    else if (!left) note(`elder-${elder}`, 'Its heart is empty. One piece grows back every night');
  });
  events.on('bonesSeen', ({ bone, first }) => {
    const open = useGame.getState().game.player.meets(FIND_LEVELS.bones);
    if (!first) return say('More old bones', 'They belong to the same animal', { picture: `bone-${bone}` });
    proud(
      'bones',
      'Bones of something huge',
      open ? 'Dig them out, and find out what it was' : `Dig them out from mining ${FIND_LEVELS.bones.level}`,
    );
  });
  events.on('boneFound', ({ bone, count, gems }) => {
    got('gem', 'Gems', gems);
    const all = BONE_IDS.length;
    window.setTimeout(
      () =>
        count === all
          ? proud(
              'mammoth',
              'The mammoth is whole again!',
              `It stands in ${VILLAGE.name}, for everybody to see`,
            )
          : proud(
              `bone-${bone}`,
              BONES[bone].name,
              count > 1
                ? `${count} of ${all}. The mammoth in ${VILLAGE.name} grows`
                : `${all - 1} parts are left. They come together in ${VILLAGE.name}`,
            ),
      1500,
    );
  });
  events.on('potEmptied', ({ pot, n }) => {
    if (pot === 'saptree') got('syrup', GOODS.syrup.name, n);
  });
}

function connectGlory(events: Emitter<GameEvents>): void {
  events.on('starWon', ({ skill, stars, before }) => {
    const { player } = useGame.getState().game;
    const won = (n: number) => before < n && stars >= n;
    const name = SKILLS[skill].name.toLowerCase();
    if (won(ALL_STARS)) {
      onceClosed(() =>
        proud(
          capePicture(skill, true),
          MASTERS[skill],
          'You mastered this skill. A cape with gold and a banner to build are yours',
        ),
      );
      if (player.hasCape('keeper'))
        onceClosed(() =>
          proud(
            capePicture('keeper'),
            GREAT_CAPES.keeper.title,
            'You mastered every skill there is. Its cape is yours',
          ),
        );
    } else if (won(CAPE_STARS))
      onceClosed(() =>
        proud(
          capePicture(skill),
          capeName(skill, false),
          'Wear it on your gear page. Gems wait at your skills',
        ),
      );
    else if (!isCalm()) note(skillPicture(skill), `Star ${stars} of ${ALL_STARS} in ${name}`);
  });
  events.on('collected', ({ ids }) => {
    if (isCalm()) return;
    const quiet = ids.filter((id) => !TOLD.includes(id.split(':')[0] as BookPageId));
    const { game } = useGame.getState();
    const [only] = quiet;
    if (!only) return;
    if (quiet.length > 1) return note('book', `${quiet.length} new things in your book`);
    const { name, picture } = entryWords(only, game);
    note(picture, `${name}: new in your book`);
  });
  events.on('pageFull', ({ page }) =>
    onceClosed(() =>
      proud(
        PAGE_PICTURES[page],
        `${bookPage(page).name}: all ${bookPage(page).ids.length}`,
        `A page of your book is full! ${bookPage(page).gems} gems wait there, and ${EXHIBIT_NAMES[page]} for your cabinet`,
      ),
    ),
  );
  events.on('bookGrew', ({ stage }) => {
    const { name, gems } = BOOK_STAGES[stage - 1]!;
    onceClosed(() =>
      proud(
        statuePicture(stage),
        name,
        `${stage === 1 ? 'You can build a statue of yourself now' : 'Your statue has changed'}. ${gems} gems wait in your book`,
      ),
    );
    if (stage === BOOK_STAGES.length)
      onceClosed(() =>
        proud(
          capePicture('collector'),
          GREAT_CAPES.collector.title,
          'You found everything there is. Its cape is yours',
        ),
      );
  });
}
/** Runs at once, or when the open sheet is closed and the camera is back. */
function onceClosed(run: () => void): void {
  const { sheet, scene } = useGame.getState();
  if (!sheet && !scene) return run();
  const off = useGame.subscribe(({ sheet, scene }) => {
    if (sheet || scene) return;
    off();
    run();
  });
}
/** What was in a chest. The map in it has a moment of its own. */
const gotAll = (loot: Loot) => `You get ${lootWords(loot.map ? { ...loot, map: undefined } : loot)}`;

/** As long as the camera shows the great hall. */
const VAULT_SHOWN_MS = 2600;
function connectDungeon(events: Emitter<GameEvents>): void {
  events.on('roomEntered', ({ room, isThrone }) => {
    const { trip } = useGame.getState().game;
    if (!trip) return;
    audio.play('crash');
    audio.play(isThrone ? 'roar' : 'horn');
    haptic('medium');
    audio.setHeat(
      Math.min(1, 0.3 + dangerOf(trip.id, trip.plan.rooms[room]!.level) * 0.05 + (isThrone ? 0.3 : 0)),
    );
    const { theme: here } = trip.plan.rooms[room]!;
    const first = here && FIGHT_TIPS[here];
    if (first && !useGame.getState().game.player.hunts.conquered.includes(trip.id)) say(...first);
    if (!isThrone) return;
    const { hunts } = useGame.getState().game.player;
    const id = captainOf(trip.id);
    const { tip, later } = captainInfo(id);
    // Who beat it before knows how it fights, and hears what is new.
    const { theme } = trip.plan.rooms[room]!;
    const ofHall = hunts.conquered.includes(trip.id) ? undefined : theme && HALL_TIPS[theme];
    const words = ofHall ?? (rankOf(trip.id) > 1 && hunts.rankOf(id) ? later : tip);
    // First the hall is seen, and nothing covers it.
    const waits = isGreat(trip.plan.rooms[room]!) ? VAULT_SHOWN_MS : 0;
    window.setTimeout(() => {
      if (useGame.getState().game.trip === trip && !trip.result) say(captainName(id), words, { picture: id });
    }, waits);
  });
  events.on('roomFound', ({ room }) => {
    const { trip } = useGame.getState().game;
    if (!trip) return;
    const { kind, theme } = trip.plan.rooms[room]!;
    if (kind === 'puzzle') {
      audio.play('plate');
      // Who solved it on an earlier visit can walk on, and may not know that it still gives something.
      if (trip.done.has(room))
        return say('A puzzle', 'The way is open, but solving it still gives something');
      return say('A puzzle', (theme && PUZZLE_ASKS[theme]) ?? '');
    }
    if (kind !== 'hidden') return;
    audio.play('chest');
    haptic('success');
    say('A hidden room', 'Nobody was here for a long time', { picture: 'coin' });
  });
  events.on('caskRolls', () => {
    audio.play('roll');
    haptic('light');
  });
  events.on('caskPushed', () => audio.play('trundle'));
  events.on('caskBumps', () => audio.play('knock'));
  events.on('wallBroken', () => audio.play('crumble'));
  for (const name of ['caskBroken', 'tunBroken'] as const)
    events.on(name, () => {
      audio.play('burst');
      haptic('medium');
    });
  events.on('caskLost', () => {
    audio.play('splash');
    say('Too slow', 'Strike the cask, and it flies over the water');
  });
  events.on('plateTaken', () => {
    audio.play('plate');
    haptic('medium');
  });
  events.on('puzzleSolved', ({ room, isNew }) => {
    audio.play('solved');
    haptic('success');
    const { trip } = useGame.getState().game;
    const theme = trip?.plan.rooms[room]!.theme;
    if (!isNew)
      return say(
        'Somebody hid something here',
        (theme && SOLVED_AGAIN[theme]) ?? 'The flowers gave you a little treasure',
        { picture: 'gem' },
      );
    if (trip?.plan.passages.some(({ from, isChoice }) => from === room && isChoice))
      return say('Two doors open, take one', (theme && CHOICES[theme]) ?? '');
    say('The way on is open');
  });
  events.on('puzzleHint', () => {
    audio.play('bones');
    const { trip } = useGame.getState().game;
    const theme = trip?.plan.rooms[trip.room]!.theme;
    say('Rattle has an idea', (theme && PUZZLE_HINTS[theme]) ?? '', { picture: 'rattle' });
  });
  events.on('lightMoved', ({ to }) => {
    audio.play(to === 'hero' ? 'lightTaken' : 'lightGiven');
    haptic('light');
    if (to === 'back') return say('The light went back', 'It stays in its own cave');
    const { trip } = useGame.getState().game;
    if (trip?.plan.rooms[trip.room]!.gates) audio.play('rootsMove');
  });
  events.on('budOpened', () => {
    audio.play('lightGiven');
    haptic('light');
  });
  events.on('budClosed', () => audio.play('lightGone'));
  events.on('foeDazzled', ({ foe }) => {
    audio.play('solved');
    haptic('medium');
    if (foe.captain)
      say(`${captainInfo(foe.captain.id).name} sees nothing`, 'Strike now, it hurts much more', {
        picture: foe.captain.id,
      });
  });
  const BELL_CUES = { sun: 'bellSun', moon: 'bellMoon', star: 'bellStar', drop: 'bellDrop' } as const;
  events.on('bellRung', ({ stroke, sign, sung }) => {
    if (stroke === 'alarm' || stroke === 'tide') {
      audio.play(stroke === 'alarm' ? 'bellAlarm' : 'bellTide');
      return haptic(stroke === 'alarm' ? 'heavy' : 'medium');
    }
    if (sign) audio.play(BELL_CUES[sign]);
    haptic(stroke === 'wrong' ? 'medium' : 'light');
    if (stroke !== 'wrong') return;
    audio.play('bellWrong');
    // The first bell of a song that rings too late still counts.
    say(
      'Not that one yet',
      sung
        ? 'The song begins again, and this was its first bell'
        : 'The windows show the order, from left to right',
    );
  });
  events.on('lensTurned', ({ isFight }) => {
    audio.play(isFight ? 'lensSwings' : 'lensTurns');
    haptic(isFight ? 'medium' : 'light');
  });
  events.on('lockLit', ({ isLit }) => {
    audio.play(isLit ? 'lockLit' : 'lightGone');
    if (isLit) haptic('medium');
  });
  events.on('amberMelted', ({ isDoor }) => {
    audio.play('amberMelts');
    haptic('success');
    if (isDoor) say('There was a door behind the amber', 'Somebody did not want it to be found');
  });
  events.on('foeBurns', () => audio.play('burns'));
  events.on('shieldMelted', () => {
    audio.play('amberMelts');
    haptic('medium');
  });
  events.on('coatMelted', ({ foe }) => {
    audio.play('amberMelts');
    audio.play('solved');
    haptic('heavy');
    const { id } = foe.captain!;
    say('The amber is gone', 'Strike now, it hurts much more', { picture: id });
  });
  events.on('coatHardens', ({ foe }) => {
    audio.play('amberGrows');
    say('The amber is back', 'Strike a lens, and sunlight melts it again', { picture: foe.captain!.id });
  });
  events.on('campFound', ({ isNew }) => {
    audio.play('campfire');
    haptic('success');
    say(
      'A campfire',
      isNew ? 'All hearts are back, and your next visit can start here' : 'All hearts are back',
    );
  });
  events.on('drumBeat', () => audio.play('drum'));
  events.on('copiesMade', () => audio.play('ghosts'));
  events.on('copyFades', () => audio.play('ghosts'));
  events.on('copiesGone', ({ foe }) =>
    say(`${captainInfo(foe.captain!.id).name} is alone`, 'Strike now, it hurts much more', {
      picture: foe.captain!.id,
    }),
  );
  events.on('tunBroken', () =>
    say('The hammer is stuck', 'Strike now, it hurts much more', { picture: 'grumm' }),
  );
  events.on('roomCleared', ({ room }) => {
    const { trip } = useGame.getState().game;
    audio.play('fanfare');
    audio.setHeat(0.1);
    if (!trip) return;
    if (trip.plan.rooms[room]!.kind === 'throne')
      return say(`${captainInfo(captainOf(trip.id)).name} fell`, 'Open its chest');
  });
  events.on('boostTaken', () => {
    const { trip, player } = useGame.getState().game;
    if (trip?.plan.rooms[trip.room]!.level === 1 && !player.hunts.conquered.length)
      say('The next door is open', 'Go on, or go up with what you have');
  });
  events.on('hoardOpened', ({ gems, coins }) => {
    audio.play('chest');
    audio.play('gem');
    haptic('success');
    say('Its treasure is yours', `${gems} gems and ${coins} coins`, { picture: 'gem' });
  });
  events.on('swung', () => audio.play('swing'));
  events.on('perfectStrike', () => {
    audio.play('perfect');
    haptic('medium');
  });
  events.on('struck', ({ blocked }) => {
    audio.play(blocked ? 'forge' : 'hit');
    if (!blocked) audio.play('bones');
    haptic('light');
  });
  events.on('foeStrikes', ({ foe, blow }) => {
    if (blow.half) return audio.play('snap');
    const casts = foe.kind === 'mage' || foe.captain?.id === 'whisper';
    audio.play(casts ? 'magic' : foe.captain ? 'crash' : 'swing');
  });
  events.on('foeFalls', ({ foe }) => {
    if (!foe.isBoss) return;
    audio.play('crash');
    haptic('heavy');
  });
  events.on('tripEnded', ({ safe }) => {
    audio.setHeat(0);
    audio.play(safe ? 'morning' : 'hurt');
  });
}

/** Whether crickets sing instead of birds. */
export const isNight = () => {
  const { hour } = useGame.getState().game.player.energy;
  return hour > 0.7 && hour < 0.95;
};
