import { useEffect, useRef, useState } from 'react';
import { controls } from '../../app/controls';
import { useLive } from '../../app/live';
import { isTyping } from '../../app/scale';
import { overlay, THREATS } from '../../app/overlay';
import { useGame } from '../../app/store';
import { toolPicture } from '../../app/names';
import { FOE_TIPS, TIPS_UNTIL } from '../../core/data';
import type { WildSim } from '../../core/wild/wild';
import { useGestures } from '../../platform/useGestures';
import { Button } from '../../ui/Button';
import { useGameEvent, useLinger } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { StickZone } from '../../ui/StickZone';
import { BoostChoice } from './BoostChoice';
import { Crossroads } from './Crossroads';
import { Result } from './Result';
import { Status } from './Status';

export function WildScreen() {
  // The trip ends while this screen still stands behind the wipe, so it keeps its own.
  const [trip] = useState(() => useGame.getState().game.trip);
  return trip && <Trip trip={trip} />;
}

function Trip({ trip }: { trip: WildSim }) {
  const { choice, crossroads, result } = useLive(() => trip);
  const fighting = !choice && !crossroads && !result;
  return (
    <>
      <StickZone enabled={fighting} half />
      <LookZone trip={trip} />
      <div className="signs">
        <div ref={overlay.ref('aim')} className="aim">
          <i className="aim__inner" />
          <i className="aim__outer" />
        </div>
      </div>
      {Array.from({ length: THREATS }, (_, i) => (
        <i key={i} ref={overlay.ref(`threat-${i}`)} className="threat" hidden />
      ))}
      <Status trip={trip} />
      <div ref={overlay.ref('way-home')} className="way-home" hidden>
        <Icon name="arrow" />
        Way home
      </div>
      <div ref={overlay.ref('leaving')} className="going-home" hidden>
        Going home
        <div className="bar" />
      </div>
      <Strike trip={trip} />
      <Hurt />
      {fighting && <Coach trip={trip} />}
      {choice && <BoostChoice trip={trip} choice={choice} />}
      {crossroads && <Crossroads trip={trip} win={crossroads} />}
      {result && <Result result={result} />}
    </>
  );
}

/** The right half of the screen: tap to strike, drag to look around. */
function LookZone({ trip }: { trip: WildSim }) {
  const zone = useRef<HTMLDivElement>(null);
  useGestures(zone, true, (g) => {
    if (g.type === 'tap') trip.strike();
    if (g.type !== 'drag') return;
    controls.look.x += g.dx;
    controls.look.y += g.dy;
  });
  return <div ref={zone} className="zone zone--right" />;
}

function Strike({ trip }: { trip: WildSim }) {
  const { gear } = useGame((s) => s.game.player);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || isTyping()) return;
      e.preventDefault();
      trip.strike();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [trip]);
  // Timing is everything here, so this button acts on touch down. It is out of the tab order,
  // because Space already strikes.
  return (
    <span ref={overlay.ref('strike')} className="strike">
      <Button cue={null} tabIndex={-1} aria-label="Strike" onPointerDown={() => trip.strike()}>
        <Picture id={gear.sword > 1 ? toolPicture('sword', gear.sword) : toolPicture('axe', gear.axe)} />
      </Button>
    </span>
  );
}

/** A red edge for a moment. */
function Hurt() {
  const [times, setTimes] = useState(0);
  useGameEvent('heroHurt', () => setTimes((n) => n + 1));
  return times > 0 && <div key={times} className="hurt" />;
}

/** On the first trip ever how to strike, until one was perfect. After that what to do about every new kind of foe. */
function Coach({ trip }: { trip: WildSim }) {
  const { quests } = useGame((s) => s.game.player);
  const [waiting, setWaiting] = useState(() => !quests.best);
  useGameEvent('perfectStrike', () => setWaiting(false));
  const tip = useLive(() => {
    for (const { kind, ready, dead } of trip.foes)
      if (kind !== 'boss' && ready && !dead && quests.times(`slay:${kind}`) < TIPS_UNTIL && FOE_TIPS[kind])
        return FOE_TIPS[kind];
    return null;
  });
  const { shown, leaving } = useLinger(waiting ? 'Strike when the rings meet' : tip, 400);
  if (!shown) return null;
  return (
    <div className={`coach coach--wild ${leaving ? 'leaving' : ''}`}>
      <p>{shown}</p>
    </div>
  );
}
