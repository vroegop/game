import type { PictureId } from '../../assets/pictures';
import {
  dungeonInfo,
  entries,
  FIRE,
  JOBS,
  LANDMARKS,
  livestockInfo,
  REPAIRS,
  total,
  SCOUT,
  TRADER,
  VILLAGE,
  isDungeon,
} from '../../core/data';
import type { BuildState } from '../../core/home/crew';
import type { Neighbor } from '../../core/home/folk';
import type { HearthState } from '../../core/home/hearths';
import type { Helper } from '../../core/home/helpers';
import { whoIn, type Barn } from '../../core/home/livestock';
import type { Station } from '../../core/home/works';
import { distance } from '../../core/math';
import { useLive } from '../../app/live';
import { dungeonPicture, FIRE_PICTURES, landmarkPicture } from '../../app/names';
import { useMessages } from '../../app/messages';
import { barnSign, buildSign, campSign, dungeonSign, fireSign, overlay } from '../../app/overlay';
import { useGame } from '../../app/store';
import { Cost } from '../../ui/Cost';
import { Difficulty } from '../../ui/Difficulty';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { KnackStar, Mark } from '../../ui/Mark';
import { Ring } from '../../ui/Ring';

/** Signs that hang in the world. The views in render/home move them along with it. */
export function Signs({ hidden }: { hidden: boolean }) {
  const stations = useLive((g) => g.home.works.list);
  const hearths = useLive((g) => g.home.hearths.list);
  const helpers = useLive((g) => g.home.helpers);
  const builds = useLive((g) => g.home.crew.list);
  const barns = useLive((g) => g.home.livestock.barns);
  const overview = useGame((s) => s.overview);
  const strangers = useLive((g) => g.home.strangers.list);
  const campers = useLive((g) => g.home.folk.campers);
  const neighbors = useLive((g) => g.home.folk.living);
  return (
    <div className={`signs ${hidden ? 'signs--hidden' : ''}`}>
      <DockPrice />
      <HousePrice />
      <RepairPrice />
      <FirePrice />
      {builds.map((build) => (
        <BuildSign key={build.id} build={build} />
      ))}
      {helpers.map((helper) => (
        <HelperSign key={helper.owner} helper={helper} />
      ))}
      {[...strangers, ...campers].map(({ id }) => (
        <div key={id} ref={overlay.ref(`stranger-${id}`)} className="helper-sign helper-sign--calls">
          <Ring>
            <b>!</b>
          </Ring>
        </div>
      ))}
      {neighbors.map((neighbor) => (
        <FavorSign key={neighbor.id} neighbor={neighbor} />
      ))}
      <div ref={overlay.ref('scout')} className="helper-sign helper-sign--calls">
        <Ring>
          <b>!</b>
        </Ring>
      </div>
      <TraderSign />
      <VillagerWords />
      <i ref={overlay.ref('goal')} className="goal-touch">
        <i />
      </i>
      {stations.map((station) => (
        <StationSign key={station.key} station={station} />
      ))}
      {hearths.map((hearth) => (
        <HearthSign key={fireSign(hearth)} hearth={hearth} />
      ))}
      {barns.map((barn) => (
        <AnimalSign key={barnSign(barn)} barn={barn} />
      ))}
      {overview && <FarSigns />}
      <Mark name="hen-mark" lands />
      <KnackStar />
      {['cast-ring', 'grab-ring'].map((name) => (
        <div key={name} ref={overlay.ref(name)} className="closing-ring">
          <svg viewBox="-160 -160 320 320" aria-hidden>
            <circle className="closing-ring__closing" />
            <circle className="closing-ring__band" />
          </svg>
        </div>
      ))}
      {['news-edge', 'scout-edge', 'edge'].map((name) => (
        <div key={name} ref={overlay.ref(name)} className={`edge ${name}`}>
          <span className="round">
            <img alt="" />
          </span>
          <i>
            <Icon name="arrow" />
          </i>
        </div>
      ))}
    </div>
  );
}

