import { duration, percent } from '../../app/feedback';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { ENERGY, FURNITURE, pieceInfo, type PieceId } from '../../core/data';
import { awakeWith } from '../../core/rules/energy';
import { Icon } from '../../ui/Icon';
import { Lock, PlanLock } from '../../ui/Lock';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** How long the player stays awake, and the furniture that makes it longer. */
export function RestSheet({ leaving, onClose }: SheetProps) {
  const { home, player } = useGame((s) => s.game);
  const { energy } = player;
  const comfort = useLive(() => home.night.comfort);
  const furniture = useLive(() => home.night.furniture);
  const boost = useLive(() => energy.boost);
  const stormy = useLive(() => home.surprises.isStormy);
  return (
    <Sheet title="Rest and comfort" leaving={leaving} onClose={onClose}>
      <div className="rest">
        <Picture id="house" />
        <span>
          <b>Comfort {comfort}</b>
          <small>
            {energy.slows ? `Awake for ${duration(awakeWith(comfort))} a day` : 'You have no bed yet'}
          </small>
        </span>
      </div>
      <p className="note rest__note">{adviceFor(energy.slows, energy.untilTired)}</p>
      {stormy && (
        <p className="rest__storm">
          <Icon name="storm" />A storm comes tonight. Your home is safe, and the sea leaves something on the
          beach.
        </p>
      )}
      {boost > 0 && (
        <p className="note rest__note">Your meal makes you work {percent(boost)} faster today.</p>
      )}
      <h3 className="rest__title">Furniture in your house</h3>
      <div className="rest__kinds">
        {FURNITURE.map((id) => (
          <Kind key={id} id={id} has={furniture.includes(id)} />
        ))}
      </div>
    </Sheet>
  );
}

function adviceFor(slows: boolean, left: number): string {
  if (!slows) return 'Work as long as you like for now. Build a house with a bed to get some sleep.';
  if (!left) return 'You are tired and work slower. Sleep in your bed, or rest by a fire for half a day.';
  return `You get tired in ${duration(Math.ceil(left / 10) * 10)}. Every level of comfort adds ${ENERGY.perComfort} seconds.`;
}

function Kind({ id, has }: { id: PieceId; has: boolean }) {
  const { name, comfort, needs } = pieceInfo(id);
  const lock = useLive((g) => g.home.lockOn(id));
  return (
    <div
      className={`kind ${has ? 'kind--has' : ''}`}
      role="img"
      aria-label={`${name}, ${has ? 'in your house' : `gives ${comfort} comfort${lock && `. ${lock}`}`}`}
    >
      <Picture id={id} />
      <b>{name}</b>
      {lock && (needs ? <Lock {...needs} /> : <PlanLock />)}
      <i>{has ? <Icon name="check" /> : `+${comfort}`}</i>
    </div>
  );
}
