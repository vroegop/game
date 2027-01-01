import type { ComponentProps, MouseEvent } from 'react';
import { useLive } from '../app/live';
import { explainPrice, type Price } from '../app/priceTip';
import { Button } from './Button';
import { refuse } from './refuse';

interface Props extends ComponentProps<typeof Button> {
  price: Price;
}
/**
 * A button that has to be paid for. Without enough it looks switched off, but a tap still answers: a card names
 * everything it takes, and what is missing. `disabled` is for other reasons, and the card shows what it takes then too.
 */
export function PriceButton({ price, disabled = false, cue, className = '', onClick, ...rest }: Props) {
  const canPay = useLive(({ player: { stock } }) => {
    const { goods = {}, gems = 0, coins = 0 } = price;
    return stock.has(goods) && stock.gems >= gems && stock.coins >= coins;
  });
  const isOff = disabled || !canPay;
  const tap = (e: MouseEvent<HTMLButtonElement>) => {
    if (!isOff) return onClick?.(e);
    refuse(e.currentTarget);
    explainPrice(e.currentTarget, price);
  };
  // Undefined would take the place of the sound that a button makes by itself.
  const sound = isOff ? { cue: null } : cue === undefined ? {} : { cue };
  return (
    <Button
      {...rest}
      {...sound}
      className={`${className} ${isOff ? 'btn--off' : ''}`}
      aria-disabled={isOff}
      onClick={tap}
    />
  );
}
