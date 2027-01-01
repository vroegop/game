import { useRef } from 'react';
import { controls } from '../../app/controls';
import { useLive } from '../../app/live';
import { animalPicture } from '../../app/names';
import { useGame } from '../../app/store';
import { livestockInfo, pieceInfo } from '../../core/data';
import { whoIn, type Barn } from '../../core/home/livestock';
import { useGestures } from '../../platform/useGestures';
import { Button } from '../../ui/Button';
import { useLinger } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';

/** As long as the way out in CSS. */
const LEAVE_MS = 260;

/** The player gives a pen its shape: a tap on the ground adds or takes a square, and one on a fence moves the gate. */
export function PenPanel() {
  const editing = useLive((g) => g.home.pens.editing);
  const { shown, leaving } = useLinger(editing, LEAVE_MS);
  return (
    <>
      {editing && <PenZone />}
      <div className={`builder pen ${shown && !leaving ? 'builder--open' : ''}`} inert={!editing}>
        {shown && <Panel barn={shown} />}
      </div>
    </>
  );
}

function PenZone() {
  const zone = useRef<HTMLDivElement>(null);
  const pens = useGame((s) => s.game.home.pens);
  useGestures(zone, true, (g) => {
    if (g.type === 'tap' && controls.ground) pens.tap(controls.ground.under(g.x, g.y));
  });
  return <div ref={zone} className="zone" data-testid="pen" />;
}

function Panel({ barn }: { barn: Barn }) {
  const { pens } = useGame((s) => s.game.home);
  const who = whoIn(barn);
  const { name, herd, space } = livestockInfo(who);
  const { n, room, most } = useLive(() => pens.roomOf(barn));
  const size = useLive(() => barn.barn.pen?.squares.length ?? 0);
  const problem = useLive(() => pens.problem);
  const squares = pens.most(who);
  const level = pens.nextLevel(who);
  const left = squares - size;
  const word = (count: number) => (count === 1 ? name : herd).toLowerCase();
  const note = problem
    ? problem
    : left > 0
      ? `${left} more ${left === 1 ? 'square' : 'squares'} to add`
      : level
        ? `One more square at farming ${level}`
        : 'This is as large as it gets';
  return (
    <>
      <div className="builder__controls">
        <Button look="cream" disabled={!left} cue={null} onClick={() => pens.extend()}>
          <Icon name="further" />
          Bigger
        </Button>
        <Button cue="snap" className="builder__confirm" onClick={() => pens.close()}>
          <Icon name="check" />
          Done
        </Button>
      </div>
      <div className="palette">
        <div className="in-hand">
          <span className="in-hand__plate">
            <Picture id={animalPicture(who, barn.barn.animals[0]?.coat)} />
          </span>
          <div className="in-hand__about">
            <p className="in-hand__name">
              <b>
                Room for {room} {word(room)}
              </b>
            </p>
            <span className="pen__squares" role="img" aria-label={`${size} of ${squares} squares`}>
              {Array.from({ length: squares }, (_, i) => (
                <i key={i} className={i < size ? '' : 'pen__open'} />
              ))}
            </span>
            <p className={`in-hand__note ${problem ? 'pen__problem' : ''}`} role="status">
              {note}
            </p>
          </div>
        </div>
        <p className="pen__help">
          <span>
            <i className="pen__plus" /> Tap the ground to add or take a square
          </span>
          <span>
            <i className="pen__gate" /> Tap a fence to put the gate there
          </span>
          <span>
            {space === 1 ? 'Every' : `Every ${space} squares give room for a`} {name.toLowerCase()}
            {space === 1 ? ' needs one square' : ''}.{' '}
            {n > room ? `It is crowded with ${n}, so no young ones come. ` : ''}
            {most > room && n <= room ? `${most} fit in, but then no young ones come.` : ''}
          </span>
        </p>
      </div>
    </>
  );
}

/** While the hero stands in the pen: who is in it, and how to make more room. */
export function PenSign({ barn }: { barn: Barn }) {
  const { pens } = useGame((s) => s.game.home);
  const who = whoIn(barn);
  const { n, room, most, isFull, canExtend } = useLive(() => pens.roomOf(barn));
  const level = pens.nextLevel(who);
  const { herd } = livestockInfo(who);
  return (
    <div className={`pen-sign ${isFull ? 'pen-sign--full' : ''}`} role="status">
      <Picture id={animalPicture(who, barn.barn.animals[0]?.coat)} />
      <p>
        <b>
          {n} of {room} {herd.toLowerCase()}
        </b>
        <small>
          {n >= most
            ? 'Nobody else fits in'
            : n > room
              ? 'Crowded, so no young ones'
              : !isFull
                ? `Room for ${room - n} more`
                : canExtend
                  ? 'Full. Make it bigger'
                  : level
                    ? `Full. More at farming ${level}`
                    : 'Full'}
        </small>
      </p>
      {isFull && canExtend && (
        <Button
          cue="open"
          aria-label={`Make the pen of your ${pieceInfo(barn.id).name.toLowerCase()} bigger`}
          onClick={() => pens.open(barn)}
        >
          Bigger
        </Button>
      )}
    </div>
  );
}