/** What to know from high up: where the player, their home and the places they found are. */
function FarSigns() {
  const { home } = useGame((s) => s.game);
  const camps = useLive(() => home.camps.used);
  const boat = useLive(() => (home.boat.aboard ? null : home.boat.id));
  const found = useLive(() => home.explorer.found.length);
  const { repairs, explorer, greatFires } = home;
  const fires = useLive(() => greatFires.list.filter((fire) => fire.isFound));
  const lit = useLive(() => greatFires.lit);
  const dungeons = useLive(() => home.dungeons.known);
  return (
    <>
      {camps.map((camp) => (
        <FarSign
          key={campSign(camp)}
          sign={campSign(camp)}
          picture={camp.bed ? 'house' : 'campfire'}
          label={camp.bed ? 'Your house' : 'Your camp'}
        />
      ))}
      {dungeons.map((id) => (
        <FarSign
          key={id}
          sign={dungeonSign(id)}
          picture={dungeonPicture(id)}
          label={dungeonInfo(id).name}
          level={dungeonInfo(id).difficulty}
          won={home.player.hunts.isWon(id)}
        />
      ))}
      {boat && <FarSign sign="far-boat" picture={boat} label="Your boat" />}
      {explorer.found.slice(0, found).map((id) => (
        <FarSign
          key={id}
          sign={`far-${id}`}
          picture={landmarkPicture(id)}
          label={LANDMARKS[id].name}
          broken={!repairs.isDone(id)}
        />
      ))}
      {fires.map((fire) => (
        <FarSign
          key={`${fire.id}-${lit}`}
          sign={`far-fire-${fire.id}`}
          picture={FIRE_PICTURES[fire.id]}
          label={fire.info.name}
          broken={!fire.isLit}
        />
      ))}
      <FarSign sign="far-wreck" picture="flotsam" label="The wreck on the beach" />
      <FarSign sign="far-village" picture="village" label={VILLAGE.name} />
      <FarSign sign="far-treasure" picture="treasuremap" label="Buried treasure" />
      <div ref={overlay.ref('far-hero')} className="far-hero">
        <Icon name="here" />
      </div>
    </>
  );
}
interface FarSignProps {
  sign: string;
  picture: PictureId;
  label: string;
  /** A hammer says that it still has to be repaired. */
  broken?: boolean;
  /** How hard a dungeon is, and whether its captain fell. */
  level?: number;
  won?: boolean;
}
function FarSign({ sign, picture, label, broken = false, level, won = false }: FarSignProps) {
  return (
    <div ref={overlay.ref(sign)} className={`far-sign ${broken ? 'far-sign--ruin' : ''}`}>
      <span className="round">
        <Picture id={picture} label={label} />
        {broken && (
          <i>
            <Picture id="hammer" label="To be repaired" />
          </i>
        )}
        {level && <Difficulty level={level} won={won} />}
      </span>
    </div>
  );
}

/** What the dock still needs. */
function DockPrice() {
  const { home, player } = useGame((s) => s.game);
  const shown = useLive(() => {
    const site = home.dock;
    const near = distance(site, home.hero.position) < 9;
    const known = player.quests.reached('dock');
    return !site.open && total(site.left) > 0 && known && (near || player.quests.pinned === 'dock');
  });
  const left = Object.fromEntries(entries(home.dock.left).filter(([, n]) => n > 0));
  return (
    <div ref={overlay.ref('dock-price')} className="sign" hidden={!shown}>
      <Cost goods={left} />
    </div>
  );
}

/** The wood that a planned house still needs. */
function HousePrice() {
  const { plan, hero } = useGame((s) => s.game.home);
  const wood = useLive(({ player }) => {
    if (!plan.at) return 0;
    const wanted = player.quests.pinned === 'room' || player.quests.pinned === 'helper';
    return wanted || distance(plan.at, hero.position) < 14 ? plan.woodLeft : 0;
  });
  return (
    <div ref={overlay.ref('house-price')} className="sign" hidden={!wood}>
      <Cost goods={{ wood }} />
    </div>
  );
}

/** What the player gets for the ruin beside the hero, and what it still needs. */
function RepairPrice() {
  const { repairs } = useGame((s) => s.game.home);
  // While a helper builds, that has a sign of its own.
  const near = useLive(({ home }) =>
    home.repairs.near && !home.crew.of(home.repairs.near) ? home.repairs.near : null,
  );
  // A big message about the same landmark stands in the same place.
  const cheering = useMessages((s) => !!s.cheer);
  const left = useLive(() => (near ? entries(repairs.needs(near)).filter(([, n]) => n > 0) : []));
  return (
    <div ref={overlay.ref('repair-price')} className="sign" hidden={!near || cheering}>
      {near && (
        <div className="reward-sign">
          <small>Your reward</small>
          <b>{REPAIRS[near].gives}</b>
          {left.length > 0 && <Cost goods={Object.fromEntries(left)} />}
        </div>
      )}
    </div>
  );
}

/** What the Great Fire of this isle still needs, also when that is more people. */
function FirePrice() {
  const greatFire = useLive(({ home }) => home.greatFireHere);
  const sleeps = useLive(() => greatFire.isNear && greatFire.isFound && !greatFire.isOpen);
  const near = useLive(() => greatFire.isNear && greatFire.asks);
  const left = useLive(() => entries(greatFire.left).filter(([, n]) => n > 0));
  const folk = useLive(() => greatFire.folkNeeded);
  if (sleeps)
    return (
      <div ref={overlay.ref('fire-price')} className="sign">
        <div className="reward-sign">
          <small>{greatFire.info.name}</small>
          <b>Sleeps until the fire at home burns</b>
        </div>
      </div>
    );
  return (
    <div ref={overlay.ref('fire-price')} className="sign" hidden={!near || (!left.length && !folk)}>
      {left.length ? (
        <Cost goods={Object.fromEntries(left)} />
      ) : (
        `Waits for ${folk} more ${folk === 1 ? 'neighbour' : 'neighbours'}`
      )}
    </div>
  );
}
/** Above the stall in the village, so that nobody has to ask around who trades. */
function TraderSign() {
  const { trader } = useGame((s) => s.game.home.surprises);
  const hasGift = useLive(() => !!trader.today?.gift);
  return (
    <div ref={overlay.ref('trader')} className="trade-sign">
      <div>
        <Picture id="trader" />
        <span>
          <b>Trade</b>
          <small>{hasGift ? 'A gift for you' : TRADER.name}</small>
        </span>
        {hasGift && <i className="dot" />}
      </div>
    </div>
  );
}
/** What a villager says when the player comes by. */
function VillagerWords() {
  const speaks = useLive((g) => g.home.village.speaks);
  return (
    <div ref={overlay.ref('villager')} className="says">
      {speaks && <p key={speaks.who.id}>{speaks.line}</p>}
    </div>
  );
}

