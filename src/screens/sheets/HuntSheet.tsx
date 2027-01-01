import { captainName, itemPicture } from '../../app/names';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import {
  BOOSTS,
  BOSS_EVERY,
  CAPTAIN_IDS,
  captainInfo,
  GOODS,
  PART_IDS,
  PARTS,
  pieceInfo,
  type CaptainId,
  type PartId,
  weaponAgainst,
  weaponInfo,
  type Fighting,
  type WeaponId,
} from '../../core/data';
import { captainAt } from '../../core/rules/waves';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Medals } from '../../ui/Medals';
import { Picture } from '../../ui/Picture';
import type { PictureId } from '../../assets/pictures';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** At the gate: which captain comes first, and what to take along. */
export function HuntSheet({ leaving, onClose }: SheetProps) {
  const { home, player } = useGame((s) => s.game);
  const parts = useLive(() => PART_IDS.filter((part) => player.stock.count(part) > 0));
  const enter = () => {
    onClose();
    home.enterGate();
  };
  return (
    <Sheet title="Who do you hunt?" leaving={leaving} onClose={onClose}>
      <p className="note">
        Your choice comes at wave {BOSS_EVERY}. The others follow, and they are stronger.
      </p>
      <div className="hunt" role="radiogroup" aria-label="The first captain">
        {CAPTAIN_IDS.map((id) => (
          <CaptainCard key={id} id={id} />
        ))}
      </div>
      <Advice />
      <Fears />
      {parts.length > 0 && (
        <>
          <h3 className="rest__title">Take along, for this trip only</h3>
          <div className="charms">
            {parts.map((part) => (
              <Charm key={part} part={part} />
            ))}
          </div>
        </>
      )}
      <Button cue={null} className="btn--wide hunt__enter" onClick={enter}>
        Enter the Wildlands
      </Button>
    </Sheet>
  );
}

function CaptainCard({ id }: { id: CaptainId }) {
  const { hunts } = useGame((s) => s.game.player);
  const chosen = useLive(() => hunts.prey === id);
  const wave = useLive(() => waveOf(id, hunts.prey));
  const rank = hunts.rankOf(id);
  const { name, drops } = captainInfo(id);
  return (
    <Button
      look="plain"
      className={`captain ${rank ? '' : 'captain--unknown'}`}
      role="radio"
      aria-checked={chosen}
      aria-label={`${rank ? captainName(id) : 'Someone new'}, wave ${wave}, drops ${GOODS[drops].name.toLowerCase()}`}
      onClick={() => home().hunt(id)}
    >
      <small className="captain__wave">Wave {wave}</small>
      <Picture id={id} />
      <b>{rank ? name : '???'}</b>
      <Medals rank={rank} />
      <span className="captain__drops">
        <Picture id={drops} />
      </span>
    </Button>
  );
}
const home = () => useGame.getState().game.home;
const waveOf = (id: CaptainId, prey: CaptainId): number =>
  [1, 2, 3].map((n) => n * BOSS_EVERY).find((wave) => captainAt(wave, prey) === id)!;

/** What to know about the captain that was chosen. */
function Advice() {
  const { hunts } = useGame((s) => s.game.player);
  const prey = useLive(() => hunts.prey);
  const { fights, tip, drops, style } = captainInfo(prey);
  const builds = pieceInfo(PARTS[drops].builds);
  const rank = hunts.rankOf(prey);
  return (
    <div className="hunt__advice">
      <p>
        <b>{rank ? captainName(prey) : 'Someone you never met'}</b>
        {fights}.{rank > 0 && ` ${tip}.`} It fears {FEARED[weaponAgainst(style)]}.
      </p>
      <p>
        <Picture id={drops} />
        <span>
          Drops {PARTS[drops].many}, for a {builds.name.toLowerCase()}
        </span>
      </p>
    </div>
  );
}

const FEARED: Record<WeaponId, string> = { sword: 'your sword', bow: 'arrows', staff: 'spells' };
const SKELETONS: readonly { style: Fighting; name: string; picture: PictureId }[] = [
  { style: 'melee', name: 'Shields', picture: 'boneShield' },
  { style: 'ranged', name: 'Archers', picture: 'boneBow' },
  { style: 'magic', name: 'Mages', picture: 'boneStaff' },
];
/** What hits each kind of skeleton twice as hard, and whether the player can use it. */
function Fears() {
  const { items, stock } = useGame((s) => s.game.player);
  return (
    <>
      <h3 className="rest__title">What skeletons fear</h3>
      <ul className="fears">
        {SKELETONS.map(({ style, name, picture }) => {
          const weapon = weaponAgainst(style);
          const { uses } = weaponInfo(weapon);
          const own = items.worn[weapon]?.id;
          const left = !uses ? 1 : uses === 'arrow' ? stock.arrows : stock.count(uses);
          const without = weapon !== 'sword' && !own ? `No ${weapon} yet` : '';
          return (
            <li key={style} className={without || !left ? 'fears__short' : ''}>
              <Picture id={picture} />
              <Icon name="arrow" />
              <Picture id={own ? itemPicture(own) : `${weapon}2`} />
              <b>{name}</b>
              <small>{without || (uses ? `${left} ${GOODS[uses].name.toLowerCase()}` : FEARED.sword)}</small>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** One part that is used up at the start of the trip. */
function Charm({ part }: { part: PartId }) {
  const { hunts, stock } = useGame((s) => s.game.player);
  const packed = useLive(() => hunts.packed.has(part));
  const count = useLive(() => stock.count(part));
  const { name, gives } = BOOSTS[PARTS[part].charm];
  return (
    <Button
      look="plain"
      className="charm"
      role="checkbox"
      aria-checked={packed}
      aria-label={`Use one ${GOODS[part].name.toLowerCase()} of ${count}: ${gives}`}
      onClick={() => home().pack(part)}
    >
      <span className="charm__part">
        <Picture id={part} />
        <i>{count}</i>
      </span>
      <span>
        <b>{name}</b>
        <small>{gives}</small>
      </span>
      <i className="charm__check">{packed && <Icon name="check" />}</i>
    </Button>
  );
}
