import {
  DUNGEON_IDS,
  dungeonInfo,
  ARMOUR_SLOTS,
  CAPTAIN_IDS,
  captainInfo,
  BEST_RANK,
  CROPS,
  FAVORS,
  FOLK_IDS,
  folkInfo,
  GOODS,
  folkOf,
  farQuest,
  isFarQuest,
  GREAT_FIRES,
  HOLD,
  ISLE_IDS,
  itemInfo,
  SUIT_IDS,
  suitInfo,
  ISLET_IDS,
  LANDMARK_IDS,
  LANDMARKS,
  LAYERS,
  mealInfo,
  MILLING,
  outerName,
  questInfo,
  ROCKS,
  SKILLS,
  SMELT,
  TIMBER,
  repairInfo,
  stationInfo,
  TIER,
  CURIOS,
  CURIO_IDS,
  ELDERS,
  FIND_LEVELS,
  WOOD_IDS,
  VILLAGE_STEPS,
  wareInfo,
  WAYSTONES,
  type FireId,
  type FireQuest,
  type FireStep,
  type FolkId,
  type IsleId,
  type Goods,
  type LandmarkId,
  type OreId,
  type OuterId,
  type QuestId,
  type RepairStep,
  type SkillId,
  type Tier,
} from '../data';
import { levelOf } from '../rules/skills';
import { stateOf } from '../rules/houses';
import type { HomeSim } from './home';
import { landAt } from './sea';

/** The quests of a far island that are steps of its Great Fire, in their order. */
const FIRE_STEPS: readonly FireQuest[] = ['clear', 'hearth', 'build', 'crown', 'pyre', 'light'];

const lowerFirst = (text: string) => text.replace(/^./, (c) => c.toLowerCase());

/** One line of the checklist of a quest. */
export interface Todo {
  text: string;
  done: boolean;
  /** What has to be brought, as far as it is not there yet. */
  goods?: Goods;
  /** How far the player is, for something that takes more than one time. */
  count?: number;
  of?: number;
}

