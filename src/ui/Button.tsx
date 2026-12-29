import type { ButtonHTMLAttributes, PointerEvent } from 'react';
import { audio, type SoundCue } from '../platform/audio';
import { haptic } from '../platform/haptics';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  look?: 'primary' | 'secondary' | 'round' | 'plain';
  cue?: SoundCue;
}

/**
 * The only button in the game. Sound and vibration fire on touch down and the action on release,
 * so a tap feels instant and can still be cancelled by sliding away.
 */
export function Button({ look = 'primary', cue = 'tap', className = '', onPointerDown, ...rest }: Props) {
  const press = (e: PointerEvent<HTMLButtonElement>) => {
    audio.play(cue);
    haptic('light');
    onPointerDown?.(e);
  };
  return <button type="button" className={`btn btn--${look} ${className}`} onPointerDown={press} {...rest} />;
}
