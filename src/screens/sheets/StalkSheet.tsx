import type { ReactNode } from 'react';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { Icon, type IconName } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** What the signs of a hunt mean. It comes by itself once, and after that with the question mark. */
export function StalkSheet({ leaving, onClose }: SheetProps) {
  const circle = useGame((s) => s.settings.circles.hunting);
  return (
    <Sheet title="How to hunt" leaving={leaving} onClose={onClose}>
      <ol className="lessons">
        <Lesson
          title="Look around"
          text="One thumb walks, and the other one drags to look around. While you hold the bow, every finger aims."
        >
          <svg viewBox="0 0 84 64">
            <circle className="lesson__wave" cx="25" cy="40" r="16" />
            <circle className="lesson__plate" cx="25" cy="33" r="8" />
            <circle className="lesson__plate" cx="60" cy="40" r="8" />
            <path className="lesson__wind" d="M46 33l-7 7 7 7M74 33l7 7-7 7" />
          </svg>
        </Lesson>
        <Lesson
          title="Listen"
          icon="hoof"
          text="Signs show who makes a sound, and where. At the edge of the view it is beside or behind you."
        >
          <svg viewBox="0 0 84 64">
            <circle className="lesson__wave" cx="42" cy="32" r="28" />
            <circle className="lesson__wave" cx="42" cy="32" r="19" />
            <circle className="lesson__plate" cx="42" cy="32" r="12" />
          </svg>
        </Lesson>
        <Lesson
          title="Sneak"
          text="Push the stick lightly. The blue ring is how far you are heard, and the wind carries it away. Twigs snap."
        >
          <svg viewBox="0 0 84 64">
            <path className="lesson__noise" d="M42 8c20-2 38 10 38 24S62 58 42 56 20 42 20 32 24 10 42 8z" />
            <Hunter x={36} y={32} />
            <path className="lesson__wind" d="M50 25l7 7-7 7M60 25l7 7-7 7" />
          </svg>
        </Lesson>
        <Lesson
          title="Stay out of its light"
          text="A deer sees far ahead, less beside it and hardly behind it. Cows, sheep and hens notice you later."
        >
          <svg viewBox="0 0 84 64">
            <path
              className="lesson__light"
              d="M50 20C30-4 4 10 4 32s26 36 46 12c9-3 12-8 12-12s-3-9-12-12z"
            />
            <Head x={48} y={32} />
            <Hunter x={75} y={32} />
          </svg>
        </Lesson>
        <Lesson
          title="Freeze when it looks up"
          icon="eye"
          text="The eye above it fills while it grows sure. Stand still, or hide in a bush with berries, until it calms down."
        >
          <svg viewBox="0 0 84 64">
            <circle className="lesson__plate" cx="42" cy="32" r="23" />
            <path className="lesson__sure" d="M42 9a23 23 0 0 1 20 34" />
          </svg>
        </Lesson>
        <Lesson
          title={circle ? 'Let go on gold' : 'Let go when it shines'}
          text={`Hold the bow button. ${circle ? 'Let go when the white ring is on the gold' : 'The bow sways, and then holds still. Let go while the arrowhead shines'}. An arrow that misses breaks.`}
        >
          {circle ? (
            <svg viewBox="0 0 84 64">
              <circle className="lesson__gold" cx="42" cy="32" r="13" />
              <circle className="lesson__ring" cx="42" cy="32" r="25" />
            </svg>
          ) : (
            <svg viewBox="0 0 84 64">
              <path className="lesson__shaft" d="M42 64V30" />
              <path className="lesson__gold" d="M42 4Q44 20 60 22Q44 24 42 40Q40 24 24 22Q40 20 42 4Z" />
            </svg>
          )}
        </Lesson>
      </ol>
      <p className="note">
        The day stands still while you hunt. Most animals are back the next morning, and sheep after three
        nights.
      </p>
      <Button cue="tap" className="btn--wide" onClick={onClose}>
        On the hunt
      </Button>
    </Sheet>
  );
}

interface LessonProps {
  title: string;
  text: string;
  /** In the middle of the picture. */
  icon?: IconName;
  children: ReactNode;
}
function Lesson({ title, text, icon, children }: LessonProps) {
  return (
    <li className="lesson">
      <span className="lesson__picture" aria-hidden>
        {children}
        {icon && <Icon name={icon} className={`lesson__icon--${icon}`} />}
      </span>
      <span>
        <b>{title}</b>
        {text}
      </span>
    </li>
  );
}
const Hunter = ({ x, y }: { x: number; y: number }) => (
  <circle className="lesson__hunter" cx={x} cy={y} r="6" />
);
/** A deer that looks to the left, from above. */
const Head = ({ x, y }: { x: number; y: number }) => (
  <path
    className="lesson__deer"
    transform={`translate(${x} ${y})`}
    d="M-12 0c1-3 4-4 7-4l2-6 3 1-1 5c5 0 11 1 13 4-2 3-8 4-13 4l1 5-3 1-2-6c-3 0-6-1-7-4z"
  />
);
