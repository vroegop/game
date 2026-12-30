import { useGame } from '../../app/store';
import { useLive } from '../../app/live';
import { gearName, gearPicture } from '../../app/names';
import { BAR_IDS, GEAR_IDS, gearGives, type GearId } from '../../core/data';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Lock } from '../../ui/Lock';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

export function AnvilSheet({ leaving, onClose }: SheetProps) {
  const noBars = useLive(({ player: { stock } }) => BAR_IDS.every((bar) => !stock.count(bar)));
  return (
    <Sheet title="Anvil" leaving={leaving} onClose={onClose}>
      <div className="forge">
        {GEAR_IDS.map((gear) => (
          <Ware key={gear} gear={gear} />
        ))}
      </div>
      {noBars && <p className="note note--center">Melt ore in a furnace to get bars.</p>}
    </Sheet>
  );
}

function Ware({ gear }: { gear: GearId }) {
  const { home, player } = useGame((s) => s.game);
  const next = useLive(() => home.nextTier(gear));
  const tier = next?.tier ?? player.gear[gear];
  const forge = () => {
    // Close first: an open sheet would stop the hero.
    useGame.getState().openSheet(null);
    home.forge(gear);
  };
  return (
    <div className="ware">
      <Picture id={gearPicture(gear, tier)} />
      <b>{gearName(gear, tier)}</b>
      <small>
        {next && !next.isOpen ? <Lock skill="smithing" level={next.level} /> : gearGives(gear, tier)}
      </small>
      {next ? (
        <Button
          disabled={!next.isOpen || !player.stock.has(next.cost)}
          aria-label={`Forge ${gearName(gear, tier)}${next.isOpen ? '' : `, opens at smithing level ${next.level}`}`}
          onClick={forge}
        >
          <Cost goods={next.cost} />
        </Button>
      ) : (
        <span className="ware__best">
          <Icon name="check" /> The best there is
        </span>
      )}
    </div>
  );
}
