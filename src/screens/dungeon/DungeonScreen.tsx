import { useEffect, useRef, useState } from 'react';
import { controls } from '../../app/controls';
import { useLive } from '../../app/live';
import { isTyping } from '../../app/scale';
import { overlay, THREATS } from '../../app/overlay';
import { useGame } from '../../app/store';
import { say } from '../../app/messages';
import { dungeonPicture, toolPicture } from '../../app/names';
import {
  dungeonInfo,
  FOE_TIPS,
  spellInfo,
  TIPS_UNTIL,
  weaponInfo,
  type SpellId,
  type WeaponId,
} from '../../core/data';
import type { PictureId } from '../../assets/pictures';
import type { Gear } from '../../core/rules/items';
import type { DungeonRun } from '../../core/dungeon/dungeon';
import { useGestures } from '../../platform/useGestures';
import { Button } from '../../ui/Button';
import { useGameEvent, useLinger } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Gleam, Mark } from '../../ui/Mark';
import { Picture } from '../../ui/Picture';
import { StickZone } from '../../ui/StickZone';
import { BoostChoice } from './BoostChoice';
import { Result } from './Result';
import { Status } from './Status';

export function DungeonScreen() {
  // The trip ends while this screen still stands behind the wipe, so it keeps its own.
  const [trip] = useState(() => useGame.getState().game.trip);
  return trip && <Trip trip={trip} />;
}

const NAME_AFTER_MS = 900;
function Trip({ trip }: { trip: DungeonRun }) {
  const { choice, result } = useLive(() => trip);
  const fighting = !choice && !result;
  // The name of the place, once the wipe is open.
  useEffect(() => {
    const { name, difficulty } = dungeonInfo(trip.id);
    const timer = window.setTimeout(
      () => say(name, `Difficulty ${difficulty}, ${trip.rooms} rooms`, { picture: dungeonPicture(trip.id) }),
      NAME_AFTER_MS,
    );
    return () => window.clearTimeout(timer);
  }, [trip]);
  return (
    <>
      <StickZone enabled={fighting} half />
      <LookZone trip={trip} />
      <div className="signs">
        <div ref={overlay.ref('aim')} className="aim">
          <i className="aim__inner" />
          <i className="aim__outer" />
        </div>
        <Mark name="strike-mark" lands />
        <Gleam />
      </div>
      {Array.from({ length: THREATS }, (_, i) => (
        <i key={i} ref={overlay.ref(`threat-${i}`)} className="threat" hidden />
      ))}
      <Status trip={trip} />
      <div ref={overlay.ref('way-on')} className="way-on" hidden>
        <Icon name="arrow" />
        {/* Where the captain fell, only its chest is left. */}
        <WayOn trip={trip} />
      </div>
      <div ref={overlay.ref('leaving')} className="going-up" hidden>
        Going up
        <div className="bar" />
      </div>
      {fighting && <GoUp trip={trip} />}
      {fighting && <Arms trip={trip} />}
      {fighting && <Spells trip={trip} />}
      <Strike trip={trip} />
      <Hurt />
      {fighting && <Coach trip={trip} />}
      {choice && <BoostChoice trip={trip} choice={choice} />}
      {result && <Result result={result} />}
    </>
  );
}

function WayOn({ trip }: { trip: DungeonRun }) {
  return useLive(() =>
    trip.hoard
      ? 'The chest'
      : trip.task
        ? {
            cask: 'The cask',
            plate: 'The plate',
            light: 'The light',
            flower: 'The flower',
            bell: 'The bell',
            lens: 'The lens',
          }[trip.task]
        : trip.cleared + 1 === trip.rooms
          ? 'The last door'
          : 'Next door',
  );
}

/** Between two fights the player can go home with everything. It asks once more, because that is easily tapped. */
function GoUp({ trip }: { trip: DungeonRun }) {
  const can = useLive(() => trip.canLeave && !trip.hoard);
  const [asks, setAsks] = useState(false);
  useEffect(() => {
    if (!asks) return;
    const timer = window.setTimeout(() => setAsks(false), 3000);
    return () => window.clearTimeout(timer);
  }, [asks]);
  if (!can) return null;
  return (
    <Button
      look="plum"
      cue={asks ? 'open' : 'tap'}
      tabIndex={-1}
      className="go-up"
      aria-label={asks ? 'Go up now' : 'Go up'}
      onClick={() => (asks ? trip.leave() : setAsks(true))}
    >
      <Icon name="up" />
      {asks && 'Go up now?'}
    </Button>
  );
}

/** The right half of the screen: tap to strike, drag to look around. */
function LookZone({ trip }: { trip: DungeonRun }) {
  const zone = useRef<HTMLDivElement>(null);
  useGestures(zone, true, (g) => {
    if (g.type === 'tap') trip.strike();
    if (g.type !== 'drag') return;
    controls.look.x += g.dx;
    controls.look.y += g.dy;
  });
  return <div ref={zone} className="zone zone--right" />;
}

