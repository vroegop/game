import { create } from 'zustand';
import type { PictureId } from '../assets/pictures';

/** `leaving` plays the way out, just before it is removed. */
interface Message {
  id: number;
  leaving: boolean;
}
interface Banner extends Message {
  title: string;
  text: string;
  picture?: PictureId | undefined;
  bad: boolean;
}
interface Cheer extends Message {
  title: string;
  text: string;
  picture: PictureId;
}
/** "+3 Wood" under the backpack, or a short note without a number. */
interface FeedLine extends Message {
  picture: PictureId;
  text: string;
  n: number;
}
interface Messages {
  banner: Banner | null;
  cheer: Cheer | null;
  feed: FeedLine[];
}

export const useMessages = create<Messages>(() => ({ banner: null, cheer: null, feed: [] }));

const LEAVE_MS = 260;
const FEED_LINES = 3;
let lastId = 0;
const queue: Omit<Cheer, 'id' | 'leaving'>[] = [];
const feedTimers = new Map<number, number>();

/** One short message at a time. A new one replaces the old one. */
export function say(title: string, text = '', options: { picture?: PictureId; bad?: boolean } = {}): void {
  const { banner, cheer } = useMessages.getState();
  if (cheer) return void window.setTimeout(() => say(title, text, options), 700);
  if (banner?.title === title) return;
  const id = ++lastId;
  const { picture, bad = false } = options;
  useMessages.setState({ banner: { id, title, text, picture, bad, leaving: false } });
  const update = (change: (b: Banner) => Banner | null) =>
    useMessages.setState((s) => (s.banner?.id === id ? { banner: change(s.banner) } : s));
  const shown = 2000 + text.length * 25;
  window.setTimeout(() => update((b) => ({ ...b, leaving: true })), shown);
  window.setTimeout(() => update(() => null), shown + LEAVE_MS);
}
export const clearBanner = () => useMessages.setState({ banner: null });

/** A big moment: something new was made or opened. They wait for each other. */
export function cheer(picture: PictureId, title: string, text: string): void {
  if (useMessages.getState().cheer) return void queue.push({ picture, title, text });
  const shown: Cheer = { id: ++lastId, picture, title, text, leaving: false };
  useMessages.setState({ cheer: shown, banner: null });
  const time = 2300 + Math.max(0, text.length - 40) * 35;
  window.setTimeout(() => useMessages.setState({ cheer: { ...shown, leaving: true } }), time);
  window.setTimeout(() => {
    useMessages.setState({ cheer: null });
    const next = queue.shift();
    if (next) cheer(next.picture, next.title, next.text);
  }, time + 350);
}

/** More of the same adds to the line that is already there. */
export function got(picture: PictureId, text: string, n = 1): void {
  const known = useMessages.getState().feed.find((l) => l.text === text && l.n > 0 && !l.leaving);
  if (known) {
    useMessages.setState((s) => ({ feed: s.feed.map((l) => (l === known ? { ...l, n: l.n + n } : l)) }));
    return leaveAfter(known.id, 1700);
  }
  addLine(picture, text, n, 1700);
}
/** Something that is nice to know, in the same place. */
export function note(picture: PictureId, text: string): void {
  const known = useMessages.getState().feed.find((l) => l.text === text && !l.n && !l.leaving);
  if (known) return leaveAfter(known.id, 3000);
  addLine(picture, text, 0, 3000);
}

function addLine(picture: PictureId, text: string, n: number, ms: number): void {
  const id = ++lastId;
  useMessages.setState((s) => ({
    feed: [...s.feed, { id, picture, text, n, leaving: false }].slice(-FEED_LINES),
  }));
  leaveAfter(id, ms);
}
function leaveAfter(id: number, ms: number): void {
  window.clearTimeout(feedTimers.get(id));
  const leave = () => {
    feedTimers.delete(id);
    useMessages.setState((s) => ({ feed: s.feed.map((l) => (l.id === id ? { ...l, leaving: true } : l)) }));
    window.setTimeout(
      () => useMessages.setState((s) => ({ feed: s.feed.filter((l) => l.id !== id) })),
      LEAVE_MS,
    );
  };
  feedTimers.set(id, window.setTimeout(leave, ms));
}
