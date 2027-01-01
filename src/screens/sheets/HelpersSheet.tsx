import { useLive } from '../../app/live';
import { inWords, lowerFirst } from '../../app/feedback';
import { nameOf, STUCK } from '../../app/names';
import { useGame } from '../../app/store';
import { siteName } from '../../core/home/crew';
import { useClock } from '../../ui/hooks';
import { shortTime } from '../../ui/time';
import { DUTIES, DUTY_IDS, GOODS, livestockInfo, type DutyId } from '../../core/data';
import type { Helper, WhyNot } from '../../core/home/helpers';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

const IDLE: Record<WhyNot, string> = {
  full: 'Nothing to do: storage is almost full',
  nowhere: 'Nothing to do: nothing to gather near the bed',
  noChest: 'Waits for a chest to put things in',
  locked: 'Nothing to do',
};

/** What every helper is doing, and what they should gather first. */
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
        Tap what they should gather first. When there is almost enough of it, they go on with the next.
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
  const open = useLive(() => helper.duties.filter((duty) => helper.whyNot(duty) !== 'locked'));
  return (
    <section className="helper" aria-label={helper.name}>
      <div className={`helper__who ${doing.what === 'idle' ? 'helper__who--idle' : ''}`}>
        <Picture id={helper.id} />
        <span>
          <b>{helper.name}</b>
          <small role="status">{textFor(helper)}</small>
          <BuildTime helper={helper} />
        </span>
      </div>
      {doing.what === 'mine' || doing.what === 'care' ? (
        <div className="helper__else">
          <p className="note">Gathers nothing meanwhile.</p>
          <Button look="sand" onClick={() => home.relieve(helper.id)}>
            Gather again
          </Button>
        </div>
      ) : (
        <div className="helper__duties">
          {DUTY_IDS.map((duty) => (
            <Duty key={duty} helper={helper} duty={duty} place={open.indexOf(duty) + 1} />
          ))}
        </div>
      )}
    </section>
  );
}

/** How long they still build. */
function BuildTime({ helper }: { helper: Helper }) {
  const { crew } = useGame((s) => s.game.home);
  useClock();
  const build = useLive(() => crew.jobOf(helper));
  return build && <i className="helper__time">{shortTime(crew.timeLeft(build))}</i>;
}

function textFor({ activity }: Helper): string {
  switch (activity.what) {
    case 'gather':
      return DUTIES[activity.duty].doing;
    case 'bring':
      return `Brings in ${GOODS[activity.duty].name.toLowerCase()}`;
    case 'build':
      return `Builds at ${siteName(activity.at)}. Then they gather again`;
    case 'mine':
      return activity.waits ? 'Waits at the mine: the cart is full' : 'Digs in the Deep Mine';
    case 'care': {
      const herds = activity.whose.map((who) => livestockInfo(who).herd.toLowerCase());
      return activity.why
        ? `With your animals. ${STUCK[activity.why]}`
        : `Looks after your ${inWords(herds)}`;
    }
    case 'sleep':
      return 'Asleep. Sleep too, and a new day starts';
    case 'idle':
      return IDLE[activity.why];
  }
}

/** `place` is its number on the list, or 0 when the player has not opened it yet. */
function Duty({ helper, duty, place }: { helper: Helper; duty: DutyId; place: number }) {
  const { name } = GOODS[duty];
  const stock = useLive((g) => g.player.stock);
  const whyNot = useLive(() => helper.whyNot(duty));
  const { from, opensText } = DUTIES[duty];
  const notes: Record<WhyNot, string> = {
    locked: `After ${opensText}`,
    full: 'Almost full',
    nowhere: from === 'trees' ? 'No trees near' : 'No water near',
    noChest: 'No chest',
  };
  return (
    <Button
      look="plain"
      className="duty"
      disabled={!place}
      aria-pressed={place === 1}
      aria-label={place ? `${name}, number ${place}` : `${name}, opens after ${opensText}`}
      onClick={() => helper.putFirst(duty)}
    >
      {place > 0 && <i>{place}</i>}
      <Picture id={duty} />
      <b>{name}</b>
      <small>
        {whyNot ? notes[whyNot] : `${stock.stored(duty, helper.land)} of ${stock.limit(duty, helper.land)}`}
      </small>
    </Button>
  );
}
