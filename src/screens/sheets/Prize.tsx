import type { ReactNode } from 'react';
import type { PictureId } from '../../assets/pictures';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { prizeGems, type PrizeId } from '../../core/rules/book';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';

interface Props {
  id: PrizeId;
  picture: PictureId;
  title: string;
  /** What else it gives, next to the gems. */
  text: string;
  /** Shows once the gems were picked up, such as a button to wear a cape. */
  children?: ReactNode;
}
/** Something to work for, with gems to pick up when it is done. */
export function Prize({ id, picture, title, text, children }: Props) {
  const player = useGame((s) => s.game.player);
  const waits = useLive((g) => g.player.book.waits(id));
  const earned = useLive((g) => g.player.book.isEarned(id));
  const gems = prizeGems(id);
  return (
    <div className={`gift prize ${earned ? 'gift--has' : ''} ${waits ? 'prize--waits' : ''}`}>
      <Picture id={picture} />
      <span>
        <b>{title}</b>
        <small>{text}</small>
      </span>
      {waits ? (
        <Button
          cue={null}
          className="prize__take"
          aria-label={`Pick up ${gems} gems`}
          onClick={() => player.takePrize(id)}
        >
          <Picture id="gem" />
          {gems}
        </Button>
      ) : earned ? (
        (children ?? <Icon name="check" />)
      ) : (
        <i className="prize__gems">
          <Picture id="gem" />
          {gems}
        </i>
      )}
    </div>
  );
}
