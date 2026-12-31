import { between, type Frame, MapHand } from '../../core/input/mapHand';
import type { Vec2 } from '../../core/math';
import { type ChartView, CLOSEST, closeView, toFrame } from '../../render/chart';
import { calm } from '../../render/engine/frame';

/** The drawing is so much larger than what shows, so it can be dragged before it is drawn again. */
const MARGIN = 1.5;
/** A drawing this much too coarse or too fine is made again once the map lies still. */
const SHARP = [1.2, 1.8] as const;
/** Milliseconds that the map lies still before it is drawn again, and between two drawings on the way. */
const SETTLES = 120;
const REDRAW = 260;
const FLIES = 420;
/** From this size on, the names and signs get smaller. */
const WIDE = 130;
/** Two taps within this time and distance zoom in, so many times. */
const DOUBLE = { ms: 320, apart: 0.12, zoom: 2.2 };
/** The player is out of the middle once they are this far from it, in halves of the map. */
const AWAY = 0.25;

/** What React has to know about the map. It changes a few times per drag, not every frame. */
export interface MapLook {
  /** What the canvases show. */
  drawn: Frame;
  isCloser: boolean;
  /** So much of the world shows that names and signs are small. */
  isWide: boolean;
  /** The map was moved away from the player. */
  isAway: boolean;
}

/**
 * Moves and zooms the map. While fingers move, only the finished drawing and the signs move with them: the
 * signs read three numbers from CSS (`.map__at`), so React does nothing until the map is drawn again.
 */
export class MapMover {
  look: MapLook;
  private readonly hand: MapHand;
  private readonly player: Vec2;
  /** Where the map goes to show the player. */
  private home: Frame;
  private map: HTMLElement | null = null;
  private paper: HTMLElement | null = null;
  /** What the canvases show now. A new drawing takes React a moment. */
  private shown: Frame;
  private onLook: (look: MapLook) => void = () => undefined;
  private frame = 0;
  private settling = 0;
  private drawnAt = 0;
  private tapped = { at: -Infinity, x: 0, y: 0 };

  constructor(whole: ChartView, player: Vec2) {
    const full = toFrame(whole);
    this.hand = new MapHand(full, CLOSEST);
    this.player = player;
    this.home = toFrame(closeView(player, whole));
    this.shown = full;
    this.look = { drawn: full, isCloser: false, isWide: full.half > WIDE, isAway: false };
  }

  /** `paper` has the canvases on it. Returns how to stop. */
  start(map: HTMLElement, paper: HTMLElement, onLook: (look: MapLook) => void): () => void {
    Object.assign(this, { map, paper, onLook });
    this.place();
    // These may keep the sheet from scrolling, which React cannot do.
    map.addEventListener('touchmove', this.touch, { passive: false });
    map.addEventListener('wheel', this.wheel, { passive: false });
    return () => {
      map.removeEventListener('touchmove', this.touch);
      map.removeEventListener('wheel', this.wheel);
      cancelAnimationFrame(this.frame);
      window.clearTimeout(this.settling);
    };
  }
  /** The map can grow while it is open. */
  grow(whole: ChartView): void {
    this.home = toFrame(closeView(this.player, whole));
    this.hand.grow(toFrame(whole));
    this.place();
    this.settle(true);
  }

  toWhole(): void {
    this.fly(this.hand.whole);
  }
  toPlayer(): void {
    this.fly(this.home);
  }
  /** Brings a place into view, when the player looks closer. */
  show(p: Vec2): void {
    const { view, isWhole } = this.hand;
    const { x, y } = toFrame({ ...p, half: 0 });
    if (isWhole || Math.max(Math.abs(x - view.x), Math.abs(y - view.y)) < view.half * 0.8) return;
    this.fly({ x, y, half: view.half });
  }