/** Everything that belongs to a quest, with what is done already. Empty when there is only one thing to do. */
export function todoOf(home: HomeSim, id: QuestId): Todo[] {
  const { player, pieces, explorer, repairs, greatFires, greatFire, folk, plants, works, village, mine } =
    home;
  const { gear, stock, quests, hunts } = player;
  const { count, of } = quests.quest(id);
  const line = (text: string, done: boolean): Todo => ({ text, done });
  const counted = (text: string, n: number, all: number): Todo => ({
    text,
    done: n >= all,
    count: Math.min(n, all),
    of: all,
  });
  const reached = (ids: readonly OuterId[]) => ids.map((o) => line(outerName(o), plants.outer[o].known));

  if (isFarQuest(id)) return farOf(farQuest(id));
  switch (id) {
    case 'heartwood':
      return [
        line('Find an elder tree', quests.did('elders')),
        line(`Reach woodcutting ${FIND_LEVELS.elder.level}`, player.meets(FIND_LEVELS.elder)),
        line('Cut a piece out of its heart', false),
      ];
    case 'elders':
      return WOOD_IDS.map((wood) =>
        line(
          ELDERS[wood].name,
          home.elders.list.some((elder) => elder.id === wood && elder.found),
        ),
      );
    case 'mammoth':
      return home.bones.list.map(({ info, isOut }) => line(`${info.name}: ${lowerFirst(info.where)}`, isOut));
    case 'bones':
      return [
        line(`Reach mining ${FIND_LEVELS.bones.level}`, player.meets(FIND_LEVELS.bones)),
        line('Find them in the Mill Meadows', quests.did('bonesseen')),
        line('Dig until they are out of the ground', false),
      ];
    case 'curios':
      return CURIO_IDS.map((curio) => {
        const had = player.finds.curios.includes(curio);
        return line(had ? CURIOS[curio].name : 'Something old', had);
      });
    case 'geode':
      return [line('Mine large deposits', quests.did('geode')), line('Break it open at the anvil', false)];
    case 'mendLighthouse':
      return repairOf('lighthouse');
    case 'cove':
      return VILLAGE_STEPS.map(({ name, trades }) => counted(name, village.trades, trades));
    case 'mendMill':
      return repairOf('mill');
    case 'mendOak':
      return repairOf('oak');
    case 'mendMine':
      return repairOf('mine');
    case 'mendWreck':
      return repairOf('wreck');
    case 'setstone':
      return [
        line('Bring a stone up from the mine', quests.did('cart') && mine.knownStones.length > 0),
        line('Forge a ring or a necklace', player.items.jewels.length > 0),
        line('Set it at the anvil', false),
      ];
    case 'layer2':
    case 'layer4':
    case 'layer7':
      return LAYERS.slice(0, of).map(({ name }, i) =>
        line(i <= mine.open ? name : 'Nobody knows what comes here', i < mine.open),
      );
    case 'embers':
    case 'hearth':
    case 'bowl':
    case 'pillars':
    case 'pyre':
    case 'light':
      return fireOf('home', (questInfo(id).of ?? 1) - 1);
    case 'eggs':
      return [
        line('Build a hen house', pieces.has('henhouse')),
        line(
          'Fill the trough',
          pieces.barns.some(
            ({ id: barn, barn: { feed, animals } }) =>
              barn === 'henhouse' && (feed > 0 || animals.some((hen) => hen.left || hen.ready)),
          ),
        ),
        counted('Collect eggs', count, of),
      ];
    case 'catchhen':
      return [
        line('Build a hen house', pieces.has('henhouse')),
        line('Grab a wild hen', player.quests.did('catchhen') || !!home.catching.carried),
        line('Carry it into the pen', false),
      ];
    case 'sheep':
      return [
        line('Build a sheepfold', pieces.has('sheepfold')),
        line('Walk wild sheep into the pen', player.quests.did('catchsheep')),
        counted('Shear wool', count, of),
      ];
    case 'homecow':
      return [
        line('Build a cow shed', pieces.has('cowshed')),
        line('Throw a lasso around a wild cow', !!home.catching.led),
        line('Lead it into the pen', false),
      ];
    case 'deerhunt':
    case 'henhunt':
    case 'deer':
      return [
        line('Make a bow', player.gear.bow > 0),
        line('Carry arrows', stock.arrows > 0),
        line(
          id === 'deer'
            ? 'Hit a deer or a stag'
            : id === 'henhunt'
              ? 'Hit a wild hen'
              : 'Start a hunt far from home',
          false,
        ),
      ];
    case 'homePoppy':
      return wishesOf('poppy');
    case 'homeTorben':
      return wishesOf('torben');
    case 'homeWren':
      return wishesOf('wren');
    case 'helper':
      return [
        line(
          'A house where nobody lives',
          pieces.rooms.some((room) => stateOf(room, pieces.list) === 'empty'),
        ),
        line('A bed inside', false),
      ];
    case 'landmarks': {
      const { found } = explorer;
      const missing = LANDMARK_IDS.length - found.length;
      // Those that are still out there stay a surprise.
      const rest = missing ? [line(`${missing} still to find`, false)] : [];
      return [...found.map((l) => line(LANDMARKS[l].name, true)), ...rest];
    }
    case 'stones':
      return explorer.stones.map((id) => line(WAYSTONES[id].name, true));
    case 'restored':
      return LANDMARK_IDS.map((l) => line(LANDMARKS[l].name, repairs.isDone(l)));
    case 'islets':
      return reached(ISLET_IDS);
    case 'isles':
      return reached(ISLE_IDS);
    case 'friends':
    case 'allfriends': {
      // Who did not come back yet stays a surprise.
      const known = FOLK_IDS.filter((f) => folk.neighbor(f) || quests.did(`met:${f}`));
      const rest = FOLK_IDS.length - known.length;
      return [
        ...known.map((f) =>
          counted(`Hearts with ${folkInfo(f).name}`, folk.neighbor(f)?.hearts ?? 0, FAVORS.hearts.length),
        ),
        ...(rest ? [line(`${rest} still to find`, false)] : []),
      ];
    }
    case 'fourfires':
      return greatFires.list.map(({ info, step, isLit, isFound }) => {
        if (!isFound) return line(`An old fire on ${info.isle}`, false);
        return isLit ? line(info.name, true) : counted(info.name, step, info.steps.length);
      });
    case 'hunt':
      return CAPTAIN_IDS.map((c) => line(nameOf(c), hunts.rankOf(c) > 0));
    case 'golden':
      return CAPTAIN_IDS.map((c) => line(nameOf(c), hunts.rankOf(c) >= BEST_RANK));
    case 'dungeons':
      return DUNGEON_IDS.map((id) => {
        const { name, difficulty } = dungeonInfo(id);
        const isKnown = home.dungeons.known.includes(id) || hunts.isWon(id);
        return line(isKnown ? name : `Difficulty ${difficulty}`, hunts.isWon(id));
      });
    case 'dock':
      return [{ text: 'Bring', done: false, goods: leftOf(home.dock.left) }];
    case 'smelt':
      return [line('Build a furnace', pieces.has('furnace')), counted('Smelt copper bars', count, of)];
    case 'secondfurnace':
      return [
        counted('Make your furnace larger', works.levels.furnace, stationInfo('furnace').upgrades.length),
        line('Build one at another campfire', false),
      ];
    case 'forge':
      return [line('Build an anvil', pieces.has('anvil')), line('Forge something from copper', false)];
    case 'betteranvil':
      return [line('Build an anvil', pieces.has('anvil')), line('Make it better', false)];
    case 'oak':
      return [
        level('woodcutting', TIMBER.oak.needs!.level),
        line('Forge a copper axe', gear.axe >= TIER.copper),
        line('Fell an oak', false),
      ];
    case 'willow':
      return [
        level('woodcutting', TIMBER.willow.needs!.level),
        line('Forge a bronze axe', gear.axe >= TIER.bronze),
        line('Fell a willow', false),
      ];
    case 'amberwood':
      return [
        level('woodcutting', TIMBER.amberwood.needs!.level),
        line('Forge an iron axe', gear.axe >= TIER.iron),
        line('Fell an amber tree', false),
      ];
    case 'blossom':
      return [
        level('woodcutting', TIMBER.blossom.needs!.level),
        line('Forge an iron axe', gear.axe >= TIER.iron),
        line('Fell a tree on Blossom Isle', false),
      ];
    case 'bronze':
      return [
        level('mining', ROCKS.tin.needs!.level),
        line('Mine tin', quests.did('tin')),
        ...forged('tin', 'pick', TIER.bronze),
        line('Forge something from bronze', false),
      ];
    case 'iron':
      return [
        level('mining', ROCKS.iron.needs!.level),
        line('Forge a bronze pickaxe', gear.pick >= TIER.bronze),
        line('Mine iron', false),
      ];
    case 'gold':
      return [
        level('mining', ROCKS.gold.needs!.level),
        line('Forge an iron pickaxe', gear.pick >= TIER.iron),
        line('Mine gold on the Golden Coast', false),
      ];
    case 'crystal':
      return [
        level('mining', ROCKS.crystal.needs!.level),
        line('Forge a steel pickaxe', gear.pick >= TIER.steel),
        line('Break ice crystal in Frostfell', false),
      ];
    case 'steel':
      return [...forged('steel', 'pick', TIER.steel), line('Forge something from steel', false)];
    case 'frostpine':
      return [
        level('woodcutting', TIMBER.frostpine.needs!.level),
        line('Forge a steel axe', gear.axe >= TIER.steel),
        line('Fell a tall white pine in Frostfell', false),
      ];
    case 'starwood':
      return [
        level('woodcutting', TIMBER.starwood.needs!.level),
        line('Forge an embersteel axe', gear.axe >= TIER.embersteel),
        line('Fell a tree beside a crater', false),
      ];
    case 'star':
      return [
        level('mining', ROCKS.star.needs!.level),
        line('Forge an embersteel pickaxe', gear.pick >= TIER.embersteel),
        line('Break a star in the Highlands', false),
      ];
    case 'embersteel':
      return [
        line('Light the Great Fire', greatFire.isLit),
        ...forged('embersteel', 'pick', TIER.embersteel),
        line('Forge something from embersteel', false),
      ];
    case 'starmetal':
      return [...forged('starmetal', 'pick', TIER.starmetal), line('Forge something from starmetal', false)];
    case 'froststeel':
      return [
        ...forged('froststeel', 'pick', TIER.froststeel),
        line('Forge something from froststeel', false),
      ];
    case 'soup': {
      const cooked = stock.count('carrotsoup') > 0;
      const needed = mealInfo('carrotsoup').cost.carrot!;
      return [
        cooked ? line('Harvest carrots', true) : counted('Harvest carrots', stock.count('carrot'), needed),
        line('Cook them at a campfire', cooked),
        line('Eat the soup', false),
      ];
    }
    case 'bread': {
      const { flour } = mealInfo('bread').cost;
      const ground = stock.count('flour');
      return [
        line(`Reach farming level ${CROPS.wheat.level}`, home.fields.knows('wheat')),
        line('Repair the red mill', repairs.isDone('mill')),
        line('Harvest wheat', stock.has(MILLING.needs) || ground > 0 || works.coming('flour') > 0),
        counted('Grind flour at the mill', ground, flour!),
        line('Bake it at your fire', false),
      ];
    }
    case 'armor':
      return suitInfo('metal4').items.map((id) => line(itemInfo(id).name, player.items.hasLike(id)));
    case 'leather':
      return suitInfo('leather2').items.map((id) => line(itemInfo(id).name, player.items.hasLike(id)));
    case 'robe':
      return suitInfo('cloth4').items.map((id) => line(itemInfo(id).name, player.items.hasLike(id)));
    case 'jewel':
      return smithed('gold', itemInfo('minerring').forge!.needs[0]!.level);
    case 'stand': {
      const { chest, suit, suits } = player.items;
      const inChest = Math.max(
        ...SUIT_IDS.map(
          (id) => suitInfo(id).items.filter((item) => chest.some((copy) => copy.id === item)).length,
        ),
      );
      return [
        line('Make five pieces of one kind', !!suit || suits.length > 0),
        line(
          'Build a gear chest',
          pieces.list.some((piece) => piece.id === 'gearchest'),
        ),
        counted('Put the suit in the chest', inChest, ARMOUR_SLOTS.length),
        line('Choose its stand at the chest', false),
      ];
    }
    default:
      return [];
  }

  function level(skill: SkillId, needed: number): Todo {
    return counted(`${SKILLS[skill].name} level`, levelOf(player.xp[skill]).level, needed);
  }
  /** What a metal takes from the ore to the hand. */
  function forged(ore: OreId, ware: 'pick', tier: Tier): Todo[] {
    return [...smithed(ore, wareInfo(ware).tiers[tier]!.level ?? 1), level('carrying', HOLD[tier])];
  }
  function smithed(ore: OreId, smithing: number): Todo[] {
    const { gives, level: melting } = SMELT[ore];
    return [
      level('smelting', melting),
      line(`Smelt a ${GOODS[gives].name.toLowerCase()}`, stock.count(gives) > 0),
      level('smithing', smithing),
    ];
  }

  function repairOf(place: LandmarkId): Todo[] {
    const now = repairs.stepOf(place);
    const isBuilding = !!home.crew.of(place);
    return repairInfo(place).steps.flatMap((step, i) => {
      const isDone = i < now;
      const work = workOf(step, isDone || (i === now && isBuilding), i === now ? repairs.needs(place) : null);
      return 'bring' in step ? [work, line('A helper builds with it', isDone)] : [work];
    });
  }
  function farOf({ isle, quest }: { isle: IsleId; quest: FireQuest }): Todo[] {
    const [one, two] = folkOf(isle) as [FolkId, FolkId];
    const step = FIRE_STEPS.indexOf(quest);
    if (step >= 0) return fireOf(isle, step);
    if (quest === 'home1') return wishesOf(one);
    if (quest === 'home2') return wishesOf(two);
    const sail = [
      line('A ship that crosses the sea', home.boat.built && home.boat.info.reach === Infinity),
      line(`Land on ${GREAT_FIRES[isle].isle}`, plants.outer[isle].known),
    ];
    if (quest === 'find') return [...sail, line('Look for the old ruin', false)];
    if (quest !== 'settle') return [];
    const rooms = pieces.rooms.filter((room) => {
      const [x, z] = room.squares[0]!;
      return landAt({ x, z }) === isle;
    });
    return [line('Build a house beside a campfire there', rooms.length > 0), line('Put a bed inside', false)];
  }
  /** One step of a Great Fire, and the neighbours that it waits for. */
  function fireOf(fire: FireId, index: number): Todo[] {
    const greatFire = greatFires.of(fire);
    const step: FireStep = greatFire.info.steps[index]!;
    const isNow = greatFire.step === index;
    const work = workOf(step, greatFire.step > index, isNow ? greatFire.left : null);
    if (!step.folk) return [work];
    return [work, counted('Neighbours who live here', folk.livingOn(fire).length, step.folk)];
  }
  function wishesOf(who: FolkId): Todo[] {
    return folk.wishesOf(who).map(({ text, granted }) => line(text, granted));
  }
}

const nameOf = (id: (typeof CAPTAIN_IDS)[number]) => {
  const { name, title } = captainInfo(id);
  return `${name} ${title}`;
};
const leftOf = (left: Goods): Goods => Object.fromEntries(Object.entries(left).filter(([, n]) => n > 0));

/** Work with the button, or goods to bring. `left` is what the step still needs while it is going on. */
function workOf(step: RepairStep, isDone: boolean, left: Goods | null): Todo {
  if (!('bring' in step)) return { text: step.label, done: isDone };
  const rest = leftOf(left ?? step.bring);
  return {
    text: 'Bring',
    done: isDone || !Object.keys(rest).length,
    goods: leftOf(Object.keys(rest).length ? rest : step.bring),
  };
}