/** Above a neighbour who can get what they asked for. */
function FavorSign({ neighbor }: { neighbor: Neighbor }) {
  const { folk } = useGame((s) => s.game.home);
  const good = useLive(() => entries(folk.costOf(neighbor))[0]?.[0]);
  return (
    <div ref={overlay.ref(`folk-${neighbor.id}`)} className="helper-sign helper-sign--calls">
      <Ring>{good && <Picture id={good} />}</Ring>
    </div>
  );
}

/** Above a furnace or the mill at work: what is in it, and how many still have to come. */
function StationSign({ station: { key, work } }: { station: Station }) {
  const { queue, out } = work;
  const first = queue[0];
  const good = first ? JOBS[first].gives : out[0];
  return (
    <div ref={overlay.ref(`works-${key}`)} className="furnace-sign" hidden={!good}>
      <Ring>{good && <Picture id={good} />}</Ring>
      <small>{queue.length || '!'}</small>
    </div>
  );
}

/** Above what a helper builds: how far it is, and how long it still takes. A view fills in the time. */
function BuildSign({ build: { id, by } }: { build: BuildState }) {
  const { helpers } = useLive((g) => g.home);
  const name = helpers.find((helper) => helper.id === by)?.name;
  const isNext = useLive((g) => g.home.crew.rattleAt === id);
  const doing = isDungeon(id)
    ? name || isNext
      ? `${name ?? SCOUT.name} clears`
      : `${SCOUT.name} is busy`
    : name
      ? `${name} builds`
      : helpers.length
        ? 'Waits for a helper'
        : 'It takes a helper';
  return (
    <div ref={overlay.ref(buildSign(id))} className="build-sign">
      <Ring>
        <Picture id="hammer" />
      </Ring>
      <span>
        <small>{doing}</small>
        <b />
      </span>
    </div>
  );
}

/** Above a campfire that is out, or will be soon. */
function HearthSign({ hearth }: { hearth: HearthState }) {
  const shown = useLive(({ home }) => home.hearths.isLow(hearth) && home.menu?.id !== 'campfire');
  const part = useLive(() => hearth.wood / FIRE.holds);
  return (
    <div
      ref={overlay.ref(fireSign(hearth))}
      className={`furnace-sign hearth-sign ${hearth.wood ? '' : 'hearth-sign--cold'}`}
      hidden={!shown}
    >
      <Ring part={part}>
        <Picture id="wood" />
      </Ring>
      <small>!</small>
    </div>
  );
}

/** Above a home for animals: what waits there, or that somebody is hungry. */
function AnimalSign({ barn }: { barn: Barn }) {
  const { livestock } = useGame((s) => s.game.home);
  const { gives, loves } = livestockInfo(whoIn(barn));
  const goods = useLive(() => livestock.chores(barn).goods);
  const isHungry = useLive(() => livestock.isHungry(barn));
  const isOpen = useLive(() => livestock.open === barn);
  // Whoever looks after them comes by soon.
  const isCaredFor = useLive(() => !!livestock.keepers.at(barn) && !livestock.keepers.whyNot(barn));
  return (
    <div ref={overlay.ref(barnSign(barn))} className={`furnace-sign ${goods ? '' : 'hearth-sign'}`}>
      {!isOpen && !isCaredFor && (goods > 0 || isHungry) && (
        <>
          <Ring part={0}>
            <Picture id={goods ? gives : loves} />
          </Ring>
          <small>{goods || '!'}</small>
        </>
      )}
    </div>
  );
}

/** Above a helper who is close: what they do, that they wait for the player, or what they brought. */
function HelperSign({ helper }: { helper: Helper }) {
  const doing = useLive(() => helper.activity);
  const first = useLive(() => helper.haul && entries(helper.haul)[0]?.[0]);
  const picture =
    first ??
    (doing.what === 'build'
      ? 'hammer'
      : doing.what === 'mine' && !doing.waits
        ? 'minecart'
        : doing.what === 'care' && !doing.why
          ? 'basket'
          : null);
  const calls = !!first || doing.what === 'free';
  return (
    <div
      ref={overlay.ref(`helper-${helper.owner}`)}
      className={`helper-sign ${calls ? 'helper-sign--calls' : ''}`}
      hidden={doing.what === 'sleep' || doing.what === 'out'}
    >
      <Ring part={first ? 1 : 0}>{picture ? <Picture id={picture} /> : <b>!</b>}</Ring>
    </div>
  );
}
