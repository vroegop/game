import { FAVORS } from '../core/data';
import { Icon } from './Icon';

/** How much a neighbour or an animal likes the player. */
export function Hearts({ n, of = FAVORS.hearts.length }: { n: number; of?: number }) {
  return (
    <span className="friend-hearts" role="img" aria-label={`${n} of ${of} hearts`}>
      {Array.from({ length: of }, (_, i) => (
        <Icon key={i} name="heart" className={i < n ? '' : 'friend-hearts__empty'} />
      ))}
    </span>
  );
}
