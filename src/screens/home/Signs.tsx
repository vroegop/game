import type { PictureId } from '../../assets/pictures';
import { entries, LANDMARKS, ORE_IDS, SMELT, TRADER } from '../../core/data';
import type { Helper } from '../../core/home/helpers';
import type { Piece } from '../../core/home/pieces';
import { distance } from '../../core/math';
import { mustChoose } from '../../core/rules/furnace';
import { useLive } from '../../app/live';
import { campSign, overlay } from '../../app/overlay';
import { useGame } from '../../app/store';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';

/** Signs that hang in the world. The views in render/home move them along with it. */
export function Signs({ hidden }: { hidden: boolean }) {
  const furnaces = useLive((g) => g.home.pieces.furnaces);
  const helpers = useLive((g) => g.home.helpers);
  const overview = useGame((s) => s.overview);
  const strangers = useLive((g) => g.home.strangers.list);
  return (
    <div className={`signs ${hidden ? 'signs--hidden' : ''}`}>
      <SitePrice id="gate" />
      <SitePrice id="dock" />
      <HousePrice />
      <RepairPrice />
      <FurnaceNeed />
      {helpers.map((helper) => (
        <HelperSign key={helper.owner} helper={helper} />
      ))}
      {strangers.map(({ id }) => (
        <div key={id} ref={overlay.ref(`stranger-${id}`)} className="helper-sign helper-sign--calls">
          <Ring>
            <b>!</b>
          </Ring>
        </div>
      ))}
      <div ref={overlay.ref('trader')} className="helper-sign helper-sign--calls">
        <Ring>
          <b>!</b>
        </Ring>
      </div>
      {furnaces.map((piece) => (
        <FurnaceSign key={piece.key} piece={piece} />
      ))}
      {overview && <FarSigns />}
      <div ref={overlay.ref('cast-ring')} className="cast-ring">
        <svg viewBox="-160 -160 320 320" aria-hidden>
          <circle className="cast-ring__closing" />
          <circle className="cast-ring__band" />
        </svg>
      </div>
      {['news-edge', 'edge'].map((name) => (
        <div key={name} ref={overlay.ref(name)} className={`edge ${name}`}>
          <span className="round">
            <img alt="" />
          </span>
          <i>
            <Icon name="arrow" />
          </i>
        </div>
      ))}
    </div>
  );
}

/** What to know from high up: where the player, their home and the places they found are. */
function FarSigns() {
  const { home } = useGame((s) => s.game);
  const camps = useLive(() => home.camps.used);
  const boat = useLive(() => (home.boat.aboard ? null : home.boat.id));
  const found = useLive(() => home.explorer.found.length);
  const { repairs, explorer } = home;
  return (
    <>
      {camps.map((camp) => (
        <FarSign
          key={campSign(camp)}
          sign={campSign(camp)}
          picture={camp.bed ? 'house' : 'campfire'}
          label={camp.bed ? 'Your house' : 'Your camp'}
        />
      ))}
      <FarSign sign="far-gate" picture="gate" label="The gate" />
      {boat && <FarSign sign="far-boat" picture={boat} label="Your boat" />}
      {explorer.found.slice(0, found).map((id) => (
        <FarSign
          key={id}
          sign={`far-${id}`}
          picture={id}
          label={LANDMARKS[id].name}
          broken={!repairs.isDone(id)}
        />
      ))}
      <FarSign sign="far-wreck" picture="flotsam" label="The wreck on the beach" />
      <FarSign sign="far-trader" picture="trader" label={`${TRADER.name} the trader`} />
      <FarSign sign="far-treasure" picture="treasuremap" label="Buried treasure" />
      <div ref={overlay.ref('far-hero')} className="far-hero">
        <Icon name="here" />
      </div>
    </>
  );
}
interface FarSignProps {
  sign: string;
  picture: PictureId;
  label: string;
  /** A hammer says that it still has to be repaired. */
  broken?: boolean;
}
function FarSign({ sign, picture, label, broken = false }: FarSignProps) {
  return (
    <div ref={overlay.ref(sign)} className={`far-sign ${broken ? 'far-sign--ruin' : ''}`}>
      <span className="round">
        <Picture id={picture} label={label} />
        {broken && (
          <i>
            <Picture id="hammer" label="To be repaired" />
          </i>
        )}
      </span>
    </div>
  );
}

