import { useLive } from '../../app/live';
import { inWords, lowerFirst } from '../../app/feedback';
import { nameOf, STUCK } from '../../app/names';
import { useGame } from '../../app/store';
import { siteName } from '../../core/home/crew';
import { useClock } from '../../ui/hooks';
import { shortTime } from '../../ui/time';
import { livestockInfo, WAYS } from '../../core/data';
import type { Helper } from '../../core/home/helpers';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** What every helper is doing, and what they bring. */
export function HelpersSheet({ leaving, onClose }: SheetProps) {
  const helpers = useLive((g) => g.home.helpers);
  const hasMine = useLive((g) => g.home.mine.isOpen);
  const hasAnimals = useLive((g) => g.home.livestock.barns.length > 0);
  const waiting = useLive((g) => g.home.crew.list.filter(({ by }) => !by));
  return (
    <Sheet title="Helpers" leaving={leaving} onClose={onClose}>
      {hasMine && <MineRow />}
      {hasAnimals && <AnimalsRow />}
      {helpers.map((helper) => (
        <HelperCard key={helper.id} helper={helper} />
      ))}
      {waiting.length > 0 && (
        <p className="note helpers__note">
          Waits for a helper with time: {waiting.map(({ id }) => siteName(id)).join(', ')}.
        </p>
      )}
      <p className="note helpers__note">
        Once a day every helper can fetch something for you. The more you learn, the more they bring.
      </p>
    </Sheet>
  );
}

/** The way to the crew below the ground, from anywhere. */
function MineRow() {
  const { mine } = useGame((s) => s.game.home);
  useClock();
  const { crew, load, holds, isFull, atWall, next } = mine;
  const state = !crew.length
    ? 'Nobody works there'
    : isFull
      ? 'The cart is full'
      : atWall && next
        ? 'A wall is in the way'
        : `${load} of ${holds} in the cart`;
  return (
    <Button
      look="plain"
      cue="open"
      className="mine-row"
      aria-label={`Deep Mine. ${state}`}
      onClick={() => useGame.getState().openSheet('mine')}
    >
      <Picture id="minecart" />
      <span>
        <b>Deep Mine</b>
        <small className={isFull || !crew.length ? 'mine-row__asks' : ''}>{state}</small>
      </span>
      <i>{Math.floor(mine.depth)} m</i>
      <Icon name="arrow" />
    </Button>
  );
}

/** The way to everybody who looks after animals, from anywhere. */
function AnimalsRow() {
  const { livestock } = useGame((s) => s.game.home);
  const { keepers } = livestock;
  const names = useLive(() => [
    ...new Set(livestock.barns.flatMap((barn) => keepers.at(barn) ?? []).map(nameOf)),
  ]);
  const stuck = useLive(() => livestock.barns.find((barn) => keepers.at(barn) && keepers.whyNot(barn)));
  const why = stuck && keepers.whyNot(stuck);
  const state = why
    ? `${nameOf(keepers.at(stuck)!)}: ${lowerFirst(STUCK[why])}`
    : names.length
      ? `${inWords(names)} ${names.length > 1 ? 'look' : 'looks'} after them`
      : 'Nobody looks after them but you';
  return (
    <Button
      look="plain"
      cue="open"
      className="mine-row"
      aria-label={`Your animals. ${state}`}
      onClick={() => useGame.getState().openSheet('keeper')}
    >
      <Picture id="basket" />
      <span>
        <b>Your animals</b>
        <small className={why ? 'mine-row__asks' : ''}>{state}</small>
      </span>
      <Icon name="arrow" />
    </Button>
  );
}

function HelperCard({ helper }: { helper: Helper }) {
  const { home } = useGame((s) => s.game);
  const doing = useLive(() => helper.activity);
  // What they hold shows all the time, also while they build something first.
  const goods = useLive(() => helper.errand?.goods);
  const isOut = useLive(() => helper.isOut);
  const waits = doing.what === 'free' || !!helper.haul;
  return (
    <section className="helper" aria-label={helper.name}>
      <div className={`helper__who ${waits ? 'helper__who--waits' : ''}`}>
        <Picture id={helper.id} />
        <span>
          <b>{helper.name}</b>
          <small role="status">{textFor(helper)}</small>
          <BuildTime helper={helper} />
        </span>
      </div>
      {goods && (
        <div className="helper__haul">
          <small>{isOut ? 'Will bring' : 'Holds for you'}</small>
          <Cost goods={goods} later />
          {isOut && <Way helper={helper} />}
        </div>
      )}
      {(doing.what === 'mine' || doing.what === 'care') && (
        <div className="helper__else">
          <p className="note">Fetches nothing meanwhile.</p>
          <Button look="sand" onClick={() => home.relieve(helper.id)}>
            Call back
          </Button>
        </div>
      )}
    </section>
  );
}

/** How far they are on the way, and how long it still takes. */
function Way({ helper }: { helper: Helper }) {
  useClock();
  const left = helper.timeLeft;
  return (
    <>
      <span className="bar">
        <i style={{ width: `${(1 - left / helper.takes) * 100}%` }} />
      </span>
      <b className="helper__time">{shortTime(left)}</b>
    </>
  );
}

/** How long they still build. */
function BuildTime({ helper }: { helper: Helper }) {
  const { crew } = useGame((s) => s.game.home);
  useClock();
  const build = useLive(() => crew.jobOf(helper));
  return build && <i className="helper__time">{shortTime(crew.timeLeft(build))}</i>;
}

function textFor({ name, activity }: Helper): string {
  switch (activity.what) {
    case 'free':
      return `Can fetch something. Walk up to ${name} and choose`;
    case 'out':
      return `Went ${WAYS[activity.way].words} for you`;
    case 'haul':
      return `Is back. Walk up to ${name} and take it`;
    case 'build':
      return `Builds at ${siteName(activity.at)}`;
    case 'mine':
      return activity.waits ? 'Waits at the mine: the cart is full' : 'Digs in the Deep Mine';
    case 'care': {
      const herds = activity.whose.map((who) => livestockInfo(who).herd.toLowerCase());
      return activity.why
        ? `With your animals. ${STUCK[activity.why]}`
        : `Looks after your ${inWords(herds)}`;
    }
    case 'sleep':
      return activity.tired ? 'Asleep. Sleep too, and there is more to choose from' : 'Asleep, like you';
  }
}