  down(e: PointerEvent): void {
    if (e.button || isOn(e, '.map__tool')) return;
    this.stop();
    const { x, y } = this.pointOf(e);
    this.hand.down(e.pointerId, x, y, e.timeStamp / 1000);
  }
  move(e: PointerEvent): void {
    const { hand, map } = this;
    if (!hand.isHeld) return;
    const { view } = hand;
    const { x, y } = this.pointOf(e);
    hand.move(e.pointerId, x, y, e.timeStamp / 1000);
    // From now on the map gets the finger, also outside of it, and no sign does.
    if (hand.moved && map && !map.hasPointerCapture(e.pointerId)) map.setPointerCapture(e.pointerId);
    if (hand.view !== view) this.moved();
  }
  up(e: PointerEvent): void {
    const { hand } = this;
    if (!hand.isHeld) return;
    hand.up(e.pointerId, e.timeStamp / 1000);
    if (hand.isHeld) return;
    if (hand.moved) return this.glide();
    // Two quick taps beside every sign.
    if (e.type === 'pointercancel' || isOn(e, 'button')) return;
    const { x, y } = this.pointOf(e);
    const { tapped } = this;
    const isSecond =
      e.timeStamp - tapped.at < DOUBLE.ms && Math.hypot(x - tapped.x, y - tapped.y) < DOUBLE.apart;
    this.tapped = { at: isSecond ? -Infinity : e.timeStamp, x, y };
    if (isSecond) this.fly(hand.zoomed({ x, y }, DOUBLE.zoom));
  }
  /** A drag that started on a sign chooses nothing. A click of the keyboard is always meant. */
  click(e: MouseEvent): void {
    if (this.hand.moved && e.detail && !isOn(e, '.map__tool')) e.stopPropagation();
  }
  /** Two fingers zoom the map, also where one finger scrolls the sheet. */
  private readonly touch = (e: TouchEvent) => {
    if (e.touches.length > 1 && e.cancelable) e.preventDefault();
  };
  private readonly wheel = (e: WheelEvent) => {
    if (this.hand.isWhole && e.deltaY > 0) return;
    e.preventDefault();
    this.stop();
    this.hand.look(this.hand.zoomed(this.pointOf(e), Math.exp(-e.deltaY / (e.ctrlKey ? 100 : 400))));
    this.moved();
  };

  /** Puts the drawing and the signs where the view is now. */
  private place(): void {
    const { map, paper } = this;
    if (!map || !paper) return;
    const { x, y, half } = this.hand.view;
    const { shown } = this;
    map.style.setProperty('--map-x', x.toFixed(3));
    map.style.setProperty('--map-y', y.toFixed(3));
    map.style.setProperty('--map-by', (1 / half).toFixed(6));
    const part = (d: number) => `${((d / half) * 50).toFixed(3)}%`;
    paper.style.transform = `translate(${part(shown.x - x)}, ${part(shown.y - y)}) scale(${(shown.half / half).toFixed(4)})`;
  }
  /** Asks for a new drawing where it is needed, and keeps the buttons up to date. */
  private settle(isStill: boolean): void {
    const { hand, look, home } = this;
    const { view, isWhole, whole } = hand;
    const { drawn } = look;
    const covers =
      Math.max(Math.abs(view.x - drawn.x), Math.abs(view.y - drawn.y)) + view.half <= drawn.half * 1.001;
    const zoom = drawn.half / view.half;
    // The whole map has nothing around it that could be drawn too.
    const isSharp = zoom < SHARP[1] && (zoom >= SHARP[0] || drawn.half === whole.half);
    const now = performance.now();
    const redraws = isStill ? !covers || !isSharp : !covers && now - this.drawnAt > REDRAW;
    if (redraws) this.drawnAt = now;
    const middle = hand.fit({ ...home, half: view.half });
    const next: MapLook = {
      drawn: redraws ? hand.fit({ ...view, half: view.half * MARGIN }) : drawn,
      isCloser: !isWhole,
      isWide: view.half > WIDE,
      isAway: !isWhole && Math.hypot(view.x - middle.x, view.y - middle.y) > AWAY * view.half,
    };
    if ((Object.keys(next) as (keyof MapLook)[]).every((key) => next[key] === look[key])) return;
    this.look = next;
    this.onLook(next);
  }
  /** Call after drawing, so the drawing and its place change in the same frame. */
  drew(drawn: Frame): void {
    this.shown = drawn;
    this.place();
  }
  private moved(): void {
    this.place();
    this.settle(false);
    window.clearTimeout(this.settling);
    this.settling = window.setTimeout(() => this.settle(true), SETTLES);
  }

  private stop(): void {
    cancelAnimationFrame(this.frame);
    this.hand.stop();
  }
  private fly(to: Frame): void {
    this.stop();
    const { view: from } = this.hand;
    const goal = this.hand.fit(to);
    const start = performance.now();
    const step = (time: number) => {
      const k = calm ? 1 : Math.min(1, Math.max(0, (time - start) / FLIES));
      this.hand.look(k < 1 ? between(from, goal, k * k * (3 - 2 * k)) : goal);
      this.moved();
      if (k < 1) this.frame = requestAnimationFrame(step);
    };
    step(start);
  }
  /** Goes on after a quick finger left. */
  private glide(): void {
    if (calm) return;
    let last = performance.now();
    const step = (time: number) => {
      const goesOn = this.hand.glide(Math.min(0.05, Math.max(0.001, (time - last) / 1000)));
      last = time;
      if (!goesOn) return;
      this.moved();
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  /** From -1 to 1, from the left and from the top of the map. */
  private pointOf({ clientX, clientY }: { clientX: number; clientY: number }) {
    const { left, top, width, height } = this.map!.getBoundingClientRect();
    return { x: ((clientX - left) / width) * 2 - 1, y: ((clientY - top) / height) * 2 - 1 };
  }
}
const isOn = ({ target }: { target: EventTarget | null }, what: string) =>
  !!(target as Element | null)?.closest(what);