function Strike({ trip }: { trip: DungeonRun }) {
  const { gear } = useGame((s) => s.game.player);
  const weapon = useLive(() => trip.weapon);
  const atHand = useLive(() => (trip.bellInReach ? 'bell' : trip.lensInReach ? 'lens' : null));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || isTyping()) return;
      const { weapon, weapons } = trip;
      if (e.code === 'KeyQ') trip.swap(weapons[(weapons.indexOf(weapon) + 1) % weapons.length]!);
      if (e.code !== 'Space') return;
      e.preventDefault();
      trip.strike();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [trip]);
  // Timing is everything here, so this button acts on touch down. It is out of the tab order,
  // because Space already strikes.
  return (
    <span ref={overlay.ref('strike')} className="strike" data-hand={atHand ?? undefined}>
      <Button
        cue={null}
        tabIndex={-1}
        aria-label={atHand ? HAND_WORDS[atHand] : 'Strike'}
        onPointerDown={() => trip.strike()}
      >
        {atHand ? (
          <Icon name={atHand} />
        ) : (
          <>
            <Picture id={weaponPicture(weapon, gear)} />
            <Quiver trip={trip} weapon={weapon} />
          </>
        )}
      </Button>
    </span>
  );
}
/** What a blow does to what stands right ahead. */
const HAND_WORDS = { bell: 'Ring the bell', lens: 'Turn the lens' } as const;
const weaponPicture = (weapon: WeaponId, gear: Gear) =>
  weapon === 'sword' && gear.sword < 2 ? toolPicture('axe', gear.axe) : toolPicture(weapon, gear[weapon]);

/** Every other weapon, above the thumb that strikes. */
function Arms({ trip }: { trip: DungeonRun }) {
  const { gear } = useGame((s) => s.game.player);
  const others = useLive(() => trip.weapons.filter((id) => id !== trip.weapon));
  return (
    <div className="arms">
      {others.map((id) => (
        <Button
          key={id}
          look="sand"
          cue={null}
          tabIndex={-1}
          aria-label={`Take your ${id}`}
          onPointerDown={() => trip.swap(id)}
        >
          <Picture id={weaponPicture(id, gear)} />
          <Quiver trip={trip} weapon={id} />
        </Button>
      ))}
    </div>
  );
}
/** Arrows or runes that are left. */
function Quiver({ trip, weapon }: { trip: DungeonRun; weapon: WeaponId }) {
  const n = useLive(() => trip.shotsLeft(weapon));
  if (!weaponInfo(weapon).uses) return null;
  return <span className={n ? 'quiver' : 'quiver quiver--empty'}>{n}</span>;
}

const SPELL_PICTURES = {
  fire: 'spellFire',
  ice: 'spellIce',
  lightning: 'spellLightning',
} as const satisfies Record<SpellId, PictureId>;
/** What the staff casts in the next room. It stays in reach of the thumb until the first spell of a fight. */
function Spells({ trip }: { trip: DungeonRun }) {
  // In a fight it only takes room from the thumb while the staff is in hand.
  const canChoose = useLive(() => trip.canChoose && (!trip.foesLeft || trip.weapon === 'staff'));
  const { spells, spell } = useLive(() => ({ spells: trip.spells, spell: trip.spell }));
  const { shown, leaving } = useLinger(canChoose || null, 200);
  if (!shown) return null;
  return (
    <div
      className={leaving ? 'spells leaving' : 'spells'}
      role="radiogroup"
      aria-label="Spell for the next room"
    >
      <p>
        <b>{spellInfo(spell).name}</b>
        <small>{spellInfo(spell).gives}</small>
      </p>
      {spells.map((id) => (
        <Button
          key={id}
          look="cream"
          cue={null}
          tabIndex={-1}
          role="radio"
          aria-checked={id === spell}
          aria-label={spellInfo(id).name}
          onPointerDown={() => trip.chooseSpell(id)}
        >
          <Picture id={SPELL_PICTURES[id]} />
        </Button>
      ))}
    </div>
  );
}

/** A red edge for a moment. */
function Hurt() {
  const [times, setTimes] = useState(0);
  useGameEvent('heroHurt', () => setTimes((n) => n + 1));
  return times > 0 && <div key={times} className="hurt" />;
}

/** Who already fights learns the small arrow once every time the game is opened, until a strike is perfect. */
let knowsArrow = false;
const HOW_TO_STRIKE = { circle: 'Strike when the rings meet', arrow: 'Strike when the arrow lands' };

/** On the first trip ever how to strike, until one was perfect. After that what to do about every new kind of foe. */
function Coach({ trip }: { trip: DungeonRun }) {
  const { quests } = useGame((s) => s.game.player);
  const circle = useGame((s) => s.settings.circles.fights);
  const [waiting, setWaiting] = useState(() => !quests.times('slay:minion') || (!circle && !knowsArrow));
  useGameEvent('perfectStrike', () => {
    knowsArrow = true;
    setWaiting(false);
  });
  const tip = useLive(() => {
    for (const { kind, ready, dead } of trip.foes)
      if (kind !== 'boss' && ready && !dead && quests.times(`slay:${kind}`) < TIPS_UNTIL && FOE_TIPS[kind])
        return FOE_TIPS[kind];
    return null;
  });
  const hasTarget = useLive(() => trip.target !== null);
  const { shown, leaving } = useLinger(
    waiting ? (hasTarget ? HOW_TO_STRIKE[circle ? 'circle' : 'arrow'] : null) : tip,
    400,
  );
  if (!shown) return null;
  return (
    <div className={`coach coach--dungeon ${leaving ? 'leaving' : ''}`}>
      <p>{shown}</p>
    </div>
  );
}
