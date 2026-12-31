import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { BAITS, fishInfo, type BaitId } from '../../core/data';
import type { Offer } from '../../core/home/home';
import type { FishChance } from '../../core/rules/fishing';
import { audio } from '../../platform/audio';
import { haptic } from '../../platform/haptics';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';
import { QuickCard, QuickMenu } from '../../ui/QuickMenu';

/** Beside the water: the button to cast, and the bait once the player has any. */
export function CastMenu({ offer }: { offer: Offer }) {
  const { home } = useGame((s) => s.game);
  const baits = useLive(() => home.fishing.baits);
  const cast = (
    <Button className="action action--cast" disabled={!offer.ready} onClick={() => home.accept()}>
      <span className="catch">
        {offer.label}
        <Fishes list={offer.fishes ?? []} />
      </span>
    </Button>
  );
  const isShut = useLive(() => home.fishing.baitShut);
  if (!baits.length || isShut) return cast;
  return (
    <QuickMenu label="Bait" leaving={false} top={cast} onClose={() => home.fishing.shutBait(true)}>
      <Bait id={null} />
      {baits.map((id) => (
        <Bait key={id} id={id} />
      ))}
    </QuickMenu>
  );
}

const percent = (chance: number) => (chance < 0.01 ? '<1%' : `${Math.round(chance * 100)}%`);

/** Every fish that may bite here, with its chance in the color of its rarity. */
function Fishes({ list }: { list: readonly FishChance[] }) {
  return (
    <span className="catch__fishes">
      {list.map(({ id, chance }) => (
        <span key={id}>
          <Picture id={id} label={fishInfo(id).name} />
          <i className={`rarity rarity--${fishInfo(id).rarity}`}>{percent(chance)}</i>
        </span>
      ))}
    </span>
  );
}

/** Something for on the hook. The chances on the button change with it. */
function Bait({ id }: { id: BaitId | null }) {
  const { home, player } = useGame((s) => s.game);
  const chosen = useLive(() => home.fishing.bait === id);
  const count = useLive(() => (id ? player.stock.count(BAITS[id].good) : 0));
  const pick = () => {
    audio.play('tap');
    haptic('light');
    home.fishing.putOn(id);
  };
  const label = id ? `${BAITS[id].name}, you have ${count}. ${BAITS[id].note}` : 'No bait';
  return (
    <QuickCard label={label} className="quick-card--bait" pressed={chosen} onPick={pick}>
      <Picture id={id ? BAITS[id].good : 'rod'} />
      {id && <i className="quick-card__count">{count}</i>}
      <b>{id ? BAITS[id].name : 'No bait'}</b>
    </QuickCard>
  );
}
