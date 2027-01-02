import { overlay } from '../../app/overlay';

/** Radius in pixels when the ring starts and where it has to be, and the thinnest band. */
const RING = { from: 150, to: 30, thinnest: 3 };

interface Closing {
  /** Seconds until it is shut, and of the whole way. */
  left: number;
  ring: number;
  /** The part at the end that is right. */
  window: number;
  soon: boolean;
  now: boolean;
}
/** A ring that closes on a golden band. The band is as wide as the way of the ring while a tap is right. */
export function drawClosing(
  sign: string,
  at: { x: number; y: number } | null,
  closing: Closing | null,
): void {
  const element = overlay.get(sign);
  if (!closing || !element) return overlay.place(sign, null);
  overlay.place(sign, at);
  const [line, band] = element.querySelectorAll('circle');
  const pace = (RING.from - RING.to) / closing.ring;
  const wide = Math.max(RING.thinnest, closing.window * pace);
  line?.setAttribute('r', Math.max(2, RING.to + closing.left * pace).toFixed(1));
  band?.setAttribute('r', (RING.to + wide / 2).toFixed(1));
  band?.setAttribute('stroke-width', wide.toFixed(1));
  element.classList.toggle('closing-ring--soon', closing.soon);
  element.classList.toggle('closing-ring--now', closing.now);
}
