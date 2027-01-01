import { useLive } from '../../app/live';
import { itemPicture } from '../../app/names';
import { useGame } from '../../app/store';
import {
  ARMOUR_SLOTS,
  GEAR_BAG,
  GEAR_CHEST,
  itemInfo,
  SUIT_IDS,
  pieceInfo,
  suitInfo,
  type SuitId,
} from '../../core/data';
import type { GearPlace, Items } from '../../core/rules/items';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { Load } from './Backpack';
import { ItemPicture } from './ItemPicture';
import type { SheetProps } from './SheetLayer';

/** Neither side ever looks emptier than one row. */
const FEWEST = 4;

/** Two sides, like the chest and the boat: a tap brings a piece to the other one. A whole suit can go on a stand. */
export function GearChestSheet({ leaving, onClose }: SheetProps) {
  const items = useLive((g) => g.player.items);
  return (
    <Sheet title="Gear chest" leaving={leaving} onClose={onClose}>
      <div className="cargo">
        <Load title="In the chest" n={items.chest.length} of={GEAR_CHEST} />
        <Side items={items} from="chest" to="your bag" />
        <div className="cargo__between">
          <Button disabled={!items.bag.length || !items.roomIn('chest')} onClick={() => items.stowAll()}>
            <Icon name="up" />
            Store everything
          </Button>
        </div>
        <Load title="Gear bag" n={items.bag.length} of={GEAR_BAG} />
        <Side items={items} from="bag" to="the chest" />
      </div>
      <Stands items={items} />
    </Sheet>
  );
}

function Side({ items, from, to }: { items: Items; from: GearPlace; to: string }) {
  const things = items[from];
  const isFull = !items.roomIn(from === 'bag' ? 'chest' : 'bag');
  return (
    <div className="slots slots--small slots--gear">
      {things.map((copy, index) => (
        <Button
          key={`${index}${copy.id}`}
          look="plain"
          className="slot"
          disabled={isFull}
          aria-label={`Bring ${itemInfo(copy.id).name.toLowerCase()} to ${to}`}
          onClick={() => items.move(from, index)}
        >
          <ItemPicture copy={copy} />
        </Button>
      ))}
      {Array.from({ length: Math.max(0, FEWEST - things.length) }, (_, i) => (
        <div key={i} className="slot slot--empty" />
      ))}
    </div>
  );
}

function Stands({ items }: { items: Items }) {
  const { home } = useGame((s) => s.game);
  const { suits, chest } = items;
  const partOf = (suit: SuitId) =>
    suitInfo(suit).items.filter((id) => chest.some((copy) => copy.id === id)).length;
  // The suit that is almost there tells what the chest is waiting for.
  const [next] = SUIT_IDS.filter((suit) => !suits.includes(suit) && partOf(suit)).sort(
    (a, b) => partOf(b) - partOf(a),
  );
  const show = (suit: SuitId) => {
    useGame.getState().openSheet(null);
    home.builder.showSuit(suit);
  };
  return (
    <div className="trade">
      <h3>Armour stands</h3>
      {suits.map(suitInfo).map(({ id, name, items }) => (
        <div key={id} className="deal">
          <Picture id={itemPicture(items[1]!)} />
          <b>{name} suit</b>
          <small>All five pieces go on the stand</small>
          <Button aria-label={`Put the ${name.toLowerCase()} suit on a stand`} onClick={() => show(id)}>
            <Cost goods={pieceInfo('armorstand').cost} />
          </Button>
        </div>
      ))}
      <p className="note">
        {next
          ? `${suitInfo(next).name} suit: ${partOf(next)} of ${ARMOUR_SLOTS.length} pieces are in the chest. `
          : suits.length
            ? ''
            : 'Put all five pieces of one kind in the chest to show them on a stand. '}
        To wear a suit again, take its stand down in build mode.
      </p>
    </div>
  );
}
