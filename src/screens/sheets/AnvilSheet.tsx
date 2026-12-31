import { useGame } from '../../app/store';
import { useLive } from '../../app/live';
import { gearName, gearPicture } from '../../app/names';
import {
  BAR_IDS,
  GOODS,
  NAIL_BAR_IDS,
  NAILS,
  SKILLS,
  WARE_IDS,
  gearGives,
  wareInfo,
  type NailBarId,
  type Needs,
  type WareId,
} from '../../core/data';
import type { HomeSim } from '../../core/home/home';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Lock } from '../../ui/Lock';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { AnvilUpgrade } from './AnvilUpgrade';
import type { SheetProps } from './SheetLayer';

export function AnvilSheet({ leaving, onClose }: SheetProps) {
  const noBars = useLive(({ player: { stock } }) => BAR_IDS.every((bar) => !stock.count(bar)));
  const hasRod = useLive((g) => g.player.rod > 0);
  // The first tools go before everything else.
  const knowsNails = useLive((g) => !g.player.quests.learning);
  // What begins a new skill comes first, because nobody looks for it here.
  const fresh = useLive((g) => WARE_IDS.filter((gear) => isStart(g.home, gear)));
  const wares = [...fresh, ...WARE_IDS.filter((gear) => !fresh.includes(gear))];
  return (
    <Sheet title="Anvil" leaving={leaving} onClose={onClose}>
      {knowsNails && <AnvilUpgrade />}
      {knowsNails && <Nails />}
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

const takes = ({ skill, level }: Needs) => `takes ${SKILLS[skill].name.toLowerCase()} level ${level}`;
const isStart = (home: HomeSim, gear: WareId) => !!wareInfo(gear).starts && !home.tierOf(gear);

/** One tap, and the hero makes nails until the bars run out or the player walks on. */
function Nails() {
  const { player } = useGame((s) => s.game);
  const count = useLive(() => player.stock.count('nails'));
  const bars = useLive(() =>
    NAIL_BAR_IDS.filter((bar) => player.meets({ skill: 'smithing', level: NAILS[bar].level })).slice(-3),
  );
  return (
    <div className="nails">
      <Picture id="nails" />
      <p>
        <b>Nails</b>
        <small>You have {count}</small>
      </p>
      {bars.map((bar) => (
        <NailButton key={bar} bar={bar} />
      ))}
    </div>
  );
}
function NailButton({ bar }: { bar: NailBarId }) {
  const { home, player } = useGame((s) => s.game);
  const has = useLive(() => player.stock.count(bar) > 0);
  const { gives } = NAILS[bar];
  return (
    <Button
      disabled={!has}
      aria-label={`Forge ${gives} nails from a ${GOODS[bar].name.toLowerCase()}`}
      onClick={() => {
        useGame.getState().openSheet(null);
        home.forgeNails(bar);
      }}
    >
      <Picture id={bar} />+{gives}
    </Button>
  );
}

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
        {next?.locks.length
          ? next.locks.map((need) => <Lock key={need.skill} {...need} />)
          : gearGives(gear, tier)}
      </small>
      {next ? (
        <Button
          disabled={!next.isOpen || !player.stock.has(next.cost)}
          aria-label={[`Forge ${gearName(gear, tier)}`, ...next.locks.map(takes)].join(', ')}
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
