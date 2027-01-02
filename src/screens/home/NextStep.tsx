import { useLive } from '../../app/live';
import {
  bookPage,
  CROPS,
  dungeonInfo,
  entries,
  GOODS,
  GREAT_FIRES,
  LANDMARKS,
  livestockInfo,
  pieceInfo,
  TRADER,
  VILLAGE,
  SKILLS,
  type DungeonId,
  type FireId,
  type LandmarkId,
  type LivestockId,
  type QuestId,
  type SkillId,
  type TreeFindId,
} from '../../core/data';
import type { FireSite, Landmark, Step } from '../../core/home/guide';
import type { LandId } from '../../core/rules/stock';
import { useGame } from '../../app/store';
import { siteName } from '../../core/home/crew';
import { Cost } from '../../ui/Cost';

/** What to do next for a quest, in a few words, or null when only its hint can tell. */
export function useNextStep(id: QuestId) {
  const { step, landmark } = useLive((g) => g.home.guide.next(id));
  const found = useLive((g) => g.home.explorer.found);
  if (step) return <Words step={step} />;
  return landmark && wayTo(landmark, found);
}

const dungeonName = (id: DungeonId) => dungeonInfo(id).name.replace('The', 'the');
const fireName = (id: FireId) => GREAT_FIRES[id].name.replace('The', 'the');
const placeName = (id: LandmarkId | FireSite) =>
  isFire(id) ? fireName(id.split(':')[1] as FireId) : LANDMARKS[id].name.replace('The', 'the');
const isFire = (to: string): to is FireSite => to.startsWith('fire:');
const isPlace = (to: string): to is LandmarkId | FireSite => isFire(to) || to in LANDMARKS;

const isleName = (id: LandId) => (id === 'home' ? 'Homestead Isle' : GREAT_FIRES[id].isle);
const isFound = (id: FireId) => useGame.getState().game.home.greatFires.of(id).isFound;

