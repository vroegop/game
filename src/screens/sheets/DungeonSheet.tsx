import type { CSSProperties } from 'react';
import { captainName, dungeonPicture, itemPicture, trophyName, trophyPicture } from '../../app/names';
import { duration } from '../../app/feedback';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import {
  BOOSTS,
  captainInfo,
  captainOf,
  dungeonInfo,
  GOODS,
  hoardOf,
  PART_IDS,
  PARTS,
  rankOf,
  RUBBLE,
  SCOUT,
  TIERS,
  weaponAgainst,
  weaponInfo,
  type DungeonId,
  type Fighting,
  type PartId,
  type WeaponId,
} from '../../core/data';
import { partsOf } from '../../core/rules/rooms';
import { palette } from '../../render/palette';
import { Button } from '../../ui/Button';
import { Difficulty } from '../../ui/Difficulty';
import { useClock } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import type { PictureId } from '../../assets/pictures';
import { PriceButton } from '../../ui/PriceButton';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** All about one dungeon: who waits there, what it gives, and what it takes. At its open entrance also the way down. */
export function DungeonSheet({ leaving, onClose }: SheetProps) {
  const id = useGame((s) => s.lookingInto);
  const dispatch = useGame((s) => s.dispatchScreen);
  const { home, player } = useGame((s) => s.game);
  const { dungeons } = home;
  const { name, carved, difficulty, hall, rooms } = dungeonInfo(id);
  const parts = useLive(() => PART_IDS.filter((part) => player.stock.count(part) > 0));
  const isOpen = useLive(() => dungeons.open.has(id));
  const isHere = useLive(() => dungeons.near === id);
  const isWon = player.hunts.isWon(id);
  const { stone, flame } = palette.halls[hall];
  const hasCamp = player.hunts.camps.has(id);
  const enter = (toCamp: boolean) => {
    onClose();
    dungeons.goDown(id, toCamp);
    dispatch({ type: 'go', to: 'dungeon' });
  };
  return (
    <Sheet title={name} leaving={leaving} onClose={onClose}>
      <div className="crypt" style={{ '--stone': stone, '--fire': flame[0] } as CSSProperties}>
        <Picture id={dungeonPicture(id)} />
        <blockquote>{carved}</blockquote>
        <p>
          <Difficulty level={difficulty} won={isWon} />
          <span>{rooms} rooms</span>
          <Readiness id={id} />
        </p>
      </div>
      {!isOpen && <Rubble id={id} />}
      <Lord id={id} />
      <Rewards id={id} />
      <Fears />
      {isOpen && isHere && parts.length > 0 && (
        <>
          <h3 className="rest__title">Take along, for this trip only</h3>
          <div className="charms">
            {parts.map((part) => (
              <Charm key={part} part={part} />
            ))}
          </div>
        </>
      )}
      {isOpen && isHere && (
        <div className="crypt__enter">
          {hasCamp && (
            <Button cue={null} look="plum" className="btn--wide" onClick={() => enter(false)}>
              From the stairs
            </Button>
          )}
          <Button cue={null} className="btn--wide" onClick={() => enter(hasCamp)}>
            {hasCamp ? 'From the campfire' : 'Go down'}
          </Button>
        </div>
      )}
    </Sheet>
  );
}

const READY = [
  ['Far too strong for you', 'bad'],
  ['This will be hard', 'hard'],
  ['You are ready', 'good'],
  ['Easy for you now', 'good'],
] as const;
/** What the best weapon of the player says about it. */
function Readiness({ id }: { id: DungeonId }) {
  const { gear } = useGame((s) => s.game.player);
  const { sword } = dungeonInfo(id);
  const more = Math.max(gear.sword, gear.bow, gear.staff) - sword;
  const [text, tone] = READY[Math.max(0, Math.min(3, more + 2))]!;
  return (
    <span className={`crypt__ready crypt__ready--${tone}`}>
      {text}
      {more < 0 && <small>Better with weapons of {TIERS[sword].toLowerCase()}</small>}
    </span>
  );
}

/** What it takes to get in. Nobody has to stand there: it starts with a tap, and gems make it faster. */
function Rubble({ id }: { id: DungeonId }) {
  const { dungeons, crew, helpers } = useGame((s) => s.game.home);
  const isFound = useLive(() => dungeons.found.has(id));
  const build = useLive(() => crew.of(id));
  useClock();
  const canClear = dungeons.canClear(id);
  const before = dungeonInfo(dungeons.before(id));
  const name = build && (helpers.find((helper) => helper.id === build.by)?.name ?? SCOUT.name);
  const [picture, title, text]: [PictureId, string, string] = !canClear
    ? [
        'stone',
        'Nobody clears this yet',
        `Beat a dungeon of difficulty ${before.difficulty} first, such as ${before.name.replace('The', 'the')}`,
      ]
    : build
      ? crew.isGoing(build)
        ? [
            build.by ?? 'rattle',
            `${name} clears the rubble`,
            `${duration(Math.ceil(crew.timeLeft(build) / 60) * 60)} to go, also while you are away`,
          ]
        : [
            'rattle',
            `${SCOUT.name} is still busy`,
            'This comes after the other way down, or when a helper has time',
          ]
      : [
          'stone',
          isFound ? 'Rubble blocks the way in' : 'Somewhere on this map',
          `It takes ${duration(dungeons.timeOf(id))}. A helper clears it, or ${SCOUT.name} when nobody has time`,
        ];
  return (
    <div className="blocked">
      <Picture id={picture} />
      <p>
        <b>{title}</b>
        <small>{text}</small>
        {!build && canClear && dungeons.skips(id) && (
          <small>Beat difficulty {dungeonInfo(id).difficulty - 1} first, and it goes faster</small>
        )}
      </p>
      {build ? (
        <>
          <span className="bar">
            <i style={{ width: `${crew.partOf(build) * 100}%` }} />
          </span>
          <div className="blocked__gems">
            {crew.timeLeft(build) > RUBBLE.part && (
              <Hurry id={id} seconds={RUBBLE.part} text="1 hour faster" />
            )}
            <Hurry id={id} text="Finish now" />
          </div>
        </>
      ) : (
        canClear &&
        isFound && (
          <Button className="blocked__start" onClick={() => dungeons.begin(id)}>
            Clear the rubble
          </Button>
        )
      )}
    </div>
  );
}

