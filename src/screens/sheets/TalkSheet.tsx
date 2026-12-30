import { useState } from 'react';
import { useGame } from '../../app/store';
import { helperInfo } from '../../core/data';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** Someone the player found in the world, and what they ask for. */
export function TalkSheet({ leaving, onClose }: SheetProps) {
  const { home } = useGame((s) => s.game);
  // What they said stays on the sheet while it closes, also when they have left.
  const [talk] = useState(() => {
    const stranger = home.strangers.near;
    if (!stranger) return null;
    const { hello = '', sees = '', waits = '' } = helperInfo(stranger.id);
    const hasHome = home.vacantHome !== undefined;
    const { promised } = stranger;
    return { stranger, hasHome, promised, words: promised ? waits : hasHome ? sees : hello };
  });
  if (!talk) return null;
  const { stranger, hasHome, promised, words } = talk;
  const promise = () => {
    onClose();
    home.strangers.promise(stranger);
  };
  return (
    <Sheet title={stranger.name} leaving={leaving} onClose={onClose}>
      <div className="talk">
        <Picture id={stranger.id} />
        <p>{words}</p>
      </div>
      {promised ? (
        <Button className="btn--wide" onClick={onClose}>
          I am working on it
        </Button>
      ) : (
        <>
          <Button className="btn--wide" onClick={promise}>
            {hasHome ? 'Yes, come and live there' : 'I will build you a home'}
          </Button>
          <Button look="sand" cue="back" className="btn--wide talk__later" onClick={onClose}>
            Maybe later
          </Button>
        </>
      )}
    </Sheet>
  );
}
