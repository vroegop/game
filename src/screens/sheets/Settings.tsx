import { useState } from 'react';
import { CIRCLES } from '../../app/circles';
import { startOver } from '../../app/bootstrap';
import { say } from '../../app/messages';
import { useGame } from '../../app/store';
import { LOUDEST, type Quality } from '../../core/save/schema';
import { allowNotices, canNotify } from '../../platform/notify';
import { Button } from '../../ui/Button';
import { Slider } from '../../ui/Slider';
import { Sheet } from '../../ui/Sheet';
import { Backup } from './Backup';
import { CircleExample } from './CircleExample';
import type { SheetProps } from './SheetLayer';

/** Google Play wants this inside the app too. Always the published page, so that every version shows the latest text. */
const PRIVACY = 'https://vroegop.github.io/game/privacy.html';

const VOLUMES = [
  { key: 'sound', label: 'Sound' },
  { key: 'music', label: 'Music' },
] as const;
const TOGGLES = [
  { key: 'haptics', label: 'Vibration' },
  { key: 'leftHand', label: 'Buttons at the left' },
  { key: 'largeText', label: 'Larger text' },
] as const;
const QUALITIES: { value: Quality; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'high', label: 'High' },
  { value: 'low', label: 'Low' },
];

const ABOUT_QUALITY: Record<Quality, string> = {
  auto: 'Draws less by itself when your phone gets slow.',
  high: 'Draws everything, also when your phone gets slow.',
  low: 'Fewer flowers and shadows, and indoors only the room you are in.',
};

export function Settings() {
  const settings = useGame((s) => s.settings);
  const change = useGame((s) => s.changeSettings);
  const openSheet = useGame((s) => s.openSheet);
  const [sure, setSure] = useState(false);
  const remind = async (on: boolean) => {
    if (on && !(await allowNotices()))
      return say(
        'Your phone does not allow it',
        'Turn on notifications for Campfire Isles in its settings.',
        {
          bad: true,
        },
      );
    change({ reminders: on });
  };
  return (
    <>
      {VOLUMES.map(({ key, label }) => (
        <Slider
          key={key}
          label={label}
          value={settings[key]}
          max={LOUDEST}
          onChange={(step) => change({ [key]: step })}
        />
      ))}
      {TOGGLES.map(({ key, label }) => (
        <Switch key={key} label={label} on={settings[key]} onFlip={(on) => change({ [key]: on })} />
      ))}
      <Circles />
      {canNotify && (
        <>
          <Switch
            label="Tell me when something is ready"
            on={settings.reminders}
            onFlip={(on) => void remind(on)}
          />
          <p className="note">One message a day at most, and never at night.</p>
        </>
      )}
      <div className="row">
        <span id="quality-label">Graphics</span>
        <div className="tabs tabs--small" role="radiogroup" aria-labelledby="quality-label">
          {QUALITIES.map(({ value, label }) => (
            <Button
              key={value}
              look="plain"
              cue="toggle"
              role="radio"
              aria-checked={settings.quality === value}
              onClick={() => change({ quality: value })}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      <p className="note">{ABOUT_QUALITY[settings.quality]}</p>
      <Backup />
      <div className="row">
        <span>Something wrong, or an idea?</span>
        <Button look="gold" onClick={() => openSheet('feedback')}>
          Feedback
        </Button>
      </div>
      <div className="row">
        <span>{sure ? 'Everything will be gone' : 'Start over'}</span>
        <Button look={sure ? 'gem' : 'sand'} onClick={() => (sure ? void startOver() : setSure(true))}>
          {sure ? 'Yes, start over' : 'Start over'}
        </Button>
      </div>
      <div className="row">
        <span>Privacy</span>
        <Button look="sand" onClick={() => window.open(PRIVACY, '_blank', 'noopener')}>
          Read
        </Button>
      </div>
      <p className="note">
        Your progress is kept on this device, and in the backups you make. 3D models by Kay Lousberg,
        kaylousberg.com.
      </p>
    </>
  );
}

/** One switch for every activity, beside a small picture of its circle. */
function Circles() {
  const circles = useGame((s) => s.settings.circles);
  const change = useGame((s) => s.changeSettings);
  return (
    <section className="circles" aria-labelledby="circles-label">
      <h3 id="circles-label">Show a circle for</h3>
      <p className="note">It shows the right moment, or how much work is left.</p>
      {CIRCLES.map(({ id, label, instead }) => (
        <Button
          key={id}
          look="plain"
          cue="toggle"
          className="row circles__row"
          role="switch"
          aria-checked={circles[id]}
          aria-label={label}
          onClick={() => change({ circles: { ...circles, [id]: !circles[id] } })}
        >
          <CircleExample id={id} />
          <span>
            {label}
            <small>{instead}</small>
          </span>
          <span className="switch" />
        </Button>
      ))}
    </section>
  );
}

function Switch({ label, on, onFlip }: { label: string; on: boolean; onFlip: (on: boolean) => void }) {
  return (
    <Button
      look="plain"
      cue="toggle"
      className="row"
      role="switch"
      aria-checked={on}
      onClick={() => onFlip(!on)}
    >
      {label}
      <span className="switch" />
    </Button>
  );
}

/** Before the game starts, for whoever needs larger text or brings a backup to a new phone. */
export function SettingsSheet({ leaving, onClose }: SheetProps) {
  return (
    <Sheet title="Settings" leaving={leaving} onClose={onClose}>
      <Settings />
    </Sheet>
  );
}
