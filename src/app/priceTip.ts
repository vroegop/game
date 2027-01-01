import { create } from 'zustand';
import type { Goods } from '../core/data';

/** Everything that something can cost. */
export interface Price {
  goods?: Goods;
  gems?: number;
  coins?: number;
}
interface PriceTip {
  price: Price;
  /** What was tapped. The card opens beside it. */
  anchor: Element;
}

/** The card that names a price, after a tap on something that the player cannot pay. */
export const usePriceTip = create<{ tip: PriceTip | null }>(() => ({ tip: null }));

/** A second tap on the same thing puts the card away, and what is free has none. */
export function explainPrice(anchor: Element, price: Price): void {
  if (!Object.keys(price.goods ?? {}).length && !price.gems && !price.coins) return;
  const isOpen = usePriceTip.getState().tip?.anchor === anchor;
  usePriceTip.setState({ tip: isOpen ? null : { price, anchor } });
}
/** False when there was no card. */
export function closePriceTip(): boolean {
  if (!usePriceTip.getState().tip) return false;
  usePriceTip.setState({ tip: null });
  return true;
}
