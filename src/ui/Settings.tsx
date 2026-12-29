import { useEffect, useRef } from 'react';
import { useGame } from '../app/store';
import type { Quality } from '../core/save/schema';
import { Button } from './Button';
import { Icon } from './Icon';

const TOGGLES: { key: 'music' | 'sound' | 'haptics'; label: string }[] = [
  { key: 'music', label: 'Music' },
  { key: 'sound', label: 'Sound' },
  { key: 'haptics', label: 'Vibration' },
];
const QUALITIES: { value: Quality; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'high', label: 'High' },
  { value: 'low', label: 'Low' },
];

export function Settings() {
  const open = useGame((s) => s.settingsOpen);
  const settings = useGame((s) => s.save.settings);
  const setOpen = useGame((s) => s.openSettings);
  const change = useGame((s) => s.changeSettings);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) panel.current?.focus();
  }, [open]);

  return (
    <div className={`sheet ${open ? 'sheet--open' : ''}`} inert={!open}>
      <div className="sheet__shade" onPointerDown={() => setOpen(false)} />
      <div ref={panel} className="sheet__panel" role="dialog" aria-modal aria-label="Settings" tabIndex={-1}>
        <header className="sheet__header">
          <h2>Settings</h2>
          <Button look="round" cue="back" aria-label="Close" onClick={() => setOpen(false)}>
            <Icon name="close" size={20} />
          </Button>
        </header>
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
          <div className="segments" role="radiogroup" aria-labelledby="quality-label">
            {QUALITIES.map(({ value, label }) => (
              <Button
                key={value}
                look="plain"
                cue="toggle"
                className="segments__item"
                role="radio"
                aria-checked={settings.quality === value}
                onClick={() => change({ quality: value })}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        <p className="credit">3D models by Kay Lousberg, kaylousberg.com</p>
      </div>
    </div>
  );
}
