import { useState } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { entries, FOLK_IDS, folkInfo, GREAT_FIRE, type FolkId } from '../../core/data';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Hearts } from '../../ui/Hearts';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';
import { Sheet } from '../../ui/Sheet';
import { FavorCard } from './FavorCard';
import type { SheetProps } from './SheetLayer';

/** The notice board beside the Great Fire: how far it is, what people ask for, and who lives here. */
export function BoardSheet({ leaving, onClose }: SheetProps) {
  const { folk } = useGame((s) => s.game.home);
  // A request that is done stays there until the sheet closes.
  const [asking] = useState(() => folk.asking);
  const living = useLive(() => folk.living.length);
  return (
    <Sheet title="The village board" leaving={leaving} onClose={onClose}>
      <FireState />
      <div className="trade">
        <h3>Requests</h3>
        {asking.map((neighbor) => (
          <FavorCard key={neighbor.id} neighbor={neighbor} />
        ))}
        <p className="note board__note">
          {!living
            ? 'Here people ask each other for help. Bring them back to the isle first.'
            : asking.length
              ? 'They wait as long as you like. New ones come in the morning.'
              : 'Everyone has what they need today. New requests come in the morning.'}
        </p>
        <h3>The village</h3>
        <div className="village">
          {FOLK_IDS.map((id) => (
            <Villager key={id} id={id} />
          ))}
        </div>
      </div>
    </Sheet>
  );
}

function FireState() {
  const { greatFire } = useGame((s) => s.game.home);
  const step = useLive(() => greatFire.step);
  const left = useLive(() => entries(greatFire.left).filter(([, n]) => n > 0));
  const folk = useLive(() => greatFire.folkNeeded);
  const { steps, longerDay } = GREAT_FIRE;
  const { now } = greatFire;
  return (
    <div className="fire-state">
      <Ring part={step / steps.length}>
        <Picture id="greatfire" />
      </Ring>
      <span>
        <b>{now ? now.text : 'The Great Fire burns'}</b>
        {now ? (
          <small>
            Step {step + 1} of {steps.length}
          </small>
        ) : (
          <small>The mist is gone, and every day is {longerDay} seconds longer</small>
        )}
        {left.length > 0 && <Cost goods={Object.fromEntries(left)} later named={left.length < 3} />}
        {folk > 0 && (
          <small className="fire-state__folk">
            It takes {folk} more {folk === 1 ? 'neighbour' : 'neighbours'} to finish this
          </small>
        )}
      </span>
    </div>
  );
}

function Villager({ id }: { id: FolkId }) {
  const { folk } = useGame((s) => s.game.home);
  const hearts = useLive(() => folk.neighbor(id)?.hearts);
  const camps = useLive(() => !!folk.camper(id));
  const { name, craft } = folkInfo(id);
  if (hearts === undefined)
    return (
      <div className={`villager ${camps ? '' : 'villager--unknown'}`}>
        <Picture id={id} label={camps ? name : 'Someone who is not back yet'} />
        <b>{camps ? name : '???'}</b>
        <small>{camps ? 'Wants a home' : 'Not back yet'}</small>
      </div>
    );
  const talk = () => useGame.setState({ sheet: 'folk', talkingTo: id });
  return (
    <Button look="plain" className="villager" aria-label={`${name}, ${craft.toLowerCase()}`} onClick={talk}>
      <Picture id={id} />
      <b>{name}</b>
      <Hearts n={hearts} />
    </Button>
  );
}
