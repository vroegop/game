import { useGame } from '../../app/store';
import { useLive } from '../../app/live';
import { gearName, gearPicture } from '../../app/names';
import { BAR_IDS, SKILLS, WARE_IDS, gearGives, wareInfo, type WareId } from '../../core/data';
import type { HomeSim } from '../../core/home/home';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Lock } from '../../ui/Lock';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

export function AnvilSheet({ leaving, onClose }: SheetProps) {
  const noBars = useLive(({ player: { stock } }) => BAR_IDS.every((bar) => !stock.count(bar)));
  const hasRod = useLive((g) => g.player.rod > 0);
  // What begins a new skill comes first, because nobody looks for it here.
  const fresh = useLive((g) => WARE_IDS.filter((gear) => isStart(g.home, gear)));
  const wares = [...fresh, ...WARE_IDS.filter((gear) => !fresh.includes(gear))];
  return (
    <Sheet title="Anvil" leaving={leaving} onClose={onClose}>
      <div className="forge">
        {wares
          .filter((gear) => gear !== 'rod' || hasRod)
          .map((gear) => (
            <Ware key={gear} gear={gear} />
          ))}
      </div>
      {noBars && <p className="note note--center">Melt ore in a furnace to get bars.</p>}
    </Sheet>
  );
}

const isStart = (home: HomeSim, gear: WareId) => !!wareInfo(gear).starts && !home.tierOf(gear);

function Ware({ gear }: { gear: WareId }) {
  const { home, player } = useGame((s) => s.game);
  const next = useLive(() => home.nextTier(gear));
  const starts = useLive(() => (isStart(home, gear) ? wareInfo(gear).starts : undefined));
  const tier = next?.tier ?? home.tierOf(gear);
  const forge = () => {
    // Close first: an open sheet would stop the hero.
    useGame.getState().openSheet(null);
    home.forge(gear);
  };
  return (
    <div className={starts ? 'ware ware--new' : 'ware'}>
      {starts && <em>New skill: {SKILLS[starts].name.toLowerCase()}</em>}
      <Picture id={gearPicture(gear, tier)} />
      <b>{gearName(gear, tier)}</b>
      <small>
        {next && !next.isOpen ? <Lock skill={next.skill} level={next.level} /> : gearGives(gear, tier)}
      </small>
      {next ? (
        <Button
          disabled={!next.isOpen || !player.stock.has(next.cost)}
          aria-label={`Forge ${gearName(gear, tier)}${next.isOpen ? '' : `, opens at ${SKILLS[next.skill].name.toLowerCase()} level ${next.level}`}`}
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
