import { useGame } from '../app/store';
import type { Emote } from '../core/camp/camp';
import { Button } from '../ui/Button';
import { Icon, type IconName } from '../ui/Icon';

const EMOTES: { emote: Emote; label: string; icon: IconName }[] = [
  { emote: 'wave', label: 'Wave', icon: 'wave' },
  { emote: 'cheer', label: 'Cheer', icon: 'cheer' },
  { emote: 'jump', label: 'Jump', icon: 'jump' },
];

export function CampScreen() {
  const sparks = useGame((s) => s.save.camp.sparks);
  const combo = useGame((s) => s.combo);
  const sim = useGame((s) => s.sim);
  const back = useGame((s) => s.back);
  const openSettings = useGame((s) => s.openSettings);
  return (
    <div className="screen camp">
      <header className="topbar">
        <Button look="round" cue="back" aria-label="Back to title" onClick={back}>
          <Icon name="back" />
        </Button>
        <div className="counter" aria-label={`${sparks} sparks`}>
          <Icon name="spark" size={26} />
          {/* A new key restarts the bump animation on every change. */}
          <span key={sparks} className="counter__value">
            {sparks.toLocaleString('en')}
          </span>
        </div>
        <Button look="round" aria-label="Settings" onClick={() => openSettings(true)}>
          <Icon name="gear" />
        </Button>
      </header>
      {combo >= 3 && (
        <div key={combo} className="combo" aria-hidden>
          {combo}
          <small>combo</small>
        </div>
      )}
      <footer className="dock">
        <p className={`hint ${sparks > 0 ? 'hint--done' : ''}`}>
          Tap the mage to cast. Tap the ground to walk.
        </p>
        <div className="dock__row">
          {EMOTES.map(({ emote, label, icon }) => (
            <Button key={emote} look="secondary" className="dock__item" onClick={() => sim.play(emote)}>
              <Icon name={icon} size={28} />
              {label}
            </Button>
          ))}
        </div>
      </footer>
    </div>
  );
}
