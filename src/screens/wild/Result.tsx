import { useEffect, useState } from 'react';
import { useGame } from '../../app/store';
import type { TripResult } from '../../core/wild/wild';
import { audio } from '../../platform/audio';
import { Button } from '../../ui/Button';

/** Lets the hero step through the gate, or fall, before the card comes up. */
const WAIT_MS = { safe: 350, fallen: 1500 };

export function Result({ result }: { result: TripResult }) {
  const dispatch = useGame((s) => s.dispatchScreen);
  const { safe, waves, kills, gems, kept, record } = result;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        setShown(true);
        if (kept) audio.play('gem');
        if (record) audio.play('fanfare');
      },
      safe ? WAIT_MS.safe : WAIT_MS.fallen,
    );
    return () => window.clearTimeout(timer);
  }, [safe, kept, record]);
  if (!shown) return null;
  const text = safe
    ? 'You keep every gem.'
    : gems
      ? `You dropped ${gems - kept} of your ${gems} gems.`
      : 'Your home and tools are safe.';
  const tally = [
    [waves, waves === 1 ? 'Wave' : 'Waves'],
    [kills, kills === 1 ? 'Skeleton' : 'Skeletons'],
    [kept, kept === 1 ? 'Gem' : 'Gems'],
  ] as const;
  return (
    <div className="over" role="dialog" aria-modal aria-label="How it went">
      <div className="result">
        {record && <span className="result__record">New record!</span>}
        <h2>{safe ? 'Safely home' : 'Overwhelmed'}</h2>
        <p>{text}</p>
        <dl className="tally">
          {tally.map(([n, name]) => (
            <div key={name}>
              <dd>{n}</dd>
              <dt>{name}</dt>
            </div>
          ))}
        </dl>
        <Button cue="open" className="btn--wide" onClick={() => dispatch({ type: 'go', to: 'home' })}>
          Back to my island
        </Button>
        <Button look="cream" cue="open" className="btn--wide" onClick={() => dispatch({ type: 'again' })}>
          Fight again
        </Button>
      </div>
    </div>
  );
}
