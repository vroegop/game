import { DUNGEON_IDS } from '../core/data';
import { useGame } from '../app/store';
import { Button } from '../ui/Button';

/** Lies over the home island, so Play only has to move the camera. */
export function TitleScreen({ leaving }: { leaving: boolean }) {
  const play = useGame((s) => s.play);
  const openSheet = useGame((s) => s.openSheet);
  const returning = useGame((s) => s.returning);
  const beaten = useGame((s) => s.game.player.hunts.conquered.length);
  return (
    <div className={`title ${leaving ? 'title--leaving' : ''}`} inert={leaving}>
      <div>
        <h1>
          Campfire <br />
          Isles
        </h1>
        <p className="title__line">Build a home. Brave the dungeons.</p>
      </div>
      <div className="title__go">
        <Button cue="level" className="btn--play" onClick={play}>
          {returning ? 'Continue' : 'Play'}
        </Button>
        <small>{beaten ? `${beaten} of ${DUNGEON_IDS.length} dungeons beaten` : 'Sound on is nicer'}</small>
        <span className="title__links">
          <Button look="plain" className="link" onClick={() => openSheet('feedback')}>
            Give feedback
          </Button>
          <Button look="plain" className="link" onClick={() => openSheet('settings')}>
            Settings
          </Button>
        </span>
      </div>
    </div>
  );
}
