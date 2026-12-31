import { useState } from 'react';
import { startOver } from '../../app/bootstrap';
import { useGame } from '../../app/store';
import type { Quality } from '../../core/save/schema';
import { Button } from '../../ui/Button';

/** Google Play wants this inside the app too. Always the published page, so that every version shows the latest text. */
const PRIVACY = 'https://vroegop.github.io/game/privacy.html';

const TOGGLES = [
  { key: 'sound', label: 'Sound' },
  { key: 'music', label: 'Music' },
  { key: 'haptics', label: 'Vibration' },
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
  return (
    <>
      {TOGGLES.map(({ key, label }) => (
        <Button
          key={key}
          look="plain"
          cue="toggle"
          className="row"
          role="switch"
          aria-checked={settings[key]}
          onClick={() => change({ [key]: !settings[key] })}
        >
          {label}
          <span className="switch" />
        </Button>
      ))}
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
        Your progress is kept on this device. 3D models by Kay Lousberg, kaylousberg.com.
      </p>
    </>
  );
}
