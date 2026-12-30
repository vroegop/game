import type { ButtonHTMLAttributes, PointerEvent, Ref } from 'react';
import { audio, type SoundCue } from '../platform/audio';
import { haptic } from '../platform/haptics';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `plain` has the behaviour of a button without the looks. */
  look?: 'gold' | 'plum' | 'sand' | 'cream' | 'gem' | 'plain';
  ref?: Ref<HTMLButtonElement>;
  /** Null for a button whose action makes its own sound. */
  cue?: SoundCue | null;
}

/**
 * The only button in the game. Sound and vibration fire on touch down and the action on release,
 * so a tap feels instant and can still be cancelled by sliding away.
 */
export function Button({ look = 'gold', cue = 'tap', className = '', onPointerDown, ...rest }: Props) {
  const press = (e: PointerEvent<HTMLButtonElement>) => {
    if (cue) {
      audio.play(cue);
      haptic('light');
    }
    onPointerDown?.(e);
  };
  const looks = look === 'plain' ? 'btn-plain' : `btn btn--${look}`;
  return <button type="button" className={`${looks} ${className}`} onPointerDown={press} {...rest} />;
}
