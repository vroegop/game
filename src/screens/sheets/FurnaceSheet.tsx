import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { GOODS, SMELT, type OreId } from '../../core/data';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** What the furnace makes. It keeps doing that until the player chooses something else. */
export function FurnaceSheet({ leaving, onClose }: SheetProps) {
  const { home, player } = useGame((s) => s.game);
  const ores = useLive(() => home.knownOres);
  const gems = useLive(() => home.rushPrice);
  const isTwin = useLive(() => !!home.nearFurnace?.furnace?.twin);
  const rush = () => {
    onClose();
    home.rushFurnace();
  };
  return (
    <Sheet title={isTwin ? 'Twin furnace' : 'Furnace'} leaving={leaving} onClose={onClose}>
      <p className="note">
        {isTwin
          ? 'Choose what to melt. Two bars melt at the same time.'
          : 'Choose what to melt. It goes on with that while you stand close.'}
      </p>
      <div className="forge forge--metals">
        {ores.map((ore) => (
          <Metal key={ore} ore={ore} onClose={onClose} />
        ))}
      </div>
      {gems > 0 && (
        <Button
          look="sand"
          className="btn--wide furnace__rush"
          disabled={player.stock.gems < gems}
          onClick={rush}
        >
          Finish now <Cost gems={gems} />
        </Button>
      )}
    </Sheet>
  );
}

function Metal({ ore, onClose }: { ore: OreId; onClose: () => void }) {
  const { home, player } = useGame((s) => s.game);
  const { gives, needs } = SMELT[ore];
  const chosen = useLive(() => home.nearFurnace?.furnace?.makes === ore);
  const count = useLive(() => player.stock.count(gives));
  const { name } = GOODS[gives];
  const choose = () => {
    home.smelt(ore);
    onClose();
  };
  return (
    <div className={`ware ${chosen ? 'ware--chosen' : ''}`}>
      <Picture id={gives} />
      <b>{name}</b>
      <small>
        {chosen ? (
          <span className="ware__now">
            <Icon name="check" /> Makes this now
          </span>
        ) : (
          `You have ${count}`
        )}
      </small>
      <Button aria-label={`Make ${name.toLowerCase()}s`} aria-pressed={chosen} onClick={choose}>
        <Cost goods={needs} />
      </Button>
    </div>
  );
}
