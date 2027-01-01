import { useState } from 'react';
import { backup, loadBackup, lookInto } from '../../app/bootstrap';
import { say } from '../../app/messages';
import { useGame } from '../../app/store';
import { giveFile, takeFile } from '../../platform/files';
import { Button } from '../../ui/Button';

const WRONG = {
  newer: { title: 'This backup is from a newer version', text: 'Update the game first, then load it again.' },
  broken: { title: 'This is no backup of Campfire Isles', text: 'Pick a file that you saved here.' },
} as const;

/** The whole game as a file, to keep or to bring to another phone. */
export function Backup() {
  const [found, setFound] = useState<{ file: string; day: number; savedAt: number | null } | null>(null);
  const day = useGame((s) => s.game.player.energy.nights + 1);

  const save = async () => {
    const date = new Date().toISOString().slice(0, 10);
    const result = await giveFile(`campfire-isles-day-${day}-${date}.json`, backup());
    if (result === 'failed')
      say('That did not work', 'Your game is still safe on this device.', { bad: true });
    if (result === 'given') say('Here is your backup', 'Keep the file where you can find it again.');
  };
  const pick = async () => {
    const file = await takeFile().catch(() => '');
    if (file === null) return;
    const inside = lookInto(file);
    if (typeof inside === 'string') return say(WRONG[inside].title, WRONG[inside].text, { bad: true });
    setFound({ file, ...inside });
  };

  if (found)
    return (
      <div className="row row--tall">
        <span>
          Load day {found.day}?
          <small>
            {found.savedAt !== null && `Saved ${when(found.savedAt)}. `}It takes the place of your day {day}.
          </small>
        </span>
        <span className="row__pair">
          <Button look="gem" onClick={() => void loadBackup(found.file)}>
            Load
          </Button>
          <Button look="sand" cue="back" onClick={() => setFound(null)}>
            No
          </Button>
        </span>
      </div>
    );
  return (
    <div className="row row--tall">
      <span>
        Backup
        <small>A file with your whole game, to keep or for another phone</small>
      </span>
      <span className="row__pair">
        <Button look="gold" onClick={() => void save()}>
          Save
        </Button>
        <Button look="sand" onClick={() => void pick()}>
          Load
        </Button>
      </span>
    </div>
  );
}
const when = (time: number) =>
  new Date(time).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
