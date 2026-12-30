import { useLive } from '../../app/live';
import type { PictureId } from '../../assets/pictures';
import { DUTIES, DUTY_IDS, GOODS, type DutyId } from '../../core/data';
import type { Helper, WhyNot } from '../../core/home/helpers';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** By the number of the helper. */
const PORTRAITS: readonly PictureId[] = ['fern', 'bram'];
const IDLE: Record<WhyNot, string> = {
  full: 'Nothing to do: storage is almost full',
  nowhere: 'Nothing to do: nothing to gather near the bed',
  noChest: 'Waits for a chest to put things in',
  locked: 'Nothing to do',
};

/** What every helper is doing, and what they should gather first. */
export function HelpersSheet({ leaving, onClose }: SheetProps) {
  const helpers = useLive((g) => g.home.helpers);
  return (
    <Sheet title="Helpers" leaving={leaving} onClose={onClose}>
      {helpers.map((helper, i) => (
        <HelperCard key={helper.owner} helper={helper} portrait={PORTRAITS[i] ?? 'bed'} />
      ))}
      <p className="note helpers__note">
        Tap what they should gather first. When there is almost enough of it, they go on with the next.
      </p>
    </Sheet>
  );
}

function HelperCard({ helper, portrait }: { helper: Helper; portrait: PictureId }) {
  const doing = useLive(() => helper.activity);
  const open = useLive(() => helper.duties.filter((duty) => helper.whyNot(duty) !== 'locked'));
  return (
    <section className="helper" aria-label={helper.name}>
      <div className={`helper__who ${doing.what === 'idle' ? 'helper__who--idle' : ''}`}>
        <Picture id={portrait} />
        <span>
          <b>{helper.name}</b>
          <small role="status">{textFor(helper)}</small>
        </span>
      </div>
      <div className="helper__duties">
        {DUTY_IDS.map((duty) => (
          <Duty key={duty} helper={helper} duty={duty} place={open.indexOf(duty) + 1} />
        ))}
      </div>
    </section>
  );
}

function textFor({ activity }: Helper): string {
  switch (activity.what) {
    case 'gather':
      return DUTIES[activity.duty].doing;
    case 'bring':
      return `Brings in ${GOODS[activity.duty].name.toLowerCase()}`;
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
      <small>{whyNot ? notes[whyNot] : `${stock.count(duty)} of ${stock.limit(duty)}`}</small>
    </Button>
  );
}
