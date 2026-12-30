import { entries, SMELT } from '../../core/data';
import type { Helper } from '../../core/home/helpers';
import type { Piece } from '../../core/home/pieces';
import { distance } from '../../core/math';
import { useLive } from '../../app/live';
import { overlay } from '../../app/overlay';
import { useGame } from '../../app/store';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';

/** Signs that hang in the world. The views in render/home move them along with it. */
export function Signs({ hidden }: { hidden: boolean }) {
  const furnaces = useLive((g) => g.home.pieces.furnaces);
  const helpers = useLive((g) => g.home.helpers);
  const strangers = useLive((g) => g.home.strangers.list);
  return (
    <div className={`signs ${hidden ? 'signs--hidden' : ''}`}>
      <SitePrice id="gate" />
      <SitePrice id="dock" />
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
      {furnaces.map((piece) => (
        <FurnaceSign key={piece.key} piece={piece} />
      ))}
      <div ref={overlay.ref('edge')} className="edge">
        <span className="round">
          <img alt="" />
        </span>
        <i>
          <Icon name="arrow" />
        </i>
      </div>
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
  const ore = useLive(({ home, player: { stock, gear } }) => {
    if (!home.hungryFurnace) return null;
    return gear.pick > 1 && stock.count('ore') < 2 && stock.count('iron') ? 'iron' : 'ore';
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
