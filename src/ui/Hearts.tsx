import { FAVORS } from '../core/data';
import { Icon } from './Icon';

/** How much a neighbour likes the player. */
export function Hearts({ n }: { n: number }) {
  return (
    <span className="friend-hearts" role="img" aria-label={`${n} of ${FAVORS.hearts.length} hearts`}>
      {FAVORS.hearts.map((_, i) => (
        <Icon key={i} name="heart" className={i < n ? '' : 'friend-hearts__empty'} />
      ))}
    </span>
  );
}
