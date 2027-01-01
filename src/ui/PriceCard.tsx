import { type CSSProperties, useEffect } from 'react';
import { useLive } from '../app/live';
import { closePriceTip, type Price, usePriceTip } from '../app/priceTip';
import { linesOf, type PriceLine } from '../app/priceLines';
import { ui } from '../app/scale';
import { useGame } from '../app/store';
import { Icon } from './Icon';
import { Picture } from './Picture';

/** Names everything in a price, beside what was tapped. The next touch anywhere puts it away and still counts. */
export function PriceCard() {
  const tip = usePriceTip((s) => s.tip);
  const sheet = useGame((s) => s.sheet);
  const screen = useGame((s) => s.screen.current);
  useEffect(() => void closePriceTip(), [sheet, screen]);
  useEffect(() => {
    if (!tip) return;
    const touched = (e: Event) => {
      // A tap on the same button closes it by itself.
      if (!tip.anchor.contains(e.target as Node)) closePriceTip();
    };
    // A menu in the world goes away when the hero walks on.
    const watch = window.setInterval(() => !tip.anchor.isConnected && closePriceTip(), 200);
    window.addEventListener('pointerdown', touched, true);
    window.addEventListener('scroll', closePriceTip, true);
    window.addEventListener('resize', closePriceTip);
    return () => {
      window.clearInterval(watch);
      window.removeEventListener('pointerdown', touched, true);
      window.removeEventListener('scroll', closePriceTip, true);
      window.removeEventListener('resize', closePriceTip);
    };
  }, [tip]);
  return (
    <div className="ui" role="status">
      {tip && <Card key={JSON.stringify(tip.price)} price={tip.price} anchor={tip.anchor} />}
    </div>
  );
}

function Card({ price, anchor }: { price: Price; anchor: Element }) {
  const lines = useLive(({ player }) => linesOf(price, player.stock));
  const isShort = lines.some(({ missing }) => missing > 0);
  return (
    <section className="price-card" style={beside(anchor)}>
      <b className="price-card__title">{isShort ? 'You still need' : 'What it takes'}</b>
      <ul>
        {lines.map((line) => (
          <Line key={line.picture} {...line} />
        ))}
      </ul>
    </section>
  );
}

function Line({ picture, name, has, needs, missing, from }: PriceLine) {
  return (
    <li className={missing ? 'price-card__short' : ''}>
      <span className="price-card__plate">
        <Picture id={picture} />
      </span>
      <span className="price-card__name">
        <b>{missing ? `${missing} more ${name.toLowerCase()}` : name}</b>
        {missing > 0 && <small>{from}</small>}
      </span>
      <span className="price-card__count">
        {missing ? (
          <>
            {has} of {needs}
          </>
        ) : (
          <>
            {needs}
            <Icon name="check" />
          </>
        )}
      </span>
    </li>
  );
}

/** Above what was tapped when that is low on the page, and below it when it is high, so it never covers it. */
function beside(anchor: Element): CSSProperties {
  const { top, bottom, left, width } = anchor.getBoundingClientRect();
  const isLow = top + bottom > window.innerHeight;
  const room = (isLow ? top : window.innerHeight - bottom) / ui.scale - 2 * GAP;
  const middle = (left + width / 2) / ui.scale;
  return {
    [isLow ? 'bottom' : 'top']: (isLow ? window.innerHeight - top : bottom) / ui.scale + GAP,
    maxHeight: room,
    transformOrigin: `${middle}px ${isLow ? '100%' : '0'}`,
  };
}
const GAP = 12;
