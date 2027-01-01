import type { CSSProperties } from 'react';
import { audio } from '../platform/audio';
import { haptic } from '../platform/haptics';

interface Props {
  label: string;
  /** In whole steps, from 0. */
  value: number;
  max: number;
  onChange: (value: number) => void;
}
/** A row with a knob to drag. Every step makes a sound, so the player hears how loud it is. */
export function Slider({ label, value, max, onChange }: Props) {
  return (
    <label className="row">
      {label}
      <input
        type="range"
        className="slider"
        min={0}
        max={max}
        value={value}
        style={{ '--part': value / max } as CSSProperties}
        onChange={(e) => {
          onChange(Number(e.target.value));
          audio.play('tap');
          haptic('light');
        }}
      />
    </label>
  );
}
