import { create } from 'zustand';
import { CampSim } from '../core/camp/camp';
import { initialScreen, screenReducer, type ScreenAction, type ScreenState } from '../core/screens';
import { defaultSave, type SaveData, type Settings } from '../core/save/schema';
import { campLayout } from './campLayout';
import { screenDefs, type ScreenId } from './screens';

interface GameStore {
  screen: ScreenState<ScreenId>;
  settingsOpen: boolean;
  save: SaveData;
  sim: CampSim;
  combo: number;
  /** Called once, before the first render, with the loaded save. */
  begin: (save: SaveData) => void;
  dispatchScreen: (action: ScreenAction<ScreenId>) => void;
  go: (to: ScreenId) => void;
  /** Closes the top layer or goes one screen back. False when there is nothing left to close. */
  back: () => boolean;
  openSettings: (open: boolean) => void;
  changeSettings: (patch: Partial<Settings>) => void;
}

const newSim = (sparks: number) =>
  new CampSim({ sparks, start: campLayout.heroStart, obstacles: campLayout.obstacles });

export const useGame = create<GameStore>((set, get) => ({
  screen: initialScreen<ScreenId>('title'),
  settingsOpen: false,
  save: defaultSave(),
  sim: newSim(0),
  combo: 0,
  begin: (save) => set({ save, sim: newSim(save.camp.sparks) }),
  dispatchScreen: (action) => set((s) => ({ screen: screenReducer(screenDefs, s.screen, action) })),
  go: (to) => get().dispatchScreen({ type: 'go', to }),
  back: () => {
    const { settingsOpen, screen, go } = get();
    if (settingsOpen) {
      set({ settingsOpen: false });
      return true;
    }
    const def = screenDefs[screen.current];
    if (!('back' in def)) return false;
    go(def.back);
    return true;
  },
  openSettings: (settingsOpen) => set({ settingsOpen }),
  changeSettings: (patch) =>
    set((s) => ({ save: { ...s.save, settings: { ...s.save.settings, ...patch } } })),
}));
