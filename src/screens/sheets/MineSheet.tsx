import type { CSSProperties } from 'react';
import { itemPicture, nameOf, workText } from '../../app/names';
import { percent } from '../../app/feedback';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import type { PictureId } from '../../assets/pictures';
import {
  DEEP_MINE,
  entries,
  GOODS,
  isStone,
  itemOf,
  layerFrom,
  layerInfo,
  LAYERS,
  MINE_UPGRADE_IDS,
  mineUpgrade,
  type MineUpgradeId,
  TIERS,
} from '../../core/data';
import type { DeepMine } from '../../core/home/deepMine';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { PriceButton } from '../../ui/PriceButton';
import { useClock } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { shortTime } from '../../ui/time';
import type { SheetProps } from './SheetLayer';

/** The shaft with its layers, what the crew dug up, who they are, and what makes the mine better. */
export function MineSheet({ leaving, onClose }: SheetProps) {
  const { mine } = useGame((s) => s.game.home);
  // The crew digs on while the player looks.
  useClock();
  useLive(() => mine.version);
  return (
    <Sheet title="Deep Mine" leaving={leaving} onClose={onClose}>
      <Shaft mine={mine} />
      <Wall mine={mine} />
      <Cart mine={mine} />
      <Crew mine={mine} />
      <div className="mine__better">
        {MINE_UPGRADE_IDS.map((id) => (
          <Upgrade key={id} id={id} mine={mine} />
        ))}
      </div>
    </Sheet>
  );
}

/** A cut through the hill. Every layer that is open can be dug in, and the one below it is still a secret. */
function Shaft({ mine }: { mine: DeepMine }) {
  const { open, at, crew, depth } = mine;
  return (
    <div className="shaft" role="radiogroup" aria-label="Where the crew digs">
      <div className="shaft__top">
        <Picture id="minelift" />
      </div>
      {LAYERS.slice(0, open).map(({ name, stone }, i) => {
        const { to } = layerInfo(i);
        const from = layerFrom(i);
        const isLast = i === open - 1;
        // The endless one has no bottom to come closer to.
        const part = !isLast ? 1 : to === Infinity ? 0.6 : (depth - from) / (to - from);
        return (
          <Button
            key={name}
            look="plain"
            role="radio"
            className="shaft__layer"
            style={
              {
                '--earth': `var(--earth-${i + 1})`,
                '--dug': part,
                '--spot': `${40 + ((i * 23) % 50)}%`,
              } as CSSProperties
            }
            aria-checked={i === at}
            aria-label={`${name}, with ${GOODS[stone].name.toLowerCase()}`}
            onClick={() => mine.digAt(i)}
          >
            <span className="shaft__hole">
              <i className="shaft__rope" />
              {i === at && (
                <span className="shaft__crew">
                  {crew.map((id) => (
                    <Picture key={id} id={id} />
                  ))}
                </span>
              )}
            </span>
            <span className="shaft__name">
              <b>{name}</b>
              <small>
                {isLast && depth < to ? (
                  <>
                    <em>{Math.floor(depth)} m</em>
                    {to < Infinity && ` of ${to}`}
                  </>
                ) : (
                  `${from} to ${to} m`
                )}
              </small>
            </span>
            <span className="shaft__finds">
              {mine.goodsIn(i).map(({ good }) => (
                <Picture key={good} id={good} />
              ))}
              <Picture id={stone} />
            </span>
          </Button>
        );
      })}
      {open < LAYERS.length && (
        <p className="shaft__layer shaft__layer--dark">
          <span className="shaft__hole" />
          <span className="shaft__name">
            <b>???</b>
            <small>Behind the wall at {layerInfo(open - 1).to} metres</small>
          </span>
        </p>
      )}
    </div>
  );
}

/** What it takes to get further, once the crew cannot. */
function Wall({ mine }: { mine: DeepMine }) {
  const { next, wall } = mine;
  if (!next) return null;
  if (wall !== null)
    return (
      <div className="nails nails--wanted mine__wall">
        <Picture id="mine" />
        <p>
          <b>The roof is held up</b>
          <small>Go to the mine, and break the wall with your pickaxe</small>
        </p>
      </div>
    );
  const { pick } = layerInfo(mine.open).opens!;
  return (
    <div className="nails nails--wanted mine__wall">
      <Picture id={next.hasPick ? 'mine' : itemPicture(itemOf('pick', pick)!.id)} />
      <p>
        <b>A wall at {mine.depth} metres</b>
        <small>
          {next.hasPick
            ? 'Hold up the roof first. Then break it and see what lies behind'
            : `It takes your own pickaxe, of ${TIERS[pick].toLowerCase()} or better`}
        </small>
      </p>
      <PriceButton
        price={{ goods: next.cost }}
        disabled={!next.hasPick}
        aria-label="Bring what holds up the roof"
        onClick={() => mine.propUp()}
      >
        <Cost goods={next.cost} />
      </PriceButton>
    </div>
  );
}

