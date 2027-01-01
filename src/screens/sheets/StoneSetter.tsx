import { useState } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { GOODS, itemInfo, stoneGives, stoneName, type StoneId } from '../../core/data';
import type { JewelAt } from '../../core/rules/items';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { PriceButton } from '../../ui/PriceButton';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { ItemPicture } from './ItemPicture';

/** Choose a ring or a necklace, and then the stone for it. Nothing is lost: a stone comes out whole again. */
export function StoneSetter() {
  const { home, player } = useGame((s) => s.game);
  const { mine } = home;
  const items = useLive(() => player.items);
  const known = useLive(() => mine.knownStones);
  const jewels = useLive(() => items.jewels);
  const [picked, setPicked] = useState<JewelAt | undefined>(undefined);
  const at = picked !== undefined && jewels.includes(picked) ? picked : jewels[0];
  const copy = at === undefined ? null : items.jewelAt(at);
  if (at === undefined || !copy)
    return (
      <div className="nails setter__first">
        <Picture id={known[0] ?? 'amber'} />
        <p>
          <b>Precious stones</b>
          <small>Forge a ring or a necklace, and set one in it</small>
        </p>
      </div>
    );
  const { stone } = copy;
  return (
    <section className="setter" aria-label="Precious stones">
      <div className="setter__jewels" role="radiogroup" aria-label="Ring or necklace">
        {jewels.map((one) => {
          const jewel = items.jewelAt(one)!;
          return (
            <Button
              key={one}
              look="plain"
              role="radio"
              className="slot"
              aria-checked={one === at}
              aria-label={itemInfo(jewel.id).name}
              onClick={() => setPicked(one)}
            >
              <ItemPicture copy={jewel} />
              <small>{typeof one === 'number' ? 'In your bag' : 'Worn'}</small>
            </Button>
          );
        })}
      </div>
      <div className="setter__now">
        <p>
          <b>{itemInfo(copy.id).name}</b>
          <small>
            {stone ? `${stoneName(stone)}: ${lower(stoneGives(stone))}` : 'Nothing is set in it yet'}
          </small>
        </p>
        {stone && (
          <Button look="sand" cue="back" onClick={() => mine.takeStone(at)}>
            Take out
          </Button>
        )}
      </div>
      {known.map((id) => (
        <StoneRow key={id} id={id} at={at} isIn={stone?.id === id} />
      ))}
      <p className="note setter__note">
        Jewelry only works while you wear it. You can always take a stone out again, and all of it comes back.
      </p>
    </section>
  );
}

function StoneRow({ id, at, isIn }: { id: StoneId; at: JewelAt; isIn: boolean }) {
  const { home, player } = useGame((s) => s.game);
  const next = useLive(() => home.mine.sizeFor(at, id));
  const count = useLive(() => player.stock.count(id));
  const { name } = GOODS[id];
  return (
    <div className={`nails ${isIn ? 'setter__in' : ''}`}>
      <Picture id={id} />
      <p>
        <b>{next ? stoneName({ id, size: next.size }) : name}</b>
        <small>{next ? stoneGives({ id, size: next.size }) : 'Flawless. It gets no better'}</small>
        <small>You have {count}</small>
      </p>
      {next ? (
        <PriceButton
          cue={null}
          price={{ goods: { [id]: next.cost } }}
          aria-label={`Set ${stoneName({ id, size: next.size }).toLowerCase()}`}
          onClick={() => home.mine.setStone(at, id)}
        >
          <Cost goods={{ [id]: next.cost }} />
        </PriceButton>
      ) : (
        <Icon name="check" />
      )}
    </div>
  );
}
const lower = (text: string) => text.replace(/^./, (c) => c.toLowerCase());
