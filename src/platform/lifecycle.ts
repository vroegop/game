import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

export interface LifecycleHandlers {
  onPause: () => void;
  onResume: () => void;
  /** Returns false when there is nothing to go back to. */
  onBack: () => boolean;
}

/** The page may be killed at any time after it is hidden, so save on pause and never on unload. */
export function bindLifecycle({ onPause, onResume, onBack }: LifecycleHandlers): void {
  document.addEventListener('visibilitychange', () => (document.hidden ? onPause() : onResume()));
  window.addEventListener('pagehide', onPause);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') onBack();
  });
  if (Capacitor.isNativePlatform()) {
    void App.addListener('backButton', () => {
      if (!onBack()) void App.minimizeApp();
    });
  }
}
