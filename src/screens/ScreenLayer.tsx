import type { ComponentType } from 'react';
import type { ScreenId } from '../app/screens';
import { useGame } from '../app/store';
import { Settings } from '../ui/Settings';
import { CampScreen } from './CampScreen';
import { TitleScreen } from './TitleScreen';

const screens: Record<ScreenId, ComponentType> = { title: TitleScreen, camp: CampScreen };

export function ScreenLayer() {
  const current = useGame((s) => s.screen.current);
  const Screen = screens[current];
  return (
    <main className="ui">
      <Screen key={current} />
      <Settings />
    </main>
  );
}
