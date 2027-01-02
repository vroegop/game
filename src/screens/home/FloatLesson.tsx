import { useLive } from '../../app/live';
import type { Fishing } from '../../core/home/fishing';
import { useLinger } from '../../ui/hooks';

const STEPS = [
  { look: 'still', sees: 'Lies still', does: 'Wait' },
  { look: 'jiggles', sees: 'Jiggles', does: 'Get ready' },
  { look: 'under', sees: 'Goes under', does: 'Pull!' },
] as const;
type Look = (typeof STEPS)[number]['look'];

interface Lesson {
  now?: Look;
  text: string;
}
const LESSONS = {
  still: { now: 'still', text: 'Watch the float' },
  jiggles: { now: 'jiggles', text: 'Get ready…' },
  under: { now: 'under', text: 'Pull now!' },
  early: { text: 'Too early. Wait until it goes under' },
  late: { text: 'Too late. Pull while it is under' },
  fight: { text: 'A big one! It goes under again' },
  done: { text: 'Well done!' },
} as const satisfies Record<string, Lesson>;

function lessonOf({ phase, warning, perfect, missed }: Fishing): keyof typeof LESSONS {
  if (phase === 'reel') return 'done';
  if (phase === 'tug') return 'fight';
  if (phase === 'lost') return missed ?? 'late';
  if (perfect) return 'under';
  return warning ? 'jiggles' : 'still';
}

/** Explains the float while the line is out, until the first catch. The step that happens now lights up. */
export function FloatLesson() {
  const lesson = useLive(({ home: { fishing } }) =>
    fishing.phase && fishing.isLearning ? lessonOf(fishing) : null,
  );
  const atSea = useLive(({ home }) => home.boat.aboard);
  const { shown, leaving } = useLinger(lesson, 400);
  if (!shown) return null;
  const { now, text }: Lesson = LESSONS[shown];
  return (
    <div className={`float-lesson ${atSea ? 'float-lesson--sea' : ''} ${leaving ? 'leaving' : ''}`}>
      <p role="status">{text}</p>
      <ol>
        {STEPS.map(({ look, sees, does }) => (
          <li key={look} className={now === look ? 'float-lesson__now' : ''}>
            <Float look={look} />
            <span>{sees}</span>
            <b>{does}</b>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A float in the water, drawn as the one in the world behaves. */
export function Float({ look }: { look: Look }) {
  return (
    <svg viewBox="0 0 64 48" className={`float-picture float-picture--${look}`} aria-hidden>
      <g>
        <path className="float-picture__stick" d="M32 3v10" />
        <circle className="float-picture__low" cx="32" cy="23" r="10" />
        <path className="float-picture__top" d="M22 23a10 10 0 0 1 20 0z" />
      </g>
      <path className="float-picture__water" d="M0 28q8-5 16 0t16 0 16 0 16 0v20H0z" />
      {look === 'under' && <path className="float-picture__drops" d="M22 20l-5-8M32 18V8M42 20l5-8" />}
    </svg>
  );
}
