import type { CSSProperties, ReactNode } from 'react';
import type { PictureId } from '../../assets/pictures';
import { useLive } from '../../app/live';
import { landmarkPicture } from '../../app/names';
import { useGame } from '../../app/store';
import type { Destination } from '../../core/home/quickMoves';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { useSeconds } from '../../ui/hooks';
import { Picture } from '../../ui/Picture';
import { shortTime } from '../../ui/time';

interface PlaceProps {
  /** Set when the player can move there. */
  move: { chosen: boolean; onChoose: () => void } | undefined;
  className?: string;
  style: CSSProperties;
  children: ReactNode;
}
/** A sign on the map. The player taps one to move there. */
export function MapPlace({ move, className = '', style, children }: PlaceProps) {
  const sign = `map__sign ${className} ${move?.chosen ? 'map__sign--chosen' : ''}`;
  if (!move)
    return (
      <span className={sign} style={style}>
        {children}
      </span>
    );
  return (
    <Button
      look="plain"
      className={`map__place ${sign}`}
      style={style}
      aria-pressed={move.chosen}
      onClick={move.onChoose}
    >
      {children}
    </Button>
  );
}

function pictureOf(place: Destination): PictureId {
  switch (place.type) {
    case 'home':
      return place.key === 'home' ? 'bed' : 'house';
    case 'shore':
      return 'campfire';
    case 'landmark':
      return landmarkPicture(place.id);
    case 'waystone':
      return 'waystone';
    case 'village':
      return 'village';
    case 'boat':
      return place.id;
  }
}

interface PanelProps {
  chosen: string | null;
  onChoose: (key: string) => void;
}
/** Every place that the player can move to, what it costs, and when it costs less. */
export function QuickMovesPanel({ chosen, onChoose }: PanelProps) {
  const { home, player } = useGame((s) => s.game);
  const moveTo = useGame((s) => s.moveTo);
  const { quickMoves } = home;
  const { price, problem, list } = useLive(() => ({
    price: quickMoves.price,
    problem: quickMoves.problem,
    list: quickMoves.list,
  }));
  // Time goes on while the map is open.
  const cheaperIn = useSeconds(() => quickMoves.cheaperIn);
  if (problem)
    return (
      <section className="moves">
        <h3>Move quickly</h3>
        <p className="moves__note">{problem}.</p>
      </section>
    );
  const place = list.find(({ key }) => key === chosen);
  const isThere = !!place && quickMoves.isThere(place);
  const short = price - player.stock.gems;
  const later = cheaperIn === null ? '' : ` It costs ${price / 2} in ${shortTime(cheaperIn)}.`;
  return (
    <section className="moves">
      <h3>
        Move quickly <Cost gems={price} />
      </h3>
      <div className="moves__places" role="group" aria-label="Places to move to">
        {list.map((one) => (
          <Button
            key={one.key}
            look="plain"
            className="moves__place"
            aria-pressed={one.key === chosen}
            onClick={() => onChoose(one.key)}
          >
            <Picture id={pictureOf(one)} />
            <b>{one.name}</b>
          </Button>
        ))}
      </div>
      {place ? (
        <Button
          look="gem"
          className="moves__go"
          disabled={isThere || short > 0}
          onClick={() => moveTo(place.key)}
        >
          {isThere
            ? 'You are here'
            : `Go to ${place.name.replace(/^(The|Your) /, (word) => word.toLowerCase())}`}
          {!isThere && <Cost gems={price} />}
        </Button>
      ) : null}
      <p className="moves__note">
        {place && !isThere && short > 0
          ? `You need ${short} more ${short === 1 ? 'gem' : 'gems'}.${later}`
          : cheaperIn === null
            ? `${place ? 'You keep everything you carry.' : 'Choose a place on this island. You keep everything you carry.'} The next move costs twice as much, and every hour halves the price.`
            : `The next move costs twice as much.${later}`}
      </p>
    </section>
  );
}
