import { trophyPicture } from '../../app/names';
import { useLive } from '../../app/live';
import { captainInfo, pieceInfo, type PieceId } from '../../core/data';
import { Cost } from '../../ui/Cost';
import { Lock, NoteLock, PlanLock } from '../../ui/Lock';
import { Medals } from '../../ui/Medals';
import { Picture } from '../../ui/Picture';

/** A trophy is known by its captain, and a second furnace is not the same as the first. */
export function useCardName(id: PieceId): string {
  const { wonFrom } = pieceInfo(id);
  const { name } = useLive((g) => g.home.saleOf(id));
  return wonFrom ? captainInfo(wonFrom).name : name;
}

/** A trophy looks as good as the captain was strong. */
export function PiecePicture({ id }: { id: PieceId }) {
  const { wonFrom } = pieceInfo(id);
  const rank = useLive(({ player }) => (wonFrom ? player.hunts.rankOf(wonFrom) : 0));
  return <Picture id={wonFrom ? trophyPicture(wonFrom, rank) : id} />;
}

/** What a piece costs, or what it still waits for. */
export function Price({ id }: { id: PieceId }) {
  const { needs, wonFrom, giftOf, kind } = pieceInfo(id);
  const { cost } = useLive((g) => g.home.saleOf(id));
  const locked = useLive((g) => g.home.lockOn(id) !== '');
  const { rank, seeds } = useLive(({ player }) => ({
    rank: wonFrom ? player.hunts.rankOf(wonFrom) : 0,
    seeds: player.stock.seeds,
  }));
  if (locked && id === 'furnace') return <NoteLock>Enlarge yours first</NoteLock>;
  if (locked) return needs ? <Lock {...needs} /> : <PlanLock from={giftOf} />;
  if (rank) return <Medals rank={rank} />;
  if (kind === 'seed')
    return (
      <>
        <Cost goods={cost} />
        <span className="cost">
          <i className={seeds ? '' : 'short'}>{seeds} left</i>
        </span>
      </>
    );
  return <Cost goods={cost} later={id === 'house'} />;
}