/** What to do for a skill that something else waits for. */
const TRAINING: Partial<Record<SkillId, string>> = {
  woodcutting: 'Fell trees',
  mining: 'Break rocks',
  smelting: 'Melt bars',
  smithing: 'Forge nails',
  crafting: 'Make arrows',
  carrying: 'Fell, mine and haul',
};
const HIDING: Record<TreeFindId, string> = {
  bees: 'Fell the tree with the bees',
  nest: 'Fell the tree with a nest in it',
  hollow: 'Fell the tree with a hollow trunk',
};
function Words({ step }: { step: Step }) {
  switch (step.do) {
    case 'get':
      return (
        <>
          Get <Cost goods={step.goods} later named={entries(step.goods).length < 3} />
        </>
      );
    case 'build':
      return `Tap Build: ${pieceInfo(step.piece).name.toLowerCase()}`;
    case 'stow':
      return step.in === 'chest'
        ? 'Your backpack is full. Walk past a chest'
        : 'Your backpack is full. Go on board';
    case 'grow':
      return `Make more room for ${GOODS[step.good].name.toLowerCase()} at the chest`;
    case 'goHome':
      return 'Go back to your camp to build';
    case 'bring':
      return `Bring it to ${isPlace(step.to) ? placeName(step.to) : `the ${step.to}`}`;
    case 'load':
      return (
        <>
          Bring <Cost goods={step.goods} later /> aboard
        </>
      );
    case 'fetch':
      return (
        <>
          Fetch <Cost goods={step.goods} later /> from {isleName(step.from)}
        </>
      );
    case 'sail':
      return `Sail to ${isleName(step.isle)}`;
    case 'work':
      // Lighting a fire already says which one.
      return step.label.includes(placeName(step.at)) ? step.label : `${step.label} at ${placeName(step.at)}`;
    case 'smelt':
      return `Tap the ${GOODS[step.bar].name.toLowerCase()}`;
    case 'light':
      return 'Light your campfire, and then sleep';
    case 'building':
      return step.by ? `${step.by} builds at ${siteName(step.at)}` : 'It waits until a helper has time';
    case 'ask':
      return `Walk up to ${step.name}, and choose what to bring`;
    case 'askLater':
      return `${step.name} is busy. Ask when that is done`;
    case 'findHelper':
      return `It takes a helper. Find ${step.name} under the smoke`;
    case 'wait':
      return step.at === 'furnace' ? 'Your bars are melting. Come back later' : `The ${step.at} is working`;
    case 'explore':
      return 'Look around while your copper melts';
    case 'improve':
      return 'Make it better at the anvil';
    case 'goCamp':
      return 'Go to a campfire without a furnace';
    case 'enlarge':
      return 'Tap the larger furnace';
    case 'sow':
      return `Choose ${GOODS[step.crop].name.toLowerCase()} at your field`;
    case 'replant':
      return `Plant ${GOODS[step.crop].name.toLowerCase()} for more seeds`;
    case 'wild':
      return `Look for wild ${GOODS[step.crop].name.toLowerCase()}`;
    case 'farm':
      return 'Stand beside your field';
    case 'fill':
      return 'Fill your watering can at the water';
    case 'ripen':
      return 'It grows now. Come back later';
    case 'morning':
      return 'Sleep. New people write in the book in the morning';
    case 'learn':
      return `Opens at ${SKILLS.farming.name.toLowerCase()} level ${CROPS[step.crop].level}`;
    case 'grind':
      return step.isOpen ? 'Tap the flour' : 'Bring your wheat to the red mill';
    case 'cook':
      return `Cook ${GOODS[step.meal].name.toLowerCase()} at a campfire`;
    case 'eat':
      return 'Tap Eat, and pick it';
    case 'full':
      return 'You are full for today. Eat it after you sleep';
    case 'forge':
      return 'Go to the anvil';
    case 'train':
      return `${TRAINING[step.skill] ?? 'Practise'} until ${SKILLS[step.skill].name.toLowerCase()} ${step.level}`;
    case 'feat':
      return `${step.text}: ${step.count.toLocaleString('en')} of ${step.of.toLocaleString('en')}`;
    case 'book':
      return `${bookPage(step.page).name}: ${step.left} more for a full page`;
    case 'nails':
      return 'Forge nails at the anvil';
    case 'crew':
      return 'Look down the mine, and send someone in';
    case 'deeper':
      return 'Your crew digs. Come back later';
    case 'props':
      return 'Bring the wood to the mine, to hold up the roof';
    case 'breakwall':
      return 'Break the wall at the mine';
    case 'emptycart':
      return 'Empty the cart at the mine';
    case 'creak':
      return 'Fell a tree, and tap it when it shakes';
    case 'glint':
      return 'Mine a deposit, and tap the piece that cracks';
    case 'hiding':
      return HIDING[step.find];
    case 'heartwood':
      return 'Tap Cut heartwood';
    case 'dig':
      return 'Tap Dig';
    case 'geode':
      return 'Mine large deposits until a round stone falls out';
    case 'opengeode':
      return 'Open your geode at the anvil';
    case 'syrup':
      return step.ready ? 'Empty the bucket of your syrup tree' : 'The bucket fills up. Come back later';
    case 'setstone':
      return 'Set the stone at the anvil';
    case 'arrows':
      return 'Make arrows at the anvil';
    case 'feathers':
      return 'Put feathers on arrows at the anvil';
    case 'runes':
      return 'Make runes at the anvil';
    case 'needle':
      return 'Make a needle at the anvil';
    case 'weave':
      return step.isOpen ? 'Tap the cloth' : 'Bring your cotton to a loom';
    case 'feed':
      return `Stand beside the ${pieceInfo(livestockInfo(step.who).home).name.toLowerCase()} and fill the trough`;
    case 'tend':
      return `Your ${livestockInfo(step.who).herd.toLowerCase()} have something for you`;
    case 'letgrow':
      return `Your ${livestockInfo(step.who).herd.toLowerCase()} are busy. Come back later`;
    case 'keeper':
      return `Stand beside the ${pieceInfo(livestockInfo(step.who).home).name.toLowerCase()} and tap Keeper`;
    case 'catch':
      return CATCH[step.who];
    case 'bringin':
      return BRING_IN[step.who];
    case 'seek':
      return `Look for ${dungeonName(step.dungeon)}. Something small may show you the way`;
    case 'clear':
      return `Clear the rubble before ${dungeonName(step.dungeon)}`;
    case 'digs':
      return `${step.by} clears the way into ${dungeonName(step.dungeon)}. Do something else meanwhile`;
    case 'descend':
      return `Go down into ${dungeonName(step.dungeon)}`;
    case 'goHunt':
      return 'Walk far from home, along the river';
    case 'hunt':
      return 'Tap Hunt';
    case 'open':
      return `${pieceInfo(step.piece).name}: ${step.lock.toLowerCase()}`;
    case 'nearWater':
      return 'Tap Build, and place a house by the water';
    case 'welcome':
      return `It waits for ${step.folk} more ${step.folk === 1 ? 'neighbour' : 'neighbours'}`;
  }
}

