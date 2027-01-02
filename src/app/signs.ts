import type { PictureId } from '../assets/pictures';
import {
  dungeonInfo,
  ELDER,
  ELDERS,
  FIND_LEVELS,
  entries,
  GOODS,
  GREAT_FIRES,
  helperInfo,
  isDungeon,
  JOBS,
  LANDMARKS,
  livestockInfo,
  pieceInfo,
  questInfo,
  repairInfo,
  SCOUT,
  total,
  TRADER,
  VILLAGE,
  WAYS,
  type DeedId,
  type WoodId,
  type DungeonId,
  type FireId,
  type Goods,
  type LandmarkId,
  type QuestId,
} from '../core/data';
import type { Game } from '../core/game';
import { siteName, type BuildState } from '../core/home/crew';
import { isHelper } from '../core/home/deepMine';
import type { Helper } from '../core/home/helpers';
import { whoIn, type Barn } from '../core/home/livestock';
import type { Station } from '../core/home/works';
import { inWords, lowerFirst } from './feedback';
import { dungeonPicture, FIRE_PICTURES, landmarkPicture, STUCK, upperFirst } from './names';
import { barnSign, buildSign, campSign, fireSign } from './overlay';

/** What a sign in the world, or on the map, tells to whoever taps it. */
export interface SignWords {
  picture: PictureId;
  name: string;
  /** Why it is there, and what the player can do about it. Empty for the quest, where the next step says it. */
  why: string;
  /** What it still needs. */
  goods?: Goods;
  /** An open quest that leads here. */
  quest?: QuestId | undefined;
}

/** The signs of the quest: at the edge of the page or above its goal, and the arrow in the world. */
const QUEST_SIGNS = ['edge', 'goal'];

/** The first open quest for one of these deeds. */
const questFor = ({ player: { quests } }: Game, ...deeds: DeedId[]): QuestId | undefined =>
  deeds.map((deed) => quests.open.find((id) => questInfo(id).deed === deed)).find((id) => id !== undefined);

/** Whether the player can choose it now. In the first chapters only some quests show. */
export function canFollow({ player: { quests } }: Game, id: QuestId): boolean {
  return id !== quests.pinned && (quests.chapter === null || quests.offered.includes(id));
}

/** Words for the sign with this name in the overlay. Null for everything that is no sign, or that is gone. */
export function aboutSign(name: string, game: Game): SignWords | null {
  const { home, player } = game;
  if (QUEST_SIGNS.includes(name)) {
    const { id, icon, text, count, of } = player.quests.current;
    return { picture: icon, name: of > 1 ? `${text} ${count}/${of}` : text, why: '', quest: id };
  }
  if (name === 'news-edge') {
    const calls = home.surprises.calling?.id;
    return calls ? aboutPlace(calls === 'storm' ? 'wreck' : calls, game) : null;
  }
  if (name.startsWith('far-')) return aboutPlace(name.slice(4), game);
  return aboutPlace(name, game) ?? aboutSomeone(name, game) ?? aboutWork(name, game);
}

// ---------- Places ----------

