import { PICTURE_IDS, pictureUrl } from '../assets/pictures';
import { AWAY_SECONDS } from '../core/data';
import { Game } from '../core/game';
import { Rng } from '../core/rng';
import { defaultSave, migrations, parseSave, SAVE_VERSION } from '../core/save/schema';
import { SaveStore } from '../core/save/store';
import { audio } from '../platform/audio';
import { setHapticsEnabled } from '../platform/haptics';
import { bindLifecycle } from '../platform/lifecycle';
import { storage } from '../platform/storage';
import { debugEnabled } from './debug';
import { connectFeedback, isNight } from './feedback';
import { live } from './live';
import { currentSave, useGame } from './store';

const AUTOSAVE_MS = 10_000;
const MUSIC_MS = 100;

/** Set by "Start over", so that nothing writes the old game back. */
let erased = false;
const store = new SaveStore({
  storage,
  key: 'save',
  version: SAVE_VERSION,
  migrations,
  parse: parseSave,
  defaults: defaultSave,
  now: Date.now,
});

/** Wires storage, sound and system events to the game. This is the only place that knows them all. */
export async function bootstrap(): Promise<void> {
  const { data, status, savedAt } = await store.load();
  if (status !== 'ok' && status !== 'new') console.warn(`Save loaded with status: ${status}`);
  const { settings, ...state } = data;
  const game = new Game(state, new Rng(Date.now()));
  const seconds = savedAt ? (Date.now() - savedAt) / 1000 : 0;
  const away = seconds > AWAY_SECONDS ? game.away(seconds) : null;
  // After an update the save is a converted one. It still belongs to a returning player.
  const returning = status === 'ok' || (status === 'migrated' && game.player.quests.isDone('flint'));
  useGame.getState().begin({ game, settings, away, returning });

  if (debugEnabled) Object.assign(window, { __game: game, __store: useGame });
  // After the time away, which should not play a sound for every log.
  game.events.onAny(() => live.touch());
  connectFeedback(game.events);
  connectSettings();
  connectMusic();
  connectSaving(game);

  for (const id of PICTURE_IDS) new Image().src = pictureUrl(id);
  bindLifecycle({
    onPause: () => {
      saveNow();
      audio.suspend();
    },
    onResume: () => audio.resume(),
    onBack: () => {
      const handled = useGame.getState().back();
      if (handled) audio.play('back');
      return handled;
    },
  });
  window.addEventListener('pointerdown', () => audio.unlock(), { capture: true });
}

function saveNow(): void {
  // Before Play there is nothing new, and saving would hide how long the player was away.
  if (erased || !useGame.getState().game.home.playing) return;
  store.save(currentSave()).catch((e: unknown) => console.error('Could not save', e));
}
/** Saves every few seconds, and at once after something the player would hate to lose. */
function connectSaving(game: Game): void {
  window.setInterval(saveNow, AUTOSAVE_MS);
  for (const type of ['questNext', 'forged', 'gateEntered', 'tripEnded'] as const)
    game.events.on(type, saveNow);
}
export async function startOver(): Promise<void> {
  erased = true;
  const { settings } = useGame.getState();
  await store.save({ ...defaultSave(), settings });
  window.location.reload();
}

function connectMusic(): void {
  window.setInterval(() => audio.update(isNight()), MUSIC_MS);
  useGame.subscribe((s, before) => {
    if (s.screen.current !== before.screen.current)
      audio.setMood(s.screen.current === 'wild' ? 'wild' : 'home');
  });
}
function connectSettings(): void {
  const apply = () => {
    const { settings } = useGame.getState();
    audio.setEnabled(settings);
    setHapticsEnabled(settings.haptics);
  };
  apply();
  useGame.subscribe((s, before) => {
    if (s.settings === before.settings) return;
    apply();
    saveNow();
  });
}
