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
import { rememberFaults } from './report';
import { forgetReminder, remindLater } from './reminders';
import { currentSave, useGame } from './store';

const AUTOSAVE_MS = 10_000;
const MUSIC_MS = 100;

/** Set by "Start over", so that nothing writes the old game back. */
let erased = false;
/** After these the player would hate to lose something. */
const PRECIOUS = [
  'questNext',
  'forged',
  'dungeonCleared',
  'tripEnded',
  'morning',
  'traded',
  'giftTaken',
  'chestOpened',
  'treasureFound',
] as const;
const store = new SaveStore({
  storage,
  key: 'save',
  version: SAVE_VERSION,
  migrations,
  parse: parseSave,
  defaults: defaultSave,
  now: Date.now,
});

/** The day on the calendar of the player, counted from 1970. */
function today(): number {
  const now = new Date();
  return Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
}

/** Wires storage, sound and system events to the game. This is the only place that knows them all. */
export async function bootstrap(): Promise<void> {
  rememberFaults();
  const { data, status, savedAt } = await store.load();
  if (status !== 'ok' && status !== 'new') console.warn(`Save loaded with status: ${status}`);
  const { settings, ...state } = data;
  const game = new Game(state, new Rng(Date.now()));
  const seconds = savedAt ? (Date.now() - savedAt) / 1000 : 0;
  game.home.surprises.today = today();
  const away = seconds > AWAY_SECONDS ? game.away(seconds) : null;
  if (!away) game.home.quickMoves.pass(seconds);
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

  forgetReminder();
  for (const id of PICTURE_IDS) new Image().src = pictureUrl(id);
  bindLifecycle({
    onPause: () => {
      saveNow();
      remindLater();
      audio.suspend();
    },
    onResume: () => {
      game.home.surprises.today = today();
      forgetReminder();
      audio.resume();
    },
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
  window.setInterval(() => {
    game.home.surprises.today = today();
    saveNow();
  }, AUTOSAVE_MS);
  // First the simulation finishes its step, or a chest would be saved open without what was in it.
  for (const type of PRECIOUS) game.events.on(type, () => queueMicrotask(saveNow));
}
export async function startOver(): Promise<void> {
  erased = true;
  const { settings } = useGame.getState();
  await store.save({ ...defaultSave(), settings });
  window.location.reload();
}

/** The whole game as the text of a file. */
export const backup = (): string => store.write(currentSave());
/** What a file holds, or why it cannot be used. */
export function lookInto(file: string): { day: number; savedAt: number | null } | 'newer' | 'broken' {
  const read = store.read(file);
  if (read.status === 'ok' || read.status === 'migrated')
    return { day: read.data.player.energy.nights + 1, savedAt: read.savedAt };
  return read.status === 'corrupt' ? 'broken' : 'newer';
}
/** Goes on with the game of a file. The one that was here stays under another key. */
export async function loadBackup(file: string): Promise<void> {
  erased = true;
  await store.replace(file);
  window.location.reload();
}

function connectMusic(): void {
  window.setInterval(() => {
    const { game, screen } = useGame.getState();
    const { home } = game;
    audio.update(isNight());
    const isOutside = screen.current === 'home' && home.playing && !document.hidden;
    audio.setStorm(isOutside ? home.surprises.storm : 0, home.room !== null);
  }, MUSIC_MS);
  useGame.subscribe((s, before) => {
    if (s.screen.current !== before.screen.current)
      audio.setMood(s.screen.current === 'dungeon' ? 'dungeon' : 'home');
  });
}
/** Ears hear a step at the quiet end as well as one at the loud end when the steps grow. */
const loudnessOf = (step: number) => (step / defaultSave().settings.sound) ** 1.6;
function connectSettings(): void {
  const apply = () => {
    const { settings } = useGame.getState();
    audio.setLevels({ sound: loudnessOf(settings.sound), music: loudnessOf(settings.music) });
    setHapticsEnabled(settings.haptics);
    const { dataset } = document.documentElement;
    dataset.hand = settings.leftHand ? 'left' : 'right';
    dataset.text = settings.largeText ? 'large' : 'normal';
  };
  apply();
  useGame.subscribe((s, before) => {
    if (s.settings === before.settings) return;
    apply();
    saveNow();
  });
}
