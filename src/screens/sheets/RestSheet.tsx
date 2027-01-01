import { duration, workText } from '../../app/feedback';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import {
  CAPTAIN_IDS,
  captainInfo,
  ENERGY,
  FURNITURE,
  GIFTS,
  MEDALS,
  pieceInfo,
  trophyOf,
  type CaptainId,
  type PieceId,
} from '../../core/data';
import { mealGives } from '../../core/rules/energy';
import { trophyPicture } from '../../app/names';
import { Icon } from '../../ui/Icon';
import { PieceLock } from '../../ui/Lock';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** How long the player stays awake, and the furniture that makes it longer. */
export function RestSheet({ leaving, onClose }: SheetProps) {
  const { home, player } = useGame((s) => s.game);
  const { energy } = player;
  const comfort = useLive(() => home.night.comfort);
  const awake = useLive(() => home.night.awake);
  const furniture = useLive(() => home.night.furniture);
  const trophies = useLive(() => home.night.trophies);
  const boost = useLive(() => energy.boost);
  const { faster, more } = mealGives(boost);
  const own = useLive(() => home.hearths.own);
  const nights = useLive(() => own && home.hearths.nights(own));
  const stormy = useLive(() => home.surprises.isStormy);
  return (
    <Sheet title="Rest and comfort" leaving={leaving} onClose={onClose}>
      <div className="rest">
        <Picture id="house" />
        <span>
          <b>Comfort {comfort}</b>
          <small>{energy.slows ? `Awake for ${duration(awake)} a day` : 'You have no bed yet'}</small>
        </span>
      </div>
      <p className="note rest__note">{adviceFor(energy.slows, energy.untilTired)}</p>
      {energy.slows && <WaysToRest />}
      {own && (
        <p className="note rest__note">
          {own.wood
            ? `Your campfire has ${nights === 1 ? 'wood for one more night' : `wood for ${nights} nights`}.`
            : 'Your campfire is out. Light it before you sleep.'}
        </p>
      )}
      {stormy && (
        <p className="rest__storm">
          <Icon name="storm" />A storm comes tonight. Your home is safe, and the sea leaves something on the
          beach.
        </p>
      )}
      {home.repairs.isDone('lighthouse') && (
        <p className="note rest__note">The lighthouse makes every day {GIFTS.longerDay} seconds longer.</p>
      )}
      {boost > 0 && <p className="note rest__note">What you ate today gives {workText(faster, more)}.</p>}
      {player.hunts.known.length > 0 && (
        <>
          <h3 className="rest__title">Trophies on your walls</h3>
          <div className="rest__kinds rest__kinds--trophies">
            {CAPTAIN_IDS.map((id) => (
              <Trophy key={id} id={id} has={trophies.includes(trophyOf(id))} />
            ))}
          </div>
          <p className="note rest__note">Captains that you beat at a later wave give a better trophy.</p>
        </>
      )}
      <h3 className="rest__title">Furniture in your house</h3>
      <div className="rest__kinds">
        {FURNITURE.filter((id) => !isUncaught(id)).map((id) => (
          <Kind key={id} id={id} has={furniture.includes(id)} />
        ))}
      </div>
    </Sheet>
  );
}

/** The night and the short rests: when they are possible, and what they give. */
function WaysToRest() {
  const { home, player } = useGame((s) => s.game);
  const { energy } = player;
  const wait = useLive(() => energy.untilSleepy);
  const left = useLive(() => energy.restsLeft);
  const ready = useLive(() => energy.needsRest);
  const works = useLive(() => home.works.list.length > 0);
  const meanwhile = (seconds: number) => works && ` Your furnace works on for ${duration(seconds)}.`;
  return (
    <div className="dishes rest__ways">
      <div className="dish">
        <Picture id="bed" />
        <span>
          <b>Sleep</b>
          <small className="perk">{wait ? `Possible in ${inTens(wait)}` : 'You can sleep now'}</small>
          <small>A whole new day.{meanwhile(ENERGY.nightWork)}</small>
        </span>
      </div>
      <div className="dish">
        <Picture id="campfire" />
        <span>
          <b>
            Short rest
            <span className="pips" role="img" aria-label={`${left} of ${ENERGY.shortRests} left today`}>
              {Array.from({ length: ENERGY.shortRests }, (_, i) => (
                <i key={i} className={i < left ? 'pips__on' : ''} />
              ))}
            </span>
          </b>
          <small className="perk">
            {!left ? 'Two more after you sleep' : ready ? 'Sit down by a fire' : 'You are still fresh'}
          </small>
          <small>
            Gives {duration(Math.round(energy.restGives))} back.{meanwhile(ENERGY.restWork)}
          </small>
        </span>
      </div>
    </div>
  );
}
/** Seconds that go by while the player reads on are no news. */
const inTens = (seconds: number) => duration(Math.ceil(seconds / 10) * 10);

/** Legends stay a surprise until they are caught. */
const isUncaught = (id: PieceId) => {
  const { caught } = pieceInfo(id);
  return !!caught && !useGame.getState().game.player.fish[caught];
};

function adviceFor(slows: boolean, left: number): string {
  if (!slows) return 'Work as long as you like for now. Build a house with a bed to get some sleep.';
  if (!left) return 'You are tired and work slower. Sleep in your bed, or take a short rest by a fire.';
  return `You get tired in ${inTens(left)}. Every level of comfort adds ${ENERGY.perComfort} seconds.`;
}

function Kind({ id, has }: { id: PieceId; has: boolean }) {
  const { name, comfort } = pieceInfo(id);
  const lock = useLive((g) => g.home.lockOn(id));
  return (
    <div
      className={`kind ${has ? 'kind--has' : ''}`}
      role="img"
      aria-label={`${name}, ${has ? 'in your house' : `gives ${comfort} comfort${lock && `. ${lock}`}`}`}
    >
      <Picture id={id} />
      <b>{name}</b>
      {lock && <PieceLock id={id} />}
      <i>{has ? <Icon name="check" /> : `+${comfort}`}</i>
    </div>
  );
}

/** How a trophy looks now. It gives as much comfort as its rank. */
function Trophy({ id, has }: { id: CaptainId; has: boolean }) {
  const rank = useLive((g) => g.player.hunts.rankOf(id));
  const { name } = captainInfo(id);
  const state = has ? 'on your wall' : rank ? `gives ${rank} comfort on a wall` : 'not won yet';
  return (
    <div
      className={`kind ${has ? 'kind--has' : ''}`}
      role="img"
      aria-label={rank ? `${MEDALS[rank]} trophy of ${name}, ${state}` : 'A captain you never beat'}
    >
      <Picture id={trophyPicture(id, rank)} />
      <b>{rank ? name : '???'}</b>
      <i>{has ? <Icon name="check" /> : rank ? `+${rank}` : ''}</i>
    </div>
  );
}
