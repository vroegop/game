import { useGame } from '../app/store';
import { Button } from '../ui/Button';

/** Lies over the home island, so Play only has to move the camera. */
export function TitleScreen({ leaving }: { leaving: boolean }) {
  const play = useGame((s) => s.play);
  const returning = useGame((s) => s.returning);
  const best = useGame((s) => s.game.player.quests.best);
  return (
    <div className={`title ${leaving ? 'title--leaving' : ''}`} inert={leaving}>
      <div>
        <h1>
          Campfire <br />
          Isles
        </h1>
        <p className="title__line">Build a home. Brave the Wildlands.</p>
      </div>
      <div className="title__go">
        <Button cue="level" className="btn--play" onClick={play}>
          {returning ? 'Continue' : 'Play'}
        </Button>
        <small>{best ? `Best trip: wave ${best}` : 'Sound on is nicer'}</small>
      </div>
    </div>
  );
}
