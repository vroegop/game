import { defaultSave, migrations, parseSave, SAVE_VERSION } from '../core/save/schema';
import { SaveStore } from '../core/save/store';
import { audio } from '../platform/audio';
import { haptic, setHapticsEnabled } from '../platform/haptics';
import { bindLifecycle } from '../platform/lifecycle';
import { storage } from '../platform/storage';
import { useGame } from './store';

const AUTOSAVE_MS = 800;

/** Wires storage, sound and system events to the game. This is the only place that knows them all. */
export async function bootstrap(): Promise<void> {
  const store = new SaveStore({
    storage,
    key: 'save',
    version: SAVE_VERSION,
    migrations,
    parse: parseSave,
    defaults: defaultSave,
    now: Date.now,
  });
  const { data, status } = await store.load();
  if (status !== 'ok' && status !== 'new') console.warn(`Save loaded with status: ${status}`);
  useGame.getState().begin(data);

  connectFeedback();
  connectSettings();

  let timer: number | undefined;
  const saveNow = () => {
    if (timer === undefined) return;
    window.clearTimeout(timer);
    timer = undefined;
    store.save(useGame.getState().save).catch((e: unknown) => console.error('Could not save', e));
  };
  useGame.subscribe((state, previous) => {
    if (state.save === previous.save) return;
    timer ??= window.setTimeout(saveNow, AUTOSAVE_MS);
  });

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

/** Simulation events in, sound, vibration and saved progress out. */
function connectFeedback(): void {
  const { events } = useGame.getState().sim;
  events.on('walk', () => audio.play('step'));
  events.on('emote', ({ emote }) => {
    if (emote === 'cheer' || emote === 'wave') audio.play('cheer', emote === 'wave' ? 1.2 : 1);
    if (emote === 'jump') audio.play('pop');
  });
  events.on('impact', ({ emote }) => {
    if (emote === 'cast') audio.play('cast');
    if (emote === 'jump') {
      audio.play('step', 0.8);
      haptic('medium');
    }
  });
  events.on('sparks', ({ total, combo }) => {
    audio.play('spark', 2 ** (Math.min(combo - 1, 12) / 12));
    haptic(combo % 5 === 0 ? 'medium' : 'light');
    if (combo % 5 === 0) audio.play('combo');
    useGame.setState((s) => ({
      combo,
      save: { ...s.save, camp: { sparks: total, bestCombo: Math.max(s.save.camp.bestCombo, combo) } },
    }));
  });
  events.on('comboEnd', () => useGame.setState({ combo: 0 }));
}

function connectSettings(): void {
  const apply = () => {
    const { settings } = useGame.getState().save;
    audio.setEnabled(settings);
    setHapticsEnabled(settings.haptics);
  };
  apply();
  useGame.subscribe((s, p) => {
    if (s.save.settings !== p.save.settings) apply();
  });
}
