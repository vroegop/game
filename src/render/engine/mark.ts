import { overlay } from '../../app/overlay';

interface Mark {
  /** How far the arrow still has to fall, from 1 to 0. */
  drop: number;
  /** Now is the moment. */
  isRight: boolean;
  /** Something is in the way. */
  isBlocked?: boolean;
  /** Too late for this time. */
  isLate?: boolean;
}
/** A small arrow above whoever the player aims at. Without the circle it also shows the right moment. */
export function drawMark(name: string, at: { x: number; y: number } | null, mark: Mark): void {
  overlay.place(name, at);
  const element = overlay.get(name);
  if (!element || !at) return;
  element.style.setProperty('--drop', mark.drop.toFixed(3));
  element.classList.toggle('mark--now', mark.isRight);
  element.classList.toggle('mark--blocked', !!mark.isBlocked);
  element.classList.toggle('mark--late', !!mark.isLate);
}

/** Light on the tip of a weapon or an arrow. It grows with `part`, and flashes when the moment is right. */
export function drawGleam(at: { x: number; y: number } | null, part: number, isRight: boolean): void {
  overlay.place('gleam', at);
  const element = overlay.get('gleam');
  if (!element || !at) return;
  element.style.setProperty('--part', part.toFixed(3));
  element.classList.toggle('gleam--now', isRight);
}
