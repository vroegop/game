import type { PictureId } from '../../assets/pictures';
import type { CircleId } from '../../core/save/schema';
import { Picture } from '../../ui/Picture';
import { Float } from '../home/FloatLesson';

const ABOUT: Record<Exclude<CircleId, 'fishing'>, PictureId> = {
  work: 'tree',
  hens: 'hen',
  hunting: 'deer',
  fights: 'grumm',
};

/** A small moving picture of how the circle of an activity looks in the game. */
export function CircleExample({ id }: { id: CircleId }) {
  const ring = (
    <svg viewBox="-42 -32 84 64" aria-hidden>
      {id === 'work' ? (
        <g transform="translate(0 17) scale(1 .42)">
          <circle className="circle-example__rest" r="27" />
          <circle className="circle-example__left" r="27" pathLength="1" />
        </g>
      ) : (
        <>
          <circle className="circle-example__band" r="15" />
          <circle className="circle-example__closing" r="15" />
        </>
      )}
    </svg>
  );
  // The circle of work lies on the ground, so the tree stands in front of it.
  return (
    <span className={`circle-example circle-example--${id}`}>
      {id === 'work' && ring}
      {id === 'fishing' ? <Float look="still" /> : <Picture id={ABOUT[id]} />}
      {id !== 'work' && ring}
    </span>
  );
}