/** Gems for less waiting. */
function Hurry({ id, seconds, text }: { id: DungeonId; seconds?: number; text: string }) {
  const { crew } = useGame((s) => s.game.home);
  const gems = crew.gemsFor(id, seconds);
  return (
    <PriceButton
      look="gem"
      cue={null}
      price={{ gems }}
      aria-label={`${text} for ${gems} ${gems === 1 ? 'gem' : 'gems'}`}
      onClick={() => crew.rush(id, seconds)}
    >
      {text}
      <span>
        <Picture id="gem" />
        {gems}
      </span>
    </PriceButton>
  );
}

/** The captain in the last room. Who never met it only sees its shape, and hears what it fears. */
function Lord({ id }: { id: DungeonId }) {
  const { hunts } = useGame((s) => s.game.player);
  const captain = captainOf(id);
  const { fights, tip, later, style } = captainInfo(captain);
  const isMet = hunts.rankOf(captain) > 0;
  const isStronger = isMet && rankOf(id) > hunts.rankOf(captain);
  return (
    <div className={`lord ${isMet ? '' : 'lord--unknown'}`}>
      <Picture id={captain} />
      <p>
        <small>In the last room</small>
        <b>{isMet ? captainName(captain) : 'Someone you never met'}</b>
        <span>
          {fights}.{' '}
          {isStronger
            ? `Stronger than before: ${later[0]!.toLowerCase()}${later.slice(1)}. `
            : isMet
              ? `${tip}. `
              : ''}
          It fears {FEARED[weaponAgainst(style)]}.
        </span>
      </p>
    </div>
  );
}

/** What lies in its chest: more for the first time than after that. */
function Rewards({ id }: { id: DungeonId }) {
  const { hunts } = useGame((s) => s.game.player);
  const isFirst = !hunts.isWon(id);
  const { gems, coins } = hoardOf(id, isFirst);
  const captain = captainOf(id);
  const rank = rankOf(id);
  const { drops } = captainInfo(captain);
  const isBetter = rank > hunts.rankOf(captain);
  return (
    <>
      <h3 className="rest__title">{isFirst ? 'The first time you win' : 'Every time you win'}</h3>
      <ul className="hoard">
        <li>
          <Picture id="gem" />
          {gems} gems
        </li>
        <li>
          <Picture id="coin" />
          {coins} coins
        </li>
        <li>
          <Picture id={drops} />
          {partsOf(rank)} {partsOf(rank) > 1 ? PARTS[drops].many : GOODS[drops].name.toLowerCase()}
        </li>
        {isBetter && (
          <li className="hoard__trophy">
            <Picture id={trophyPicture(captain, rank)} />
            {hunts.rankOf(captain) ? trophyName(captain, rank) : 'A trophy for your wall'}
          </li>
        )}
      </ul>
    </>
  );
}

const FEARED: Record<WeaponId, string> = { sword: 'your sword', bow: 'arrows', staff: 'spells' };
const SKELETONS: readonly { style: Fighting; name: string; picture: PictureId }[] = [
  { style: 'melee', name: 'Shields', picture: 'boneShield' },
  { style: 'ranged', name: 'Archers', picture: 'boneBow' },
  { style: 'magic', name: 'Mages', picture: 'boneStaff' },
];
/** What hits each kind of skeleton twice as hard, and whether the player can use it. */
function Fears() {
  const { items, stock } = useGame((s) => s.game.player);
  return (
    <>
      <h3 className="rest__title">What skeletons fear</h3>
      <ul className="fears">
        {SKELETONS.map(({ style, name, picture }) => {
          const weapon = weaponAgainst(style);
          const { uses } = weaponInfo(weapon);
          const own = items.worn[weapon]?.id;
          const left = !uses ? 1 : uses === 'arrow' ? stock.arrows : stock.count(uses);
          const without = weapon !== 'sword' && !own ? `No ${weapon} yet` : '';
          return (
            <li key={style} className={without || !left ? 'fears__short' : ''}>
              <Picture id={picture} />
              <Icon name="arrow" />
              <Picture id={own ? itemPicture(own) : `${weapon}2`} />
              <b>{name}</b>
              <small>{without || (uses ? `${left} ${GOODS[uses].name.toLowerCase()}` : FEARED.sword)}</small>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** One part that is used up at the start of the trip. */
function Charm({ part }: { part: PartId }) {
  const { hunts, stock } = useGame((s) => s.game.player);
  const packed = useLive(() => hunts.packed.has(part));
  const count = useLive(() => stock.count(part));
  const { name, gives } = BOOSTS[PARTS[part].charm];
  return (
    <Button
      look="plain"
      className="charm"
      role="checkbox"
      aria-checked={packed}
      aria-label={`Use one ${GOODS[part].name.toLowerCase()} of ${count}: ${gives}`}
      onClick={() => useGame.getState().game.home.pack(part)}
    >
      <span className="charm__part">
        <Picture id={part} />
        <i>{count}</i>
      </span>
      <span>
        <b>{name}</b>
        <small>{gives}</small>
      </span>
      <i className="charm__check">{packed && <Icon name="check" />}</i>
    </Button>
  );
}
