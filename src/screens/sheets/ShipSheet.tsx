import { type ReactNode, useState } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { boatInfo, boatWith, GOOD_IDS, GOODS, isLight, type GoodId, type Goods } from '../../core/data';
import { percent } from '../../app/feedback';
import type { PictureId } from '../../assets/pictures';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { Load } from './Backpack';
import type { SheetProps } from './SheetLayer';

/** Pieces that one tap brings on board or ashore. */
const HANDFUL = 10;

/** The boat: what is on board, how to make it better, and the harbor that keeps it safe. */
export function ShipSheet({ leaving, onClose }: SheetProps) {
  const { home, player } = useGame((s) => s.game);
  const boat = useLive(() => home.boat);
  const atHome = useLive(() => player.stock.land === 'home' || (boat.aboard && boat.atDock));
  return (
    <Sheet
      title={boat.id ? `Your ${boat.info.name.toLowerCase()}` : 'Your dock'}
      leaving={leaving}
      onClose={onClose}
    >
      {boat.id && (
        <>
          <About />
          <Hold />
        </>
      )}
      {(atHome || boat.nextUpgrade) && <h3 className="load">Make it better</h3>}
      <div className="dishes">
        <NextUpgrade />
        <NextBoat />
        {atHome && <NextHarbor />}
      </div>
    </Sheet>
  );
}

function About() {
  const { home, player } = useGame((s) => s.game);
  const { id, level, info, now, damaged, risk } = useLive(({ home: { boat } }) => {
    const { id, level, info, now, damaged, risk } = boat;
    return { id, level, info, now, damaged, risk };
  });
  const canMend = useLive(() => player.stock.has(info.mend));
  const { upgrades, mend } = info;
  return (
    <>
      <div className="rest">
        <Picture id={id!} />
        <span>
          <b>Speed {now.speed.toFixed(1)}</b>
          <small>
            {level} of {upgrades.length} upgrades. A storm damages it here {percent(risk)} of the time.
          </small>
        </span>
      </div>
      {damaged && (
        <div className="dish ship__broken">
          <Picture id="hammer" />
          <span>
            <b>Damaged by the storm</b>
            <small>It sails at half speed until you repair it</small>
          </span>
          <Button cue={null} disabled={!canMend} aria-label="Repair" onClick={() => home.boat.mend()}>
            <Cost goods={mend} />
          </Button>
        </div>
      )}
    </>
  );
}

/** What is on board, and what the player could bring along from this shore. */
function Hold() {
  const { home, player } = useGame((s) => s.game);
  const stock = useLive(() => player.stock);
  const { hold, inHold, holdSize, holdFree } = stock;
  const ashore = useLive(() => stock.land !== null && stock.byBoat);
  const goods = GOOD_IDS.filter((good) => hold[good] || (ashore && !isLight(good) && stock.stored(good)));
  const [picked, setPicked] = useState<GoodId | null>(null);
  const good = picked && goods.includes(picked) ? picked : null;
  const canUnload = ashore && stock.hasChest && goods.some((g) => hold[g] && stock.room(g));
  return (
    <>
      <Load title="On board" n={inHold} of={holdSize} />
      <div className="slots slots--small">
        {goods.map((id) => (
          <Button
            key={id}
            look="plain"
            className="slot"
            aria-pressed={id === good}
            aria-label={`${GOODS[id].name}, ${hold[id] ?? 0} on board`}
            onClick={() => setPicked(id === good ? null : id)}
          >
            <Picture id={id} />
            <b>
              {hold[id] ?? 0}
              {ashore && <small>/{(hold[id] ?? 0) + stock.stored(id)}</small>}
            </b>
          </Button>
        ))}
      </div>
      <div className="picked">
        {good && ashore ? (
          <>
            <p>
              <b>{GOODS[good].name}</b>
              <small>
                {hold[good] ?? 0} on board, {stock.stored(good)} on this island
              </small>
            </p>
            <Button
              className="picked__grow"
              disabled={!holdFree || !stock.stored(good)}
              onClick={() => stock.load(good, HANDFUL)}
            >
              Bring on board
            </Button>
            <Button
              className="picked__grow"
              look="sand"
              disabled={!hold[good] || !stock.room(good)}
              onClick={() => stock.unload(good, HANDFUL)}
            >
              Take ashore
            </Button>
          </>
        ) : (
          <p className="note">{ashore ? HINTS.ashore : HINTS.aboard}</p>
        )}
        {canUnload && !good && (
          <Button className="picked__grow" onClick={() => home.unloadBoat()}>
            Unload everything
          </Button>
        )}
      </div>
    </>
  );
}
const HINTS = {
  ashore: 'What you carry goes in the hold when you go on board. Tap something to take more of it along.',
  aboard: 'What you gather on a voyage goes in here. Go ashore to unload it.',
};

/** Something to pay for. The sheet closes first, so the player sees it happen. */
function Deal(props: {
  picture: PictureId;
  name: string;
  text: ReactNode;
  cost: Goods;
  ready: boolean;
  buy: () => void;
}) {
  const { picture, name, text, cost, ready, buy } = props;
  const canPay = useLive((g) => g.player.stock.has(cost));
  return (
    <div className="dish">
      <Picture id={picture} />
      <span>
        <b>{name}</b>
        <small>{text}</small>
      </span>
      <Button
        cue={null}
        disabled={!ready || !canPay}
        aria-label={name}
        onClick={() => {
          useGame.getState().openSheet(null);
          buy();
        }}
      >
        <Cost goods={cost} />
      </Button>
    </div>
  );
}

function NextUpgrade() {
  const { boat } = useGame((s) => s.game.home);
  const next = useLive(() => boat.nextUpgrade);
  const atDock = useLive(() => boat.atDock);
  if (!next || !boat.id) return null;
  return (
    <Deal
      picture={boat.id}
      name={next.name}
      text={atDock ? `Speed +${next.speed}, room +${next.hold}` : 'Only at your own dock'}
      cost={next.cost}
      ready={atDock}
      buy={() => boat.upgrade()}
    />
  );
}
function NextBoat() {
  const { home } = useGame((s) => s.game);
  const next = useLive(() => home.boat.next);
  const onDock = useLive(() => home.onDock);
  if (!next) return null;
  const { name, cost, upgrades } = boatInfo(next);
  const { speed, hold } = boatWith(next, 0);
  return (
    <Deal
      picture={next}
      name={name}
      text={
        onDock
          ? `Speed ${speed.toFixed(1)}, room for ${hold}, and ${upgrades.length} upgrades`
          : 'Build it from your dock'
      }
      cost={cost}
      ready={onDock}
      buy={() => home.buildBoat()}
    />
  );
}
function NextHarbor() {
  const { harbor } = useGame((s) => s.game.home);
  const next = useLive(() => harbor.next);
  const ready = useLive((g) => g.player.stock.land === 'home');
  if (!next) return null;
  return (
    <Deal
      picture="harbor"
      name={next.name}
      text="Storms damage your boat less often at the dock"
      cost={next.cost}
      ready={ready}
      buy={() => harbor.upgrade()}
    />
  );
}
