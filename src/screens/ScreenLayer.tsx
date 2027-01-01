import type { ComponentType } from 'react';
import type { ScreenId } from '../app/screens';
import { useGame } from '../app/store';
import { useLinger } from '../ui/hooks';
import { HomeScreen } from './home/HomeScreen';
import { SheetLayer } from './sheets/SheetLayer';
import { TitleScreen } from './TitleScreen';
import { DungeonScreen } from './dungeon/DungeonScreen';

const screens: Record<Exclude<ScreenId, 'title'>, ComponentType> = {
  home: HomeScreen,
  dungeon: DungeonScreen,
};
/** As long as the way out in CSS. */
const TITLE_LEAVE_MS = 400;

export function ScreenLayer() {
  const current = useGame((s) => s.screen.current);
  const trips = useGame((s) => s.trips);
  const title = useLinger(current === 'title' ? true : null, TITLE_LEAVE_MS);
  const Screen = current === 'title' ? null : screens[current];
  return (
    <main className="ui">
      {Screen && <Screen key={`${current}-${trips}`} />}
      {title.shown && <TitleScreen leaving={title.leaving} />}
      <SheetLayer />
    </main>
  );
}