const CATCH: Record<LivestockId, string> = {
  hen: 'Chase a hen, and grab it when the ring closes',
  sheep: 'Walk behind the sheep. They go ahead of you',
  cow: 'Stand beside a cow and tap Lasso',
};
const BRING_IN: Record<LivestockId, string> = {
  hen: 'Carry it into the pen',
  sheep: 'Push them through the gate of the pen',
  cow: 'Lead it through the gate, into the pen',
};
const FIND: Record<LivestockId, string> = {
  hen: 'Follow the arrow to wild hens',
  sheep: 'Follow the arrow to wild sheep',
  cow: 'Go to the cows and stand beside one',
};
/** Where the arrow leads, when that says enough. */
function wayTo(landmark: Landmark, found: readonly LandmarkId[]): string | null {
  switch (landmark.type) {
    case 'plant': {
      const { plant } = landmark;
      return plant.type === 'tree'
        ? 'Fell a tree'
        : `Break a rock with ${GOODS[plant.kind].name.toLowerCase()}`;
    }
    case 'loose':
      return 'Pick up what the arrow points at';
    case 'piece':
      return `Go to your ${pieceInfo(landmark.piece.id).name.toLowerCase()}`;
    case 'dungeon':
      return `Go to ${dungeonName(landmark.id)}`;
    case 'dock':
      return 'Go to the dock';
    case 'boat':
      return 'Go on board your boat';
    case 'islet':
      return 'Sail where the arrow points';
    case 'water':
      return 'Go where the water ripples';
    case 'fire':
      return 'Go to a campfire and cook';
    case 'person':
      return 'Follow the smoke to a camp';
    case 'place':
      return found.includes(landmark.id)
        ? `Go to ${placeName(landmark.id)}`
        : 'Follow the arrow to something old';
    case 'waystone':
      return 'Follow the arrow to an old stone';
    case 'wild':
      return `Look for wild ${GOODS[landmark.crop].name.toLowerCase()}`;
    case 'herd':
      return FIND[landmark.who];
    case 'pen':
      return 'Go to the pen';
    case 'elder':
      return 'Follow the arrow to an elder tree';
    case 'bones':
      return 'Follow the arrow to old bones';
    case 'hunt':
      return 'Walk far from home, along the river';
    case 'wreck':
      return 'Break open the crates on the beach';
    case 'trader':
      return `Go to ${TRADER.name}'s stall in ${VILLAGE.name}`;
    case 'village':
      return 'Follow the arrow to the village';
    case 'treasure':
      return 'Go to the cross on your map';
    case 'greatfire':
      return isFound(landmark.fire)
        ? `Go to ${fireName(landmark.fire)}`
        : 'Follow the arrow to something old';
    case 'board':
      return `Go to the board by ${fireName(landmark.fire)}`;
    case 'plan':
    case 'home':
      return 'Go to the house';
    case 'camp':
      return 'Go back to your camp';
  }
}