function aboutPlace(name: string, game: Game): SignWords | null {
  const { home, player } = game;
  const { surprises, boat, dock } = home;
  if (name in LANDMARKS) return aboutLandmark(name as LandmarkId, game);
  if (name.startsWith('fire-') && name.slice(5) in GREAT_FIRES)
    return aboutFire(name.slice(5) as FireId, game);
  if (name.startsWith('elder-')) return aboutElder(name.slice(6) as WoodId, game);
  if (name.startsWith('bone-')) return aboutBones(game);
  const dungeon = name.replace('dungeon-', '');
  if (isDungeon(dungeon)) return aboutDungeon(dungeon, game);
  switch (name) {
    case 'hero':
      return { picture: 'map', name: 'You are here', why: 'The arrow points the way you look.' };
    case 'house':
      return { picture: 'house', name: 'Your house', why: 'You sleep here, and the day begins here.' };
    case 'camp':
      return { picture: 'campfire', name: 'Your camp', why: 'You can build around every campfire.' };
    case 'dock-price':
      return {
        picture: 'dock',
        name: 'The dock',
        why: 'Bring this to build it. Then you can make a raft and go to sea.',
        goods: dock.left,
        quest: questFor(game, 'dock'),
      };
    case 'house-price':
      return {
        picture: 'house',
        name: 'Your new house',
        why: 'You planned a house here. Bring the wood, and it is built while you stand beside it.',
        goods: { wood: home.plan.woodLeft },
      };
    case 'repair-price':
      return home.repairs.near && aboutLandmark(home.repairs.near, game);
    case 'fire-price':
      return aboutFire(home.greatFireHere.id, game);
    case 'boat': {
      if (!boat.id) return null;
      const why = boat.damaged
        ? 'A storm damaged it, so it sails slowly. Repair it from the beach.'
        : 'It waits for you here. Stand beside it to go on board.';
      return { picture: boat.id, name: `Your ${boat.info.name.toLowerCase()}`, why };
    }
    case 'wreck':
      return {
        picture: 'flotsam',
        name: 'The wreck on the beach',
        why: 'The storm washed it ashore. Break the crates open, and keep what is inside.',
        quest: questFor(game, 'salvage'),
      };
    case 'treasure':
      return {
        picture: 'treasuremap',
        name: 'Buried treasure',
        why: 'Your treasure map marks this place. Go to the cross and dig it up.',
        quest: questFor(game, 'dig'),
      };
    case 'village':
      return {
        picture: 'village',
        name: VILLAGE.name,
        why: `A village where you can trade. Go to ${TRADER.name}, at the striped stall on the square.`,
        quest: questFor(game, 'village', 'trade'),
      };
    case 'trader': {
      const { today } = surprises.trader;
      const gift = today?.gift ? ' There is a gift for you too!' : '';
      return {
        picture: 'trader',
        name: `${TRADER.name} trades here`,
        why: `Sell nearly everything for coins, from wood to warm meals, and swap or buy what you need. Walk up to the stall.${gift}`,
        quest: questFor(game, 'trade'),
      };
    }
    case 'stone':
      return {
        picture: 'waystone',
        name: 'An old stone',
        why: 'It showed you the land around it. You can move here quickly.',
      };
    case 'cow':
    case 'hen':
    case 'sheep': {
      const { herd } = livestockInfo(name);
      return {
        picture: name,
        name: name === 'cow' ? 'Cows' : `Wild ${herd.toLowerCase()}`,
        why: `${herd} live in this meadow. You can catch them and keep them at home.`,
        quest: questFor(game, name === 'cow' ? 'milk' : `catch${name}`),
      };
    }
    case 'unknown':
      return {
        picture: 'map',
        name: 'Something old',
        why: 'Nobody knows what stands here. Go and find out!',
        quest: player.quests.open.find((id) => id === 'landmarks'),
      };
    case 'unknown-land':
      return { picture: 'map', name: 'Land in the mist', why: 'Your boat can reach it. Sail there!' };
    default:
      break;
  }
  const camp = home.camps.used.find((one) => campSign(one) === `far-${name}`);
  if (!camp) return null;
  return {
    picture: camp.bed ? 'house' : 'campfire',
    name: camp.bed ? 'Your house' : 'Your camp',
    why: 'You can build inside the line around this campfire.',
  };
}

function aboutLandmark(id: LandmarkId, game: Game): SignWords {
  const { repairs, crew } = game.home;
  const { gives, gift, steps } = repairInfo(id);
  const about = { picture: landmarkPicture(id), name: LANDMARKS[id].name };
  if (repairs.isDone(id)) return { ...about, why: `You brought it back to life. ${gift}.` };
  const quest = questFor(game, `mend:${id}`);
  const build = crew.of(id);
  if (build) return { ...about, why: whoBuilds(game, build), quest };
  const left = repairs.needs(id);
  const step = steps[repairs.stepOf(id)];
  const now = step && 'label' in step ? ` Next: ${lowerFirst(step.label)}.` : ' Bring this:';
  return { ...about, why: `A ruin. Repair it for ${lowerFirst(gives)}.${now}`, goods: left, quest };
}

