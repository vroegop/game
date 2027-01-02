import { useEffect, useRef } from 'react';
import { useLive } from '../../app/live';
import { captainName } from '../../app/names';
import { GOODS, PART_IDS } from '../../core/data';
import type { DungeonRun } from '../../core/dungeon/dungeon';
import { motion } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';

const LOW_HEARTS = 2;

/** Hearts, the room, and what was found on this trip. */
export function Status({ trip }: { trip: DungeonRun }) {
  const {
    hearts,
    mostHearts,
    onTheWay,
    rooms,
    puzzling,
    fighting,
    companyLeft,
    boss,
    gemCount,
    coins,
    parts,
  } = useLive(() => trip);
  const found = PART_IDS.filter((part) => parts[part]);
  const captain = boss?.captain;
  const spoils = useRef<HTMLDivElement>(null);
  useEffect(() => void (gemCount && motion.bump(spoils.current)), [gemCount]);
  return (
    <>
      <div
        className={`hearts ${hearts <= LOW_HEARTS ? 'hearts--low' : ''}`}
        role="img"
        aria-label={`${hearts} of ${mostHearts} hearts`}
      >
        {Array.from({ length: mostHearts }, (_, i) => (
          <Icon key={i} name="heart" className={i < hearts ? '' : 'hearts__lost'} />
        ))}
      </div>
      <div className={`room ${captain ? 'room--boss' : ''}`}>
        {captain ? (
          <b>{captainName(captain.id)}</b>
        ) : fighting ? (
          <b>
            Room {onTheWay} of {rooms}
          </b>
        ) : puzzling ? (
          <span className="room__puzzle">
            <Icon name="puzzle" />
            Puzzle
          </span>
        ) : (
          <Doors trip={trip} />
        )}
        {fighting && (
          <div className="bar">
            <i style={{ width: `${companyLeft * 100}%` }} />
          </div>
        )}
      </div>
      <div
        ref={spoils}
        className="spoils"
        role="img"
        aria-label={`${gemCount} gems and ${coins} coins this trip`}
      >
        <Picture id="gem" />
        <b>{gemCount}</b>
        {coins > 0 && (
          <>
            <Picture id="coin" />
            <b>{coins}</b>
          </>
        )}
      </div>
      {found.length > 0 && (
        <div className="spoils spoils--parts">
          {found.map((part) => (
            <span key={part}>
              <Picture id={part} label={GOODS[part].name} />
              <b>{parts[part]}</b>
            </span>
          ))}
        </div>
      )}
    </>
  );
}

/** A dot for every room, and a skull for the last one. */
function Doors({ trip }: { trip: DungeonRun }) {
  const cleared = useLive(() => trip.cleared);
  const { rooms } = trip;
  return (
    <span className="doors" role="img" aria-label={`${cleared} of ${rooms} rooms cleared`}>
      {Array.from({ length: rooms }, (_, i) =>
        i < rooms - 1 ? (
          <i key={i} className={i < cleared ? 'doors__clear' : ''} />
        ) : (
          <Icon key={i} name="skull" className={cleared === rooms ? 'doors__clear' : ''} />
        ),
      )}
    </span>
  );
}
