import { create } from 'zustand';
import { Game, newGame } from '../core/game';
import type { AwayReport } from '../core/home/home';
import type { BookPageId, DungeonId, EntryId, FolkId, PageId, SkillId } from '../core/data';
import { Rng } from '../core/rng';
import { defaultSave, type SaveData, type Settings } from '../core/save/schema';
import { initialScreen, screenReducer, type ScreenAction, type ScreenState } from '../core/screens';
import { clearBanner } from './messages';
import { closePriceTip } from './priceTip';
import type { SceneId } from './scenes';
import { screenDefs, type ScreenId } from './screens';

export type SheetId =
  | 'menu'
  | 'quests'
  | 'map'
  | 'anvil'
  | 'animals'
  | 'keeper'
  | 'gearchest'
  | 'kitchen'
  | 'helpers'
  | 'talk'
  | 'folk'
  | 'board'
  | 'fires'
  | 'rest'
  | 'trade'
  | 'away'
  | 'dungeon'
  | 'stalk'
  | 'feedback'
  | 'settings'
  | 'ship'
  | 'mine';

export type MenuTab = 'bag' | 'gear' | 'skills' | 'book' | 'settings';
/** Where the menu is open: a tab, and maybe one page of the book or one skill. */
export interface MenuPlace {
  tab: MenuTab;
  page?: BookPageId;
  /** What is picked on that page. */
  entry?: EntryId;
  skill?: SkillId;
  /** Which goods the page with the backpack shows first. */
  store?: StoreId;
}
/** Where goods can be: with the player, in the chests of the island, and on the boat. */
export type StoreId = 'pack' | 'chest' | 'hold';

interface GameStore {
  /** The simulation. Read it in the interface with `useLive`. */
  game: Game;
  settings: Settings;
  screen: ScreenState<ScreenId>;
  sheet: SheetId | null;
  menu: MenuPlace;
  /** The neighbour that the player talks to. */
  talkingTo: FolkId | null;
  /** The dungeon that the page is about. */
  lookingInto: DungeonId;
  /** The words beside the quest picture are open. */
  questOpen: boolean;
  /** The open page of everything that can be built, in build mode. */
  catalog: PageId | null;
  /** The sign that the player tapped, by its name in the overlay. A card tells why it is there. */
  sign: string | null;
  /** The camera is up high, to look around. */
  overview: boolean;
  /** What the camera tells now. The world goes on to the next shot, and `dark` hides a jump to another place. */
  scene: { id: SceneId; shot: number; dark: boolean } | null;
  /** Quests opened that the player has not looked at. */
  questNews: boolean;
  /** Room for more goods that the player could buy when they last opened the backpack. */
  seenUpgrades: readonly string[];
  /** A quick move on its way: the wipe closes, the hero moves, and it opens again. */
  move: { to: string; phase: 'covering' | 'revealing' } | null;
  /** Goes up with every visit to a dungeon. */
  trips: number;
  /** What happened while the game was closed. */
  away: AwayReport | null;
  /** False the first time someone plays. */
  returning: boolean;

  /** Called once, before the first render. */
  begin: (start: { game: Game; settings: Settings; away: AwayReport | null; returning: boolean }) => void;
  dispatchScreen: (action: ScreenAction<ScreenId>) => void;
  play: () => void;
  /** The camera tells something, and the hero waits. */
  playScene: (id: SceneId) => void;
  endScene: () => void;
  /** Starts a quick move, and goes on with it when the wipe is closed or open. */
  moveTo: (key: string) => void;
  moveOn: () => void;
  openSheet: (sheet: SheetId | null) => void;
  /** Opens the page about a dungeon. */
  lookInto: (id: DungeonId) => void;
  /** Opens the menu at a tab, or goes to another place in it. */
  showMenu: (menu: MenuPlace) => void;
  /** Opens a page of the build menu, or closes it. What was on the last page is no news after that. */
  showCatalog: (page: PageId | null) => void;
  /** Closes the top layer. False when there is nothing left to close. */
  back: () => boolean;
  changeSettings: (patch: Partial<Settings>) => void;
}

