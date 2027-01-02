import { useState, type CSSProperties } from 'react';
import { useLive } from '../../app/live';
import { itemPicture } from '../../app/names';
import { useGame } from '../../app/store';
import { FINISH_PICTURES } from '../../app/unlocks';
import type { PictureId } from '../../assets/pictures';
import {
  clientInfo,
  FINISH_IDS,
  finishInfo,
  FORGE_BLOWS,
  GOODS,
  ORDER_BOOK,
  ORDER_METALS,
  ORDER_THINGS,
  ORDER_WOODS,
  TRAIT_IDS,
  TRAITS,
  type TraitId,
  type Traits,
} from '../../core/data';
import type { Game } from '../../core/game';
import { costOfOrder, shapeOf, traitOf, type Order, type Recipe } from '../../core/home/orders';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Lock } from '../../ui/Lock';
import { Picture } from '../../ui/Picture';
import { PriceButton } from '../../ui/PriceButton';
import { SheetFoot } from '../../ui/Sheet';

const title = (text: string) => text.replace(/^./, (c) => c.toUpperCase());
const MOST = FORGE_BLOWS * ORDER_BOOK.perBlow;

/** Torben's book: who wants what, and the choice of a metal, a wood and a last touch for it. */
export function OrderBook() {
  const { home } = useGame((s) => s.game);
  const open = useLive(() => home.orders.open);
  const lines = useLive(() => [...home.orders.open]);
  const isFirst = useLive(({ player }) => !player.quests.did('order'));
  const [picked, setPicked] = useState<Order | undefined>(lines[0]);
  const [recipe, setRecipe] = useState<Recipe>(() => firstRecipe(home));
  const order = picked && open.includes(picked) ? picked : undefined;
  return (
    <>
      {isFirst && (
        <p className="note orders__how">
          People write here what they wish for. What you choose counts, and so does every blow on gold.
        </p>
      )}
      {lines.map((one) => (
        <article key={one.client} className={one === order ? 'order order--open' : 'order'}>
          <Line
            order={one}
            isOpen={one === order}
            onPick={() => setPicked(one === order ? undefined : one)}
          />
          {one === order && <Bench order={one} recipe={recipe} onChange={setRecipe} />}
        </article>
      ))}
      {lines.length < ORDER_BOOK.open && (
        <p className="note note--center">
          {lines.length
            ? 'More people write in it in the morning.'
            : 'All done! New people write in it in the morning.'}
        </p>
      )}
    </>
  );
}
/** The best metal that there are enough bars of, and nothing special about the rest. The player finds out what fits. */
function firstRecipe({ orders, player }: Game['home']): Recipe {
  const bars = orders.bars;
  const bar = bars.findLast((id) => player.stock.count(id) >= ORDER_THINGS.sword.bars) ?? bars[0]!;
  return { bar, wood: 'wood', finish: 'plain' };
}

function Line({ order, isOpen, onPick }: { order: Order; isOpen: boolean; onPick: () => void }) {
  const { name, text, wishes, thing } = clientInfo(order.client);
  const [one, two] = wishes.map((trait) => TRAITS[trait]);
  return (
    <Button look="plain" className="order__who" aria-expanded={isOpen} onClick={onPick}>
      <Picture id={itemPicture(shapeOf(thing, 'ironbar'))} />
      <span>
        <b>{name}</b>
        <small>
          {title(ORDER_THINGS[thing].name)}: {one} and {two}
        </small>
        {isOpen && <q>{text}</q>}
      </span>
      <em>
        <Picture id="coin" label="Coins" />
        {order.coins}
      </em>
    </Button>
  );
}

