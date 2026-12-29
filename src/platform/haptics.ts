import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export type HapticCue = 'light' | 'medium' | 'heavy' | 'success';

const IMPACTS = { light: ImpactStyle.Light, medium: ImpactStyle.Medium, heavy: ImpactStyle.Heavy };
let enabled = true;
export const setHapticsEnabled = (value: boolean): void => void (enabled = value);

/** Vibration is decoration: a device without it, or a browser that blocks it, is not an error. */
export function haptic(cue: HapticCue): void {
  if (!enabled) return;
  // Before the first tap, browsers refuse to vibrate and log a warning.
  if (!Capacitor.isNativePlatform() && !navigator.userActivation?.hasBeenActive) return;
  const done =
    cue === 'success'
      ? Haptics.notification({ type: NotificationType.Success })
      : Haptics.impact({ style: IMPACTS[cue] });
  done.catch(() => undefined);
}
