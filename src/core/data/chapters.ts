import type { QuestId, QuestIcon } from './quests';

/**
 * The first hours, told in chapters. Each one teaches one thing, and only its own quests show, with at most two
 * others to choose from. After the last one the whole list opens.
 */
export interface Chapter {
  name: string;
  icon: QuestIcon;
  /** Said when it begins. */
  text: string;
  /** One after the other. The chapter ends with the last one. */
  quests: readonly QuestId[];
  /** What the player may do instead: the first open quest of every list. */
  aside: readonly (readonly QuestId[])[];
}

export const CHAPTERS: readonly Chapter[] = [
  {
    name: 'The last ember',
    icon: 'house',
    text: 'One small fire is all that is left',
    quests: ['flint', 'tree', 'pick', 'stone', 'room', 'bed', 'chest', 'sleep'],
    aside: [],
  },
  {
    name: 'A new morning',
    icon: 'anvil',
    text: 'There is copper in these rocks',
    quests: ['smelt', 'forge'],
    aside: [['landmarks'], ['meet', 'helper', 'furnish']],
  },
  {
    name: 'Smoke on the horizon',
    icon: 'greatfire',
    text: 'A village stood beside your camp. Bring its fire back',
    quests: ['embers', 'hearth', 'meetPoppy', 'homePoppy'],
    aside: [
      ['village', 'trade', 'landmarks'],
      ['hoe', 'field', 'wild', 'meet', 'helper'],
    ],
  },
  {
    name: 'Something grows',
    icon: 'carrot',
    text: 'The soil is good here. Time for a field',
    quests: ['hoe', 'field', 'wild', 'carrots', 'soup', 'favor'],
    aside: [
      ['string', 'fish', 'meal', 'village'],
      ['meet', 'helper', 'furnish'],
    ],
  },
  {
    name: 'Helping hands',
    icon: 'lighthouse',
    text: 'Somebody lights a fire in the Whispering Pines',
    quests: ['meet', 'helper', 'errand', 'mendLighthouse'],
    aside: [
      ['rubble', 'stones', 'village'],
      ['furnish', 'oak', 'upgrade'],
    ],
  },
];
/** Until this chapter only what the player does right now gets a message. By then the first neighbour lives here. */
export const CALM_UNTIL = 3;
/** Buttons that come with a chapter, one at a time. */
export const BUTTONS_FROM = { zoom: 2, autoWork: 3 };
