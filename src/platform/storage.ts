import { Preferences } from '@capacitor/preferences';
import type { KeyValueStorage } from '../core/save/store';

/**
 * SharedPreferences on Android and localStorage on the web. Plain localStorage is not enough on
 * Android, because the system may clear WebView data when storage runs low.
 */
export const storage: KeyValueStorage = {
  get: async (key) => (await Preferences.get({ key })).value,
  set: (key, value) => Preferences.set({ key, value }),
};
