import { useLive } from '../../app/live';
import type { HotMetal } from '../../core/home/hotMetal';
import { useLinger } from '../../ui/hooks';

const STEPS = [
  { look: 'red', sees: 'In the fire', does: 'Wait' },
  { look: 'gold', sees: 'On the anvil', does: 'Strike!' },
  { look: 'dark', sees: 'Goes dark', does: 'Too late' },
] as const;
type Look = (typeof STEPS)[number]['look'];

const LESSONS = {
  red: { now: 'red', text: 'It gets hot in the coals' },
  gold: { now: 'gold', text: 'Strike now!' },
  dark: { now: 'dark', text: 'Wait, it goes back in the fire' },
  early: { now: 'red', text: 'Too early! Wait for the anvil' },
  late: { now: 'red', text: 'Too late! Strike while it is gold' },
  good: { now: 'gold', text: 'Good blow!' },
} as const satisfies Record<string, { now: Look; text: string }>;

function lessonOf({ last, isGold, isCooling }: HotMetal): keyof typeof LESSONS {
  if (last) return last;
  if (isGold) return 'gold';
  return isCooling ? 'dark' : 'red';
}

/** Explains when to strike: the first time, and for whoever waits too long or keeps missing. */
export function HammerLesson() {
  const lesson = useLive(({ home: { smithy } }) =>
    smithy.hot && smithy.teaches ? lessonOf(smithy.hot) : null,
  );
  const { shown, leaving } = useLinger(lesson, 400);
  if (!shown) return null;
  const { now, text } = LESSONS[shown];
  return (
    <div className={`float-lesson ${leaving ? 'leaving' : ''}`}>
      <p role="status">{text}</p>
      <ol>
        {STEPS.map(({ look, sees, does }) => (
          <li key={look} className={now === look ? 'float-lesson__now' : ''}>
            <HotBar look={look} />
            <span>{sees}</span>
            <b>{does}</b>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A bar of metal on an anvil, in the color that it has in the world. */
function HotBar({ look }: { look: Look }) {
  return (
    <svg viewBox="0 0 64 48" className={`hot-bar hot-bar--${look}`} aria-hidden>
      {look === 'gold' && <path className="hot-bar__rays" d="M32 11V4M19 14l-5-6M45 14l5-6" />}
      {look === 'red' && (
        <path
          className="hot-bar__flames"
          d="M14 36c-3-9 4-12 4-20 5 3 7 7 7 11 3-5 4-12 9-17 1 8 7 10 7 17 2-2 3-4 3-7 6 5 8 10 5 16z"
        />
      )}
      <rect className="hot-bar__metal" x="18" y={look === 'red' ? 25 : 16} width="28" height="9" rx="3" />
      {look === 'red' ? (
        <path className="hot-bar__anvil" d="M8 34h48v10H8z" />
      ) : (
        <path
          className="hot-bar__anvil"
          d="M10 27h42c4 0 7-1 9-3v4c-3 5-9 7-15 7h-5l3 8h-24l3-8c-7 0-12-3-13-8z"
        />
      )}
    </svg>
  );
}
