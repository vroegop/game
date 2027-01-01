import { useEffect, useState } from 'react';
import { captainName, trophyName, trophyPicture } from '../../app/names';
import { useGame } from '../../app/store';
import { captainOf, dungeonInfo, entries, PART_IDS, PARTS, pieceInfo, type PieceId } from '../../core/data';
import type { TripResult } from '../../core/dungeon/dungeon';
import { audio } from '../../platform/audio';
import { Button } from '../../ui/Button';
import { Difficulty } from '../../ui/Difficulty';
import { Picture } from '../../ui/Picture';
import { Haul } from './Haul';

/** Lets the hero climb the stairs, or fall, before the card comes up. */
const WAIT_MS = { safe: 350, fallen: 1500 };

export function Result({ result }: { result: TripResult }) {
  const dispatch = useGame((s) => s.dispatchScreen);
  const openSheet = useGame((s) => s.openSheet);
  const { id, won, safe, rooms, of, kills, gems, kept, coins, hoard, parts, trophy } = result;
  const [shown, setShown] = useState(false);
  // What the parts of this trip are enough for, together with those at home.
  const [ready] = useState(() => canBuild(result));
  const isFirst = won && !!hoard?.isFirst;
  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        setShown(true);
        if (kept) audio.play('gem');
        if (won) audio.play('fanfare');
      },
      safe ? WAIT_MS.safe : WAIT_MS.fallen,
    );
    return () => window.clearTimeout(timer);
  }, [safe, kept, won]);
  if (!shown) return null;
  const lostGems = gems - kept;
  const { name, difficulty } = dungeonInfo(id);
  return (
    <div className="over" role="dialog" aria-modal aria-label="How it went">
      <div className="result">
        {isFirst && <span className="result__first">Dungeon beaten!</span>}
        <h2>{won ? 'Victory' : safe ? 'Safely home' : 'Overwhelmed'}</h2>
        <p className="result__where">
          {name} <Difficulty level={difficulty} won={won} />
        </p>
        <p>
          {safe
            ? won
              ? `${captainName(captainOf(id))} fell, and its chest is yours.`
              : 'You keep everything.'
            : lossOf(lostGems, result.lost)}
        </p>
        <dl className="tally">
          <div>
            <dd>
              {rooms}
              <small>/{of}</small>
            </dd>
            <dt>Rooms cleared</dt>
          </div>
          <div>
            <dd>{kills}</dd>
            <dt>{kills === 1 ? 'Skeleton' : 'Skeletons'}</dt>
          </div>
        </dl>
        {/* With what lay in the chest. */}
        <Haul gems={kept + (hoard?.gems ?? 0)} coins={coins + (hoard?.coins ?? 0)} parts={parts} />
        {trophy && (
          <div className="prize">
            <Picture id={trophyPicture(trophy.captain, trophy.rank)} />
            <b>{trophyName(trophy.captain, trophy.rank)}</b>
          </div>
        )}
        {ready && (
          <div className="prize">
            <Picture id={ready} />
            <span>
              Enough parts for a <b>{pieceInfo(ready).name.toLowerCase()}</b>
            </span>
          </div>
        )}
        <Button cue="open" className="btn--wide" onClick={() => dispatch({ type: 'go', to: 'home' })}>
          Back to the light
        </Button>
        <Button look="cream" cue="open" className="btn--wide" onClick={() => dispatch({ type: 'again' })}>
          Go down again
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
