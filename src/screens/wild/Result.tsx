import { useEffect, useState } from 'react';
import { trophyName, trophyPicture } from '../../app/names';
import { useGame } from '../../app/store';
import { entries, PART_IDS, PARTS, pieceInfo, type PieceId } from '../../core/data';
import type { TripResult } from '../../core/wild/wild';
import { audio } from '../../platform/audio';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';
import { Haul } from './Haul';

/** Lets the hero step through the gate, or fall, before the card comes up. */
const WAIT_MS = { safe: 350, fallen: 1500 };

export function Result({ result }: { result: TripResult }) {
  const dispatch = useGame((s) => s.dispatchScreen);
  const openSheet = useGame((s) => s.openSheet);
  const { safe, waves, kills, gems, kept, parts, trophies, record } = result;
  const [shown, setShown] = useState(false);
  // What the parts of this trip are enough for, together with those at home.
  const [ready] = useState(() => canBuild(result));
  const proud = record || trophies.length > 0;
  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        setShown(true);
        if (kept) audio.play('gem');
        if (proud) audio.play('fanfare');
      },
      safe ? WAIT_MS.safe : WAIT_MS.fallen,
    );
    return () => window.clearTimeout(timer);
  }, [safe, kept, proud]);
  if (!shown) return null;
  const tally = [
    [waves, waves === 1 ? 'Wave' : 'Waves'],
    [kills, kills === 1 ? 'Skeleton' : 'Skeletons'],
  ] as const;
  const lostGems = gems - kept;
  return (
    <div className="over" role="dialog" aria-modal aria-label="How it went">
      <div className="result">
        {record && <span className="result__record">New record!</span>}
        <h2>{safe ? 'Safely home' : 'Overwhelmed'}</h2>
        <p>{safe ? 'You keep everything.' : lossOf(lostGems, result.lost)}</p>
        <dl className="tally">
          {tally.map(([n, name]) => (
            <div key={name}>
              <dd>{n}</dd>
              <dt>{name}</dt>
            </div>
          ))}
        </dl>
        <Haul gems={kept} parts={parts} />
        {trophies.map(({ captain, rank }) => (
          <div key={captain} className="prize">
            <Picture id={trophyPicture(captain, rank)} />
            <b>{trophyName(captain, rank)}</b>
          </div>
        ))}
        {ready && (
          <div className="prize">
            <Picture id={ready} />
            <span>
              Enough parts for a <b>{pieceInfo(ready).name.toLowerCase()}</b>
            </span>
          </div>
        )}
        <Button cue="open" className="btn--wide" onClick={() => dispatch({ type: 'go', to: 'home' })}>
          Back to my island
        </Button>
        <Button look="cream" cue="open" className="btn--wide" onClick={() => dispatch({ type: 'again' })}>
          Fight again
        </Button>
        <Button look="plain" className="link" onClick={() => openSheet('feedback')}>
          Give feedback
        </Button>
      </div>
    </div>
  );
}

function lossOf(gems: number, parts: number): string {
  const lost = [
    gems && `${gems} ${gems === 1 ? 'gem' : 'gems'}`,
    parts && `${parts} rare ${parts === 1 ? 'part' : 'parts'}`,
  ];
  const text = lost.filter(Boolean).join(' and ');
  return text ? `You dropped ${text} on the way.` : 'Your home and tools are safe.';
}

function canBuild({ parts }: TripResult): PieceId | null {
  const { player, home } = useGame.getState().game;
  const part = PART_IDS.find((id) => {
    const { builds } = PARTS[id];
    const needed = entries(pieceInfo(builds).cost).find(([good]) => good === id)![1];
    return parts[id] && !home.pieces.has(builds) && player.stock.count(id) >= needed;
  });
  return part ? PARTS[part].builds : null;
}
