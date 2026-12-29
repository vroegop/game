import { GameCanvas } from '../render/GameCanvas';
import { ScreenLayer } from '../screens/ScreenLayer';
import { DebugStats } from '../ui/DebugStats';
import { Floaters } from '../ui/Floaters';
import { Wipe } from '../ui/Wipe';
import { debugEnabled } from './debug';

export function App() {
  return (
    <div className="app">
      <GameCanvas />
      <div className="vignette" />
      <Floaters />
      <ScreenLayer />
      <Wipe />
      {debugEnabled && <DebugStats />}
    </div>
  );
}