function aboutElder(id: WoodId, game: Game): SignWords | null {
  const elder = game.home.elders.list.find((one) => one.id === id);
  if (!elder) return null;
  const { name, needs } = ELDERS[id];
  const wood = GOODS[id].name.toLowerCase();
  const why = !game.player.meets(needs)
    ? `The oldest tree of its kind. You can cut heartwood here from woodcutting ${needs.level}.`
    : elder.left
      ? `Has ${elder.left} of ${ELDER.holds} pieces of heartwood, and gives ${wood} too. One grows back every night.`
      : 'Its heart is empty. One piece of heartwood grows back every night.';
  return { picture: `elder-${id}`, name, why, quest: questFor(game, 'elders', 'heartwood') };
}
function aboutBones(game: Game): SignWords {
  const open = game.player.meets(FIND_LEVELS.bones);
  return {
    picture: 'bones',
    name: 'Old bones',
    why: open
      ? 'Something huge lies in the ground here. Dig it out, and it goes to the village.'
      : `Something huge lies in the ground here. Dig it out from mining ${FIND_LEVELS.bones.level}.`,
    quest: questFor(game, 'bones'),
  };
}

function aboutDungeon(id: DungeonId, game: Game): SignWords {
  const { dungeons, crew } = game.home;
  const { name, difficulty, rooms } = dungeonInfo(id);
  const about = { picture: dungeonPicture(id), name: `${name}, difficulty ${difficulty}` };
  const isWon = game.player.hunts.isWon(id);
  if (isWon)
    return { ...about, why: 'You beat its captain. Go down again for more gems, coins and rare parts.' };
  if (dungeons.open.has(id))
    return {
      ...about,
      why: `The way down is clear. Behind ${rooms - 1} rooms of skeletons its captain sits on a treasure.`,
      quest: questFor(game, 'dungeon'),
    };
  const build = crew.of(id);
  const digs = build && crew.isGoing(build);
  if (build)
    return {
      ...about,
      why: digs
        ? `${build.by ? helperInfo(build.by).name : SCOUT.name} clears the rubble, also while you are away. Gems make it faster.`
        : `${SCOUT.name} clears the rubble here after the other way down. Gems make it faster.`,
      quest: questFor(game, 'cleared'),
    };
  const why = dungeons.canClear(id)
    ? 'Rubble blocks the way down. Tap its button, and a helper clears it. Without one, Rattle does.'
    : `Rubble blocks the way down. Beat a dungeon of difficulty ${dungeonInfo(dungeons.before(id)).difficulty} first.`;
  return { ...about, why, quest: questFor(game, 'cleared') };
}

function aboutFire(id: FireId, game: Game): SignWords {
  const fire = game.home.greatFires.of(id);
  const { name, gift, gives } = fire.info;
  const about = { picture: FIRE_PICTURES[id], name };
  if (fire.isLit) return { ...about, why: `It burns again! ${gift}.` };
  if (!fire.isOpen)
    return { ...about, why: 'It went out long ago, and sleeps until the fire at home burns.' };
  const quest = questFor(game, id === 'home' ? 'fire' : `fire:${id}`);
  const folk = fire.folkNeeded;
  const now =
    total(fire.left) || !folk
      ? fire.now?.text
      : `it waits for ${folk} more ${folk === 1 ? 'neighbour' : 'neighbours'}`;
  return {
    ...about,
    why: `Light it again for ${lowerFirst(gives)}. Next: ${lowerFirst(now ?? '')}.`,
    goods: fire.left,
    quest,
  };
}

// ---------- People ----------

function aboutSomeone(name: string, game: Game): SignWords | null {
  if (name === 'scout' || name === 'scout-edge')
    return {
      picture: 'rattle',
      name: SCOUT.name,
      why: 'A little skeleton that wants to show you something. Walk after it. It waits for you.',
      quest: questFor(game, 'cleared', 'dungeon'),
    };
  const { strangers, folk, helpers } = game.home;
  const caller = [...strangers.list, ...folk.campers].find(({ id }) => name === `stranger-${id}`);
  if (caller)
    return {
      picture: caller.id,
      name: caller.name,
      why: caller.promised
        ? 'Waits for a house with a free bed near you.'
        : 'Camps here, and has something to ask you. Go there and talk.',
      quest: questFor(game, ...(isHelper(caller.id) ? (['meet'] as const) : ([`met:${caller.id}`] as const))),
    };
  const neighbor = folk.living.find(({ id }) => name === `folk-${id}`);
  if (neighbor)
    return {
      picture: neighbor.id,
      name: neighbor.name,
      why: 'Asked for this, and you have it! Go there and hand it over.',
      goods: folk.costOf(neighbor),
    };
  const helper = helpers.find(({ owner }) => name === `helper-${owner}`);
  return helper ? { picture: helper.id, name: helper.name, why: `${helperDoes(helper)}.` } : null;
}

