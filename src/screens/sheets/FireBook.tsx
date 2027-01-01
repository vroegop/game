import { useState } from 'react';
import { useLive } from '../../app/live';
import { FIRE_PICTURES } from '../../app/names';
import { useGame } from '../../app/store';
import { FIRE_IDS, folkOf, GREAT_FIRE } from '../../core/data';
import type { GreatFire } from '../../core/home/greatFire';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';
import { Sheet } from '../../ui/Sheet';
import { Villager } from './BoardSheet';
import type { SheetProps } from './SheetLayer';

export function FiresSheet({ leaving, onClose }: SheetProps) {
  return (
    <Sheet title="Book of fires" leaving={leaving} onClose={onClose}>
      <FireBook />
    </Sheet>
  );
}

/** The story of the four Great Fires. The last keeper wrote it, and every step at a fire brings a page back. */
export function FireBook() {
  const { greatFires } = useGame((s) => s.game.home);
  const lit = useLive(() => greatFires.lit);
  // The fire of the isle where the player is, or else the one at home.
  const [open, setOpen] = useState(() => {
    const here = greatFires.nearest(useGame.getState().game.home.hero.position);
    return here.isFound ? here : greatFires.of('home');
  });
  return (
    <div className="fire-book">
      <div className="fire-book__fires" role="tablist" aria-label="The four Great Fires">
        {greatFires.list.map((fire) => (
          <FireTab key={fire.id} fire={fire} isOpen={fire === open} onOpen={() => setOpen(fire)} />
        ))}
      </div>
      <Story key={open.id} fire={open} />
      <div className={`gift ${greatFires.allLit ? 'gift--has' : ''}`}>
        <Picture id="fourlamp" />
        <span>
          <b>{greatFires.allLit ? 'All four fires burn' : `${lit} of ${FIRE_IDS.length} fires burn`}</b>
          <small>
            With all four: {GREAT_FIRE.gems} gems, days that are another minute longer, and a lamp of four
            fires
          </small>
        </span>
        {greatFires.allLit && <Icon name="check" />}
      </div>
    </div>
  );
}

function FireTab({ fire, isOpen, onOpen }: { fire: GreatFire; isOpen: boolean; onOpen: () => void }) {
  const isFound = useLive(() => fire.isFound);
  const step = useLive(() => fire.step);
  const { name, steps } = fire.info;
  return (
    <Button
      look="plain"
      role="tab"
      aria-selected={isOpen}
      aria-label={isFound ? `${name}, ${step} of ${steps.length} steps` : 'A fire that you did not find yet'}
      className={`fire-tab ${fire.isLit ? 'fire-tab--lit' : ''} ${isFound ? '' : 'fire-tab--unknown'}`}
      onClick={onOpen}
    >
      <Ring part={step / steps.length}>
        <Picture id={FIRE_PICTURES[fire.id]} />
      </Ring>
      <b>{isFound ? name.replace('The ', '') : '???'}</b>
    </Button>
  );
}

function Story({ fire }: { fire: GreatFire }) {
  const isFound = useLive(() => fire.isFound);
  const isOpen = useLive(() => fire.isOpen);
  const step = useLive(() => fire.step);
  const { name, isle, story, steps, gift, gives } = fire.info;
  const folk = folkOf(fire.id);
  if (!isFound)
    return (
      <section className="page" role="tabpanel" aria-label="An empty page">
        <h3>An empty page</h3>
        <small>{isOpen ? `Somewhere on ${isle}` : 'Somewhere across the sea'}</small>
        <p>
          {isOpen
            ? 'Take a ship that crosses the sea, and look for an old ruin.'
            : 'Light the Great Fire at home first. From then on the others can burn again too.'}
        </p>
      </section>
    );
  return (
    <section className="page" role="tabpanel" aria-label={name}>
      <h3>{name}</h3>
      <small>{fire.id === 'home' ? 'Homestead Isle' : upperFirst(isle)}</small>
      {story.slice(0, step).map((text, i) => (
        <p key={text} className={i === 0 ? 'page__first' : ''}>
          {text}
        </p>
      ))}
      {step < steps.length && (
        <p className="page__next">
          {step
            ? `The next lines are burnt. ${steps.length - step} more ${steps.length - step === 1 ? 'step brings' : 'steps bring'} them back.`
            : 'These pages are burnt. Every step at the fire brings some lines back.'}
        </p>
      )}
      <div className={`gift ${fire.isLit ? 'gift--has' : ''}`}>
        <Picture id={FIRE_PICTURES[fire.id]} />
        <span>
          <b>{fire.isLit ? 'It gives you' : 'When it burns'}</b>
          <small>{fire.isLit ? gift : gives}</small>
        </span>
        {fire.isLit ? <Icon name="check" /> : <i>{`${step} of ${steps.length}`}</i>}
      </div>
      <div className={`village ${folk.length === 2 ? 'village--two' : ''}`}>
        {folk.map((id) => (
          <Villager key={id} id={id} />
        ))}
      </div>
    </section>
  );
}
const upperFirst = (text: string) => text.replace(/^./, (c) => c.toUpperCase());
