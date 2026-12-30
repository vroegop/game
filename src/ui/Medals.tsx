import { BEST_RANK, MEDALS, type Rank } from '../core/data';

/** Three stones that show how strong the strongest captain was that the player beat. */
export function Medals({ rank }: { rank: Rank | 0 }) {
  return (
    <span className="medals" role="img" aria-label={rank ? `${MEDALS[rank]} trophy` : 'No trophy yet'}>
      {Array.from({ length: BEST_RANK }, (_, i) => (
        <i key={i} className={i < rank ? `medal--${i + 1}` : ''} />
      ))}
    </span>
  );
}