/** What the old gate or the dock still needs. */
function SitePrice({ id }: { id: 'gate' | 'dock' }) {
  const { home, player } = useGame((s) => s.game);
  const shown = useLive(() => {
    const site = home[id];
    const near = distance(site, home.hero.position) < 9;
    const known = id === 'gate' || player.quests.reached('dock');
    return !site.open && known && (near || player.quests.pinned === id);
  });
  const left = Object.fromEntries(entries(home[id].left).filter(([, n]) => n > 0));
  return (
    <div ref={overlay.ref(`${id}-price`)} className="sign" hidden={!shown}>
      <Cost goods={left} />
    </div>
  );
}

/** The wood that a planned house still needs. */
function HousePrice() {
  const { plan, hero } = useGame((s) => s.game.home);
  const wood = useLive(({ player }) => {
    if (!plan.at) return 0;
    const wanted = player.quests.pinned === 'room' || player.quests.pinned === 'helper';
    return wanted || distance(plan.at, hero.position) < 14 ? plan.woodLeft : 0;
  });
  return (
    <div ref={overlay.ref('house-price')} className="sign" hidden={!wood}>
      <Cost goods={{ wood }} />
    </div>
  );
}

/** What the ruin beside the hero still needs. */
function RepairPrice() {
  const { repairs } = useGame((s) => s.game.home);
  const near = useLive((g) => g.home.repairs.near);
  const left = useLive(() => (near ? entries(repairs.needs(near)).filter(([, n]) => n > 0) : []));
  return (
    <div ref={overlay.ref('repair-price')} className="sign" hidden={!left.length}>
      <Cost goods={Object.fromEntries(left)} />
    </div>
  );
}

/** Beside an empty furnace: what it wants to have. */
function FurnaceNeed() {
  const ore = useLive(({ home, player: { stock } }) => {
    const furnace = home.hungryFurnace?.furnace;
    // The button asks for a choice then.
    if (!furnace || mustChoose(furnace, stock)) return null;
    if (furnace.makes) return furnace.makes;
    return ORE_IDS.find((id) => stock.count(id) > 1) ?? ORE_IDS.find((id) => stock.count(id)) ?? 'ore';
  });
  return (
    <div ref={overlay.ref('furnace-need')} className="sign" hidden={!ore}>
      {ore && <Cost goods={SMELT[ore].needs} />}
    </div>
  );
}

/** Above a burning furnace: what is in it, and how many still have to come. */
function FurnaceSign({ piece }: { piece: Piece }) {
  const { queue, out } = piece.furnace!;
  const first = queue[0];
  const bar = first ? SMELT[first].gives : out[0];
  return (
    <div ref={overlay.ref(`furnace-${piece.key}`)} className="furnace-sign" hidden={!bar}>
      <Ring>{bar && <Picture id={bar} />}</Ring>
      <small>{queue.length || '!'}</small>
    </div>
  );
}

/** Above a helper who is close: what they gather, and how far the next piece is. */
function HelperSign({ helper }: { helper: Helper }) {
  const doing = useLive(() => helper.activity);
  const isBusy = doing.what === 'gather' || doing.what === 'bring';
  return (
    <div
      ref={overlay.ref(`helper-${helper.owner}`)}
      className={`helper-sign ${isBusy ? '' : 'helper-sign--idle'}`}
      hidden={doing.what === 'sleep'}
    >
      <Ring>{isBusy ? <Picture id={doing.duty} /> : <b>!</b>}</Ring>
    </div>
  );
}