function Bench({
  order,
  recipe,
  onChange,
}: {
  order: Order;
  recipe: Recipe;
  onChange: (recipe: Recipe) => void;
}) {
  const { home } = useGame((s) => s.game);
  const { orders } = home;
  const bars = useLive(() => orders.bars);
  const woods = useLive(() => orders.woods);
  const finishes = useLive(() => {
    const open = FINISH_IDS.filter((id) => orders.knowsFinish(id));
    // The next one is a goal.
    return [...open, ...FINISH_IDS.slice(open.length, open.length + 1)];
  });
  const problem = useLive(() => orders.problem(recipe));
  const { wishes, thing } = clientInfo(order.client);
  const { bar, wood, finish } = recipe;
  const cost = costOfOrder(thing, recipe);
  const best = orders.met(order, recipe, FORGE_BLOWS);
  const pays = (met: 0 | 1 | 2) => Math.round(order.coins * ORDER_BOOK.pays[met]);
  const now = orders.met(order, recipe, 0);
  return (
    <div className="order__bench">
      {wishes.map((trait, i) => (
        <Meter key={trait} trait={trait} has={traitOf(recipe, trait)} needs={order.needs[i]!} />
      ))}
      <Row
        label="Metal"
        name={GOODS[bar].name}
        traits={ORDER_METALS[bar].traits}
        wishes={wishes}
        all={bars.map((id) => ({ id, name: GOODS[id].name, picture: id }))}
        picked={bar}
        onPick={(id) => onChange({ ...recipe, bar: id })}
      />
      <Row
        label="Wood"
        name={GOODS[wood].name}
        traits={ORDER_WOODS[wood].traits}
        wishes={wishes}
        all={woods.map((id) => ({ id, name: GOODS[id].name, picture: id }))}
        picked={wood}
        onPick={(id) => onChange({ ...recipe, wood: id })}
      />
      <Row
        label="Last touch"
        name={finishInfo(finish).name}
        traits={finishInfo(finish).traits}
        wishes={wishes}
        all={finishes.map((id) => ({
          id,
          name: finishInfo(id).name,
          picture: FINISH_PICTURES[id],
          isClosed: !orders.knowsFinish(id),
        }))}
        picked={finish}
        onPick={(id) => onChange({ ...recipe, finish: id })}
      />
      <SheetFoot label={`For ${clientInfo(order.client).name}`}>
        <div className="order__foot">
          <Picture id={itemPicture(shapeOf(thing, bar))} />
          <p>
            {problem ? (
              <Lock skill="smithing" level={finishInfo(finish).level} />
            ) : (
              <>
                <b>{VERDICT[now === 2 ? 'sure' : best]}</b>
                <small>
                  Pays {best > now ? `${pays(now)} to ${pays(best)}` : pays(best)}
                  <Picture id="coin" label="coins" />
                </small>
              </>
            )}
          </p>
          <PriceButton
            look="gold"
            price={{ goods: cost }}
            disabled={problem !== ''}
            aria-label={`Forge it for ${clientInfo(order.client).name}`}
            onClick={() => {
              // Close first: an open sheet would stop the hero.
              useGame.getState().openSheet(null);
              home.smithy.forgeOrder(order, recipe);
            }}
          >
            <Cost goods={cost} />
          </PriceButton>
        </div>
      </SheetFoot>
    </div>
  );
}
const VERDICT = {
  sure: 'Just what they wish for',
  2: 'Just right, with good blows',
  1: 'Only one wish comes true',
  0: 'Not what they wish for',
} as const;

/** What the parts give, what good blows can still add, and the line that it has to reach. */
function Meter({ trait, has, needs }: { trait: TraitId; has: number; needs: number }) {
  const full = needs + MOST;
  const part = (n: number) => `${Math.min(1, n / full) * 100}%`;
  const isMet = has >= needs;
  const isInReach = has + MOST >= needs;
  return (
    <div
      className={`wish ${isMet ? 'wish--met' : isInReach ? '' : 'wish--far'}`}
      role="img"
      aria-label={`${title(TRAITS[trait])}: ${has} of ${needs}, and good blows add up to ${MOST}`}
      style={{ '--has': part(has), '--may': part(has + MOST), '--needs': part(needs) } as CSSProperties}
    >
      <b>{title(TRAITS[trait])}</b>
      <i />
      <span>
        {has}
        <small> of {needs}</small>
        {isMet && <Icon name="check" />}
      </span>
    </div>
  );
}

interface Choice<T extends string> {
  id: T;
  name: string;
  picture: PictureId;
  isClosed?: boolean;
}
function Row<T extends string>({
  label,
  name,
  traits,
  wishes,
  all,
  picked,
  onPick,
}: {
  label: string;
  name: string;
  traits: Traits;
  wishes: readonly TraitId[];
  all: readonly Choice<T>[];
  picked: T;
  onPick: (id: T) => void;
}) {
  return (
    <>
      <p className="order__row">
        <b>{name}</b>
        {TRAIT_IDS.filter((id) => traits[id]).map((id) => (
          <small key={id} className={wishes.includes(id) ? 'order__helps' : ''}>
            +{traits[id]} {TRAITS[id]}
          </small>
        ))}
      </p>
      <div className="metals order__choice" role="radiogroup" aria-label={label}>
        {all.map(({ id, name, picture, isClosed }) => (
          <Button
            key={id}
            look="plain"
            role="radio"
            aria-checked={id === picked}
            aria-label={name}
            className={isClosed ? 'order__closed' : ''}
            onClick={() => onPick(id)}
          >
            <Picture id={picture} />
          </Button>
        ))}
      </div>
    </>
  );
}