export const useGame = create<GameStore>((set, get) => ({
  game: new Game(newGame(), new Rng(1)),
  settings: defaultSave().settings,
  screen: initialScreen<ScreenId>('title'),
  sheet: null,
  menu: { tab: 'bag' },
  talkingTo: null,
  lookingInto: 'cellar',
  questOpen: false,
  catalog: null,
  sign: null,
  overview: false,
  scene: null,
  questNews: false,
  seenUpgrades: [],
  move: null,
  trips: 0,
  away: null,
  returning: false,

  begin: (start) => set(start),
  dispatchScreen: (action) => {
    const { screen, game, trips } = get();
    const next = screenReducer(screenDefs, screen, action);
    if (next === screen) return;
    // Behind the closed wipe is the moment to change worlds.
    if (action.type === 'covered') {
      if (next.current === 'dungeon') {
        game.startTrip();
        set({ trips: trips + 1 });
      } else game.endTrip();
    }
    // Every world opens from close by.
    set(action.type === 'covered' ? { screen: next, overview: false, sign: null } : { screen: next });
  },
  play: () => {
    const { game } = get();
    const { quests } = game.player;
    game.home.play();
    get().dispatchScreen({ type: 'go', to: 'home' });
    // Whoever has done nothing yet hears why they are here. With every quest open they know the game.
    if (!quests.free && !quests.isDone('flint') && !game.home.hasWalked) get().playScene('opening');
  },
  playScene: (id) => {
    if (get().scene) return;
    get().openSheet(null);
    get().game.home.sheetOpen = true;
    clearBanner();
    set({ scene: { id, shot: 0, dark: id !== 'morning' }, overview: false, sign: null });
  },
  endScene: () => {
    if (!get().scene) return;
    get().game.home.sheetOpen = get().sheet !== null;
    set({ scene: null });
  },
  moveTo: (to) => {
    get().openSheet(null);
    set({ move: { to, phase: 'covering' } });
  },
  moveOn: () => {
    const { move, game } = get();
    if (move?.phase !== 'covering') return set({ move: null });
    game.home.quickMoves.go(move.to);
    set({ move: { ...move, phase: 'revealing' }, overview: false });
  },
  openSheet: (sheet) => {
    // An open sheet stops the hero, but a furnace burns on.
    get().game.home.sheetOpen = sheet !== null;
    // An old message would hang over the sheet.
    if (sheet) clearBanner();
    // The report is told once.
    set({ sheet, sign: null, ...(get().sheet === 'away' && { away: null }) });
  },
  lookInto: (lookingInto) => {
    set({ lookingInto });
    get().openSheet('dungeon');
  },
  showMenu: (menu) => {
    set({ menu });
    if (get().sheet !== 'menu') get().openSheet('menu');
  },
  showCatalog: (page) => {
    const { catalog, game } = get();
    if (catalog && catalog !== page) game.home.builder.menu.seen(catalog);
    set({ catalog: page });
  },
  back: () => {
    const { sheet, openSheet, game, move, menu } = get();
    if (move || closePriceTip()) return true;
    if (get().scene) {
      get().endScene();
      return true;
    }
    const { builder } = game.home;
    if (sheet === 'menu' && (menu.page || menu.skill)) set({ menu: { tab: menu.tab } });
    else if (sheet) openSheet(null);
    else if (get().catalog) get().showCatalog(null);
    else if (builder.moving) builder.cancel();
    else if (builder.active) builder.close();
    else if (game.home.pens.editing) game.home.pens.close();
    else if (get().sign) set({ sign: null });
    else if (game.home.closeMenu()) return true;
    else if (get().overview) set({ overview: false });
    else if (game.home.stalk.active) game.home.stalk.stop();
    else return false;
    return true;
  },
  changeSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
}));

export const currentSave = (): SaveData => {
  const { game, settings } = useGame.getState();
  return { settings, ...game.save() };
};
