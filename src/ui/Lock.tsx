import {
  FAVORS,
  folkInfo,
  pieceInfo,
  SKILLS,
  TRADER,
  type FolkId,
  type Needs,
  type PieceId,
} from '../core/data';
import { Icon } from './Icon';

/** What a skill still has to be before this opens. */
export function Lock({ skill, level }: Needs) {
  return (
    <span className="lock">
      <Icon name="lock" />
      {SKILLS[skill].name} {level}
    </span>
  );
}
/** Something else comes first. */
export function NoteLock({ children }: { children: string }) {
  return (
    <span className="lock">
      <Icon name="lock" />
      {children}
    </span>
  );
}
/** Whatever a piece still waits for. */
export function PieceLock({ id }: { id: PieceId }) {
  const { needs, giftOf, fourFires } = pieceInfo(id);
  if (fourFires) return <NoteLock>Light all four fires</NoteLock>;
  return needs ? <Lock {...needs} /> : <PlanLock from={giftOf} />;
}
/** A neighbour shows it to a friend, or else the trader has the plan for this. */
function PlanLock({ from }: { from?: FolkId | undefined }) {
  if (from)
    return (
      <span className="lock" aria-label={`${folkInfo(from).name} shows you at ${FAVORS.gift} hearts`}>
        <Icon name="heart" />
        {FAVORS.gift} with {folkInfo(from).name}
      </span>
    );
  return (
    <span className="lock">
      <Icon name="lock" />
      Ask {TRADER.name}
    </span>
  );
}