function Cart({ mine }: { mine: DeepMine }) {
  const { load, holds, stones, isFull, crew, cart, untilFull, perHour } = mine;
  // A chest with no room leaves things behind, and then the crew can only go on without them.
  const isStuck = useLive(({ player: { stock } }) =>
    entries(cart).every(([good]) => !isStone(good) && stock.room(good, 'home') <= 0),
  );
  const goods = entries(cart).sort(([a], [b]) => Number(isStone(b)) - Number(isStone(a)));
  const state = isFull
    ? 'Full. Your crew waits until you empty it'
    : crew.length
      ? `${Math.round(perHour)} an hour, full in ${shortTime(untilFull)}`
      : 'Nobody digs now. Tap someone to send them down';
  return (
    <section className="mine__cart" aria-label="The cart">
      <div className={`load ${isFull ? 'load--full' : ''}`}>
        <h3>
          In the cart
          <span>
            {load} <small>of {holds}</small>
          </span>
        </h3>
        <div className="bar">
          <i style={{ width: `${(load / holds) * 100}%` }} />
        </div>
      </div>
      <div className="mine__load">
        <Picture id="minecart" />
        <div className="mine__goods">
          {goods.length ? (
            goods.map(([good, n]) => (
              <span key={good} className={isStone(good) ? 'mine__good mine__good--stone' : 'mine__good'}>
                <Picture id={good} label={GOODS[good].name} />
                {n}
              </span>
            ))
          ) : (
            <small>Empty. Your crew fills it, also while you are away</small>
          )}
        </div>
        {load + stones > 0 &&
          (isStuck ? (
            <Button look="sand" onClick={() => mine.tipOut()}>
              Tip it out
            </Button>
          ) : (
            <Button cue={null} onClick={() => mine.empty()}>
              Empty
            </Button>
          ))}
      </div>
      <p className={`note ${isFull ? 'mine__full' : ''}`} role="status">
        {isStuck && load > 0 ? 'Your storage has no room for this. Tip it out, or use some first' : state}
      </p>
    </section>
  );
}

function Crew({ mine }: { mine: DeepMine }) {
  const { home } = useGame((s) => s.game);
  const { people, places, lunch, canPack } = mine;
  const { meal, pace, lasts } = DEEP_MINE.lunch;
  const stews = useLive(({ player: { stock } }) => stock.count(meal));
  const crew = people.filter((id) => mine.has(id));
  if (!people.length)
    return <p className="note mine__nobody">People who live with you can dig here. Nobody does yet.</p>;
  return (
    <section aria-label="Your crew">
      <h3 className="load">
        Your crew
        <small>
          {crew.length} of {places} {places > 1 ? 'places' : 'place'}
        </small>
      </h3>
      <div className="mine__people">
        {people.map((id) => (
          <Button
            key={id}
            look="plain"
            cue={null}
            className="miner"
            role="switch"
            aria-checked={mine.has(id)}
            disabled={home.isTaken(id) && !mine.has(id)}
            onClick={() => mine.send(id)}
          >
            <Picture id={id} />
            <b>{nameOf(id)}</b>
            <small>{workText(home, id)}</small>
          </Button>
        ))}
      </div>
      <div className="nails mine__lunch">
        <Picture id={meal} />
        <p>
          <b>{lunch > 0 ? `Lunch for ${shortTime(lunch)}` : 'Lunch for the crew'}</b>
          <small>
            {GOODS[meal].name}: {percent(pace - 1)} faster for {lasts / 3600} hours
          </small>
        </p>
        <PriceButton
          price={{ goods: { [meal]: 1 } }}
          disabled={!canPack}
          cue={null}
          onClick={() => mine.packLunch()}
          aria-label="Pack lunch"
        >
          <Cost goods={{ [meal]: 1 }} />
        </PriceButton>
      </div>
      {!stews && !lunch && <p className="note mine__tip">Cook it from potatoes at a campfire.</p>}
    </section>
  );
}

const PICTURES: Record<MineUpgradeId, PictureId> = {
  picks: 'pick3',
  cart: 'minecart',
  lamps: 'light',
  lift: 'minelift',
};
const GIVES: Record<MineUpgradeId, (now: number, next: number) => string> = {
  picks: (now, next) => `Digs ${percent(next / now - 1)} faster`,
  cart: (now, next) => `Holds ${next}, now ${now}`,
  lamps: (now, next) => `${percent(next / now - 1)} more precious stones`,
  lift: (_, next) => `${next} people can dig`,
};
function Upgrade({ id, mine }: { id: MineUpgradeId; mine: DeepMine }) {
  const { name, values } = mineUpgrade(id);
  const level = mine.levelOf(id);
  const cost = mine.nextOf(id);
  return (
    <div className="ware">
      <Picture id={PICTURES[id]} />
      <b>{name}</b>
      <span className="steps" aria-label={`Step ${level} of ${values.length - 1}`}>
        {values.slice(1).map((value, i) => (
          <i key={value} className={i < level ? 'steps__done' : ''} />
        ))}
      </span>
      <small>{cost ? GIVES[id](values[level]!, values[level + 1]!) : 'As good as it gets'}</small>
      {cost ? (
        <PriceButton price={{ goods: cost }} cue={null} aria-label={name} onClick={() => mine.improve(id)}>
          <Cost goods={cost} />
        </PriceButton>
      ) : (
        <span className="ware__best">
          <Icon name="check" />
          Done
        </span>
      )}
    </div>
  );
}