/** What a helper does now, and what the player can do about it. */
export function helperDoes({ name, activity }: Helper): string {
  switch (activity.what) {
    case 'free':
      return `Can fetch something. Walk up to ${name} and choose`;
    case 'out':
      return `Went ${WAYS[activity.way].words} for you`;
    case 'haul':
      return `Is back. Walk up to ${name} and take it`;
    case 'build':
      return isDungeon(activity.at)
        ? `Clears the way into ${siteName(activity.at)}`
        : `Builds at ${siteName(activity.at)}`;
    case 'mine':
      return activity.waits ? 'Waits at the mine: the cart is full' : 'Digs in the Deep Mine';
    case 'care': {
      const herds = activity.whose.map((who) => livestockInfo(who).herd.toLowerCase());
      return activity.why
        ? `With your animals. ${STUCK[activity.why]}`
        : `Looks after your ${inWords(herds)}`;
    }
    case 'sleep':
      return activity.tired ? 'Asleep. Sleep too, and there is more to choose from' : 'Asleep, like you';
  }
}

// ---------- What is at work ----------

function aboutWork(name: string, game: Game): SignWords | null {
  const { works, crew, hearths, livestock } = game.home;
  const station = works.list.find(({ key }) => name === `works-${key}`);
  if (station) return aboutStation(station);
  const build = crew.list.find(({ id }) => name === buildSign(id));
  if (build && isDungeon(build.id)) return aboutDungeon(build.id, game);
  if (build) return { picture: 'hammer', name: upperFirst(siteName(build.id)), why: whoBuilds(game, build) };
  const hearth = hearths.list.find((one) => name === fireSign(one));
  if (hearth)
    return {
      picture: 'campfire',
      name: hearth.wood ? 'Your fire burns low' : 'Your fire is out',
      why: hearth.wood
        ? 'Stand beside it and put wood on it. Without a fire you cannot sleep or cook here.'
        : 'Bring wood and light it again. Until then you cannot sleep or cook here.',
    };
  const barn = livestock.barns.find((one) => name === barnSign(one));
  return barn ? aboutBarn(barn, game) : null;
}

const WORKS_AT = { furnace: 'furnace', mill: 'mill', loom: 'loom' } as const;
function aboutStation({ id, work: { queue, out } }: Station): SignWords | null {
  const [first] = queue;
  const good = first ? JOBS[first].gives : out[0];
  if (!good) return null;
  const what = GOODS[good].name.toLowerCase();
  const name = upperFirst(id === 'mill' ? 'the red mill' : `your ${id}`);
  const more = queue.length > 1 ? ` ${queue.length - 1} more after that.` : '';
  return {
    picture: WORKS_AT[id],
    name,
    why: first
      ? `It makes ${what} now.${more} Go there to add more.`
      : `The ${what} is done, but there is no room for it. Use some, or make more room at the chest.`,
  };
}

function aboutBarn(barn: Barn, { home: { livestock } }: Game): SignWords {
  const who = whoIn(barn);
  const { herd, home, gives, loves } = livestockInfo(who);
  const { goods } = livestock.chores(barn);
  const why = goods
    ? `${goods} ${GOODS[gives].name.toLowerCase()} ${goods === 1 ? 'waits' : 'wait'} for you. Go there to take it.`
    : `They are hungry. Fill the trough with crops. They like ${GOODS[loves].name.toLowerCase()} best.`;
  return { picture: who, name: `Your ${herd.toLowerCase()}, ${lowerFirst(pieceInfo(home).name)}`, why };
}

function whoBuilds({ home: { helpers } }: Game, { by }: BuildState): string {
  if (by) return `${helperInfo(by).name} builds here now, also while you are away. Come back later.`;
  return helpers.length
    ? 'Everything is there. It waits until a helper has time.'
    : 'Everything is there, but it takes a helper to build. Somebody in the woods may want to help.';
}

/** Without what is not needed any more. */
export const stillNeeded = (goods: Goods = {}): Goods =>
  Object.fromEntries(entries(goods).filter(([, n]) => n > 0));
