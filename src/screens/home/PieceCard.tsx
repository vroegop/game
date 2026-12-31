import { trophyPicture } from '../../app/names';
import { useLive } from '../../app/live';
import { captainInfo, pieceInfo, type PieceId } from '../../core/data';
import { Cost } from '../../ui/Cost';
import { Lock, PlanLock } from '../../ui/Lock';
import { Medals } from '../../ui/Medals';
import { Picture } from '../../ui/Picture';

/** A trophy is known by its captain. */
export function cardName(id: PieceId): string {
  const { wonFrom, name } = pieceInfo(id);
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
  const { cost, needs, wonFrom, giftOf, kind } = pieceInfo(id);
  const locked = useLive((g) => g.home.lockOn(id) !== '');
  const { rank, seeds } = useLive(({ player }) => ({
    rank: wonFrom ? player.hunts.rankOf(wonFrom) : 0,
    seeds: player.stock.seeds,
  }));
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
