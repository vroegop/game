import { type ReactNode, useState } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { boatInfo, boatWith, type Goods } from '../../core/data';
import { percent } from '../../app/feedback';
import type { PictureId } from '../../assets/pictures';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { PriceButton } from '../../ui/PriceButton';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { Cargo } from './Cargo';
import type { SheetProps } from './SheetLayer';

type TabId = 'cargo' | 'ship';

/** The boat: what is on board, and on the other tab how to make it better and the harbor that keeps it safe. */
export function ShipSheet({ leaving, onClose }: SheetProps) {
  const { home, player } = useGame((s) => s.game);
  const boat = useLive(() => home.boat);
  const atHome = useLive(() => player.stock.land === 'home' || (boat.aboard && boat.atDock));
  const [tab, setTab] = useState<TabId>(() => (boat.damaged ? 'ship' : 'cargo'));
  const title = boat.id ? `Your ${boat.info.name.toLowerCase()}` : 'Your dock';
  const work = (
    <>
      {boat.id && <About />}
      {(atHome || boat.nextUpgrade) && <h3 className="load">Make it better</h3>}
      <div className="dishes">
        <NextUpgrade />
        <NextBoat />
        {atHome && <NextHarbor />}
      </div>
    </>
  );
  return (
    <Sheet title={title} leaving={leaving} onClose={onClose}>
      {boat.id ? (
        <>
          <div className="tabs" role="tablist">
            {(['cargo', 'ship'] as const).map((id) => (
              <Button key={id} look="plain" role="tab" aria-selected={id === tab} onClick={() => setTab(id)}>
                {id === 'cargo' ? 'Cargo' : 'Repair and upgrade'}
              </Button>
            ))}
          </div>
          <div role="tabpanel">{tab === 'cargo' ? <Cargo /> : work}</div>
        </>
      ) : (
        work
      )}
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
          <PriceButton
            cue={null}
            price={{ goods: mend }}
            disabled={!canMend}
            aria-label="Repair"
            onClick={() => home.boat.mend()}
          >
            <Cost goods={mend} />
          </PriceButton>
        </div>
      )}
    </>
  );
}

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
  return (
    <div className="dish">
      <Picture id={picture} />
      <span>
        <b>{name}</b>
        <small>{text}</small>
      </span>
      <PriceButton
        cue={null}
        price={{ goods: cost }}
        disabled={!ready}
        aria-label={name}
        onClick={() => {
          useGame.getState().openSheet(null);
          buy();
        }}
      >
        <Cost goods={cost} />
      </PriceButton>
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
