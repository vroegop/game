import { GameCanvas } from '../render/GameCanvas';
import { ScreenLayer } from '../screens/ScreenLayer';
import { DebugStats } from '../ui/DebugStats';
import { Messages } from '../ui/Messages';
import { PriceCard } from '../ui/PriceCard';
import { Pops } from '../ui/Pops';
import { Wipe } from '../ui/Wipe';
import { debugEnabled } from './debug';

export function App() {
  return (
    <div className="app">
      <GameCanvas />
      <div className="vignette" />
      <Pops />
      <ScreenLayer />
      <PriceCard />
      <Messages />
      <Wipe />
      {debugEnabled && <DebugStats />}
    </div>
  );
}
