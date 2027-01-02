import { type ComponentProps, type Ref, useEffect, useRef, useState } from 'react';
import { useLive } from '../../app/live';
import { overlay } from '../../app/overlay';
import { CAN_FILLS, duration, listOf, percent, WATER_HELPS, workText } from '../../app/feedback';
import { say } from '../../app/messages';
import { explainPrice, type Price } from '../../app/priceTip';
import { animalPicture, nameOf, STUCK } from '../../app/names';
import { useGame } from '../../app/store';
import {
  COW,
  cropInfo,
  entries,
  livestockInfo,
  mealInfo,
  PERKS,
  type FeedId,
  FEED,
  FIRE,
  FUEL,
  GOOD_IDS,
  FLUX_IDS,
  FLUXES,
  type FluxId,
  GOODS,
  HARVEST,
  isLight,
  isMeal,
  pieceInfo,
  JOBS,
  stationInfo,
  seedOf,
  WAYS,
  type CropId,
  type GoodId,
  type Goods,
  type JobId,
  type LivestockId,
  type MealId,
} from '../../core/data';
import type { Cow } from '../../core/home/herds';
import { whoIn, type Barn } from '../../core/home/livestock';
import type { HearthState } from '../../core/home/hearths';
import type { QuickMenu as Menu } from '../../core/home/home';
import type { Station } from '../../core/home/works';
import type { Vec2 } from '../../core/math';
import { lanesOf, queueTime, runsOf } from '../../core/rules/workQueue';
import type { Stock } from '../../core/rules/stock';
import { mealGives } from '../../core/rules/energy';
import { isRipe, sownFor } from '../../core/rules/fields';
import { audio } from '../../platform/audio';
import { haptic } from '../../platform/haptics';
import { shortTime } from '../../ui/time';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { useHold, useLinger } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Lock, NoteLock } from '../../ui/Lock';
import { Picture } from '../../ui/Picture';
import { QuickCard, QuickMenu } from '../../ui/QuickMenu';
import { MealsLeft } from '../sheets/KitchenSheet';
import { ActionButton } from './ActionButton';
import { refuse } from '../../ui/refuse';
import { Ring } from '../../ui/Ring';

/** As long as the way out in CSS. */
const LEAVE_MS = 160;

interface Props {
  menu: Menu;
  leaving: boolean;
}
const menus = {
  furnace: QueueMenu,
  mill: QueueMenu,
  loom: QueueMenu,
  chest: ChestMenu,
  field: FieldMenu,
  cow: CowMenu,
  barn: BarnMenu,
  helper: HelperMenu,
  dishes: DishesMenu,
} satisfies Record<Exclude<Menu['id'], 'campfire'>, unknown>;

/** The menu of what the hero stands at. It opens and closes by itself. */
export function StationMenu() {
  const menu = useLive((g) => g.home.menu);
  const { shown, leaving } = useLinger(menu, LEAVE_MS);
  if (!shown) return null;
  if (shown.id === 'campfire') return <FireMenu fire={shown.at} leaving={leaving} />;
  const Content = menus[shown.id];
  // The hero goes from bed to bed, and the menu stays.
  return (
    <Content
      key={
        shown.id === 'field'
          ? shown.id
          : (shown.piece?.key ?? shown.cow?.number ?? shown.helper?.id ?? shown.id)
      }
      menu={shown}
      leaving={leaving}
    />
  );
}

/** Every menu here closes the same way, and has the button for what else can be done above it. */
function Panel(props: Omit<ComponentProps<typeof QuickMenu>, 'onClose' | 'beside'>) {
  const { home } = useGame((s) => s.game);
  const beside = useLive(() => home.beside);
  return (
    <QuickMenu
      {...props}
      onClose={() => home.closeMenu()}
      beside={beside && <ActionButton key={beside.id} offer={beside} />}
    />
  );
}

/** Too expensive: the price shakes, and a card names what is missing. */
function tooPoor(element: Element | null, price: Price): void {
  refuse(element);
  const card = element?.closest('button');
  if (card) explainPrice(card, price);
}

// ---------- The furnace, the mill and the loom ----------

/** Every tap on a card puts one more in the queue. The last card makes the queue longer. */
function QueueMenu({ menu, leaving }: Props) {
  const { works, guide } = useGame((s) => s.game.home);
  const station = menu.station!;
  const jobs = useLive(() => works.jobsAt(station.id));
  const isFull = useLive(() => station.work.queue.length >= works.places(station));
  const step = useLive(() => guide.next().step);
  const queue = useRef<HTMLButtonElement>(null);
  const isWanted = (job: JobId) => {
    if (step?.do === 'smelt') return JOBS[job].gives === step.bar;
    return (step?.do === 'grind' && job === 'flour') || (step?.do === 'weave' && JOBS[job].gives === 'cloth');
  };
  const top = (
    <>
      <Queue station={station} ref={queue} />
      <Rush />
      {station.id === 'furnace' && <Fluxes />}
    </>
  );
  return (
    <Panel label={works.nameOf(station)} leaving={leaving} top={top}>
      {jobs.map((job) => (
        <JobCard
          key={job}
          job={job}
          isFull={isFull}
          isWanted={isWanted(job)}
          onFull={() => refuse(queue.current)}
        />
      ))}
      <Enlarge station={station} isWanted={step?.do === 'enlarge'} />
    </Panel>
  );
}

/** What goes in the fire with the ore. A tap switches it on and off for every bar that comes after it. */
function Fluxes() {
  const { works } = useGame((s) => s.game.home);
  const known = useLive(() => works.knownFluxes);
  if (!known.length) return null;
  return (
    <div className="purposes fluxes" role="group" aria-label="Goes in with the ore">
      {known.map((id) => (
        <Flux key={id} id={id} />
      ))}
    </div>
  );
}
function Flux({ id }: { id: FluxId }) {
  const { home, player } = useGame((s) => s.game);
  const { good } = FLUXES[id];
  const count = useLive(() => player.stock.count(good));
  const isOn = useLive(() => home.works.isAdding(id));
  const does = useLive(() => home.works.fluxDoes(id));
  const text =
    id === 'charcoal' ? `${Math.round(does * 100)}% faster` : `1 in ${Math.round(1 / does)}: a bar more`;
  const isOut = isOn && !count;
  return (
    <Button
      look="plain"
      aria-pressed={isOn}
      aria-label={`${GOODS[good].name}, you have ${count}. ${text}`}
      className={isOut ? 'flux--out' : ''}
      onClick={() => home.works.toggleFlux(id)}
    >
      <Picture id={good} />
      <span>
        <b>{count}</b>
        <small>{isOut ? 'None left' : text}</small>
      </span>
    </Button>
  );
}

interface JobProps {
  job: JobId;
  isFull: boolean;
  /** The quest asks for it. */
  isWanted: boolean;
  onFull: () => void;
}
function JobCard({ job, isFull, isWanted, onFull }: JobProps) {
  const { home, player } = useGame((s) => s.game);
  const { gives, needs } = JOBS[job];
  const isKnown = useLive(() => home.works.knows(job));
  const needsEmbers = useLive(() => home.works.needsEmbers(job));
  const canPay = useLive(() => player.stock.has(needs));
  const count = useLive(() => player.stock.count(gives));
  const time = useLive(() => home.works.timeFor(job));
  const isHot = time < JOBS[job].time;
  const price = useRef<HTMLSpanElement>(null);
  // Two ways to the same cloth are told apart by what goes in.
  const name = job === 'woolcloth' ? 'Wool cloth' : GOODS[gives].name;
  const add = () => {
    if (home.works.add(job)) return;
    if (!isKnown) refuse(price.current);
    else if (canPay) onFull();
    else tooPoor(price.current, { goods: needs });
  };
  return (
    <QuickCard
      label={
        isKnown
          ? `Add a ${name.toLowerCase()}, takes ${shortTime(time)}, you have ${count}`
          : needsEmbers
            ? `${name}, takes embers of the Great Fire`
            : `${name}, opens at smelting level ${JOBS[job].level}`
      }
      className={isWanted && canPay && isKnown ? 'quick-card--wanted' : ''}
      off={!canPay || isFull || !isKnown}
      onPick={add}
      onHold={() => home.works.add(job)}
      onWalk={(times) => home.works.takeBack(times)}
    >
      <Picture id={gives} />
      <i className="quick-card__count">{count}</i>
      <b>{name}</b>
      {isKnown && (
        <span className={`quick-card__about ${isHot ? 'quick-card__about--hot' : ''}`}>
          {shortTime(time)}
        </span>
      )}
      <span ref={price}>
        {isKnown ? (
          <Cost goods={needs} />
        ) : needsEmbers ? (
          <NoteLock>Great Fire</NoteLock>
        ) : (
          <Lock skill="smelting" level={JOBS[job].level} />
        )}
      </span>
    </QuickCard>
  );
}

/** A longer queue, for good. */
function Enlarge({ station, isWanted }: { station: Station; isWanted: boolean }) {
  const { home, player } = useGame((s) => s.game);
  const next = useLive(() => home.works.nextUpgrade(station));
  const places = useLive(() => home.works.places(station));
  const canPay = useLive(() => !!next && player.stock.has(next.cost));
  const price = useRef<HTMLSpanElement>(null);
  if (!next) return null;
  const { larger } = stationInfo(station.id);
  return (
    <QuickCard
      label={`${larger}: room for ${next.places} instead of ${places}`}
      className={`quick-card--larger ${isWanted && canPay ? 'quick-card--wanted' : ''}`}
      off={!canPay}
      onPick={() => !home.works.enlarge() && tooPoor(price.current, { goods: next.cost })}
    >
      <Picture id={station.id} />
      <i className="quick-card__count">
        <Icon name="up" />
        {next.places}
      </i>
      <b>{larger}</b>
      <span ref={price}>
        <Cost goods={next.cost} />
      </span>
    </QuickCard>
  );
}

/** As many groups as fit beside what is worked on. */
const MOST_RUNS = 3;

/** What is worked on, what waits, and how long it takes. A tap takes the last one out again, and a hold all of them. */
function Queue({ station, ref }: { station: Station; ref: Ref<HTMLButtonElement> }) {
  const { works } = useGame((s) => s.game.home);
  const { work } = station;
  const { queue } = work;
  useSeconds();
  const lanes = lanesOf(work);
  const size = works.places(station);
  const last = queue.at(-1);
  const hold = useHold(() => {
    works.takeBack();
    return queue.length > 0;
  });
  const runs = runsOf(queue.slice(lanes));
  // The last one always shows, because that is what a tap takes out.
  const shown = runs.length > MOST_RUNS ? [...runs.slice(0, MOST_RUNS - 1), runs.at(-1)!] : runs;
  const name = works.nameOf(station).toLowerCase();
  const label = last
    ? `${queue.length} of ${size} in the ${name}. Take back the last ${GOODS[JOBS[last].gives].name.toLowerCase()}`
    : `The ${name} is empty`;
  const undo = (
    <i className="queue__undo">
      <Icon name="close" />
    </i>
  );
  return (
    <Button
      ref={ref}
      look="plain"
      cue={null}
      className="queue"
      aria-label={label}
      aria-disabled={!last}
      onPointerDown={hold.start}
      onClick={() => !hold.wasHeld() && works.takeBack()}
    >
      <span className="queue__row">
        {Array.from({ length: lanes }, (_, lane) => {
          const job = queue[lane];
          const flux = FLUX_IDS.find((id) => work.with?.[lane]?.includes(id));
          if (!job) return <i key={lane} className="queue__free" />;
          return (
            // Another metal in the same place drops in anew.
            <span key={`${lane}${job}`} className="queue__bar">
              <Ring ref={overlay.ref(`working-${lane}`)}>
                <Picture id={JOBS[job].gives} />
              </Ring>
              {flux && (
                <i className="queue__with">
                  <Picture id={FLUXES[flux].good} />
                </i>
              )}
              {lane === queue.length - 1 && undo}
            </span>
          );
        })}
        {shown.map(({ job, n }, i) => (
          <span
            key={`run${i}${job}`}
            className={`queue__bar ${i && i === shown.length - 1 && runs.length > MOST_RUNS ? 'queue__bar--far' : ''}`}
          >
            <span className="round">
              <Picture id={JOBS[job].gives} />
            </span>
            {n > 1 && (
              <b key={n} className="queue__n">
                {n}
              </b>
            )}
            {i === shown.length - 1 && undo}
          </span>
        ))}
      </span>
      <small>
        <b>
          {queue.length} of {size}
        </b>
        {last ? shortTime(queueTime(work)) : 'Tap or hold a card'}
      </small>
    </Button>
  );
}

/** Gems finish everything at once. */
function Rush() {
  const { home, player } = useGame((s) => s.game);
  const gems = useLive(() => home.works.rushPrice);
  const canPay = useLive(() => player.stock.gems >= gems);
  const button = useRef<HTMLButtonElement>(null);
  if (!gems) return null;
  return (
    <Button
      ref={button}
      look="gem"
      cue={null}
      className="quick__rush"
      aria-label={`Finish everything now for ${gems} gems`}
      aria-disabled={!canPay}
      onClick={() => (canPay ? home.works.rush() : tooPoor(button.current, { gems }))}
    >
      Finish
      <span>
        <Picture id="gem" />
        {gems}
      </span>
    </Button>
  );
}

// ---------- The campfire ----------

/** Every tap on wood puts one more piece on the fire. */
function FireMenu({ fire, leaving }: { fire: Vec2; leaving: boolean }) {
  const { hearths } = useGame((s) => s.game.home);
  const hearth = useLive(() => hearths.at(fire));
  const fuels = useLive(() => hearths.fuels);
  const logs = useRef<HTMLSpanElement>(null);
  if (!hearth) return null;
  return (
    <Panel label="Campfire" leaving={leaving} top={<WoodLeft hearth={hearth} ref={logs} />}>
      {fuels.map((good) => (
        <Fuel key={good} good={good} onFull={() => refuse(logs.current)} />
      ))}
    </Panel>
  );
}

const nightsOf = (n: number) => (n === 1 ? 'One more night' : `Lasts ${n} nights`);

/** The logs on the fire, how long they last, and a button for as many as fit. */
function WoodLeft({ hearth, ref }: { hearth: HearthState; ref: Ref<HTMLSpanElement> }) {
  const { hearths } = useGame((s) => s.game.home);
  const wood = useLive(() => hearth.wood);
  const canFill = useLive(() => hearths.canAdd('wood'));
  return (
    <>
      <p>
        <b>Campfire</b>
        <small>{nightsOf(hearths.nights(hearth))}</small>
      </p>
      <span ref={ref} className="logs" role="img" aria-label={`${wood} of ${FIRE.holds} wood on the fire`}>
        {Array.from({ length: FIRE.holds }, (_, i) => (
          <i key={i} className={i < wood ? 'logs__on' : ''} />
        ))}
      </span>
      {canFill && (
        <Button cue={null} className="quick__fill" onClick={() => hearths.fill()}>
          Fill
        </Button>
      )}
    </>
  );
}

function Fuel({ good, onFull }: { good: GoodId; onFull: () => void }) {
  const { home, player } = useGame((s) => s.game);
  const count = useLive(() => player.stock.count(good));
  const isFull = useLive(() => !home.hearths.hasRoom(good));
  const card = useRef<HTMLSpanElement>(null);
  const { name } = GOODS[good];
  const add = () => {
    if (home.hearths.add(good)) return;
    if (isFull) onFull();
    else refuse(card.current);
  };
  return (
    <QuickCard
      label={`Put ${name.toLowerCase()} on the fire, you have ${count}`}
      off={!count || isFull}
      onPick={add}
      onHold={() => home.hearths.add(good)}
    >
      <Picture id={good} />
      <i className="quick-card__count">{count}</i>
      <b>{name}</b>
      <span ref={card} className="quick-card__about">
        {isFull ? 'It is full' : count ? `Add ${FUEL[good]}` : 'You have none'}
      </span>
    </QuickCard>
  );
}

// ---------- What to eat ----------

/** The dishes that the player has with them. A tap eats one. */
function DishesMenu({ leaving }: Props) {
  const { kitchen } = useGame((s) => s.game.home);
  const dishes = useLive(() => kitchen.dishes);
  // The last look stays while the menu leaves, also after the last meal of the day.
  const [shown, setShown] = useState(dishes);
  if (!leaving && dishes.join() !== shown.join()) setShown(dishes);
  return (
    <Panel
      label="Dishes"
      leaving={leaving}
      top={
        <p>
          <b>What will you eat?</b>
          <small>
            <MealsLeft />
          </small>
        </p>
      }
    >
      {shown.map((meal) => (
        <DishCard key={meal} meal={meal} />
      ))}
    </Panel>
  );
}

function DishCard({ meal }: { meal: MealId }) {
  const { home, player } = useGame((s) => s.game);
  const { name, boost, perk } = mealInfo(meal);
  const count = useLive(() => player.stock.count(meal));
  const isWanted = useLive(() => home.kitchen.wanted === meal);
  // What it adds to the meals of today. The same perk twice does nothing more.
  const eaten = useLive(() => player.energy.boost);
  const isNew = useLive(() => !!perk && !player.energy.has(perk));
  const [now, then] = [mealGives(eaten), mealGives(eaten + boost)];
  const [faster, more] = [then.faster - now.faster, then.more - now.more];
  const work = workText(faster, more);
  const also = perk && isNew && PERKS[perk].text;
  return (
    <QuickCard
      label={`Eat ${name.toLowerCase()}, ${[work, also].filter(Boolean).join(', ')}, you have ${count}`}
      className={`quick-card--dish ${isWanted ? 'quick-card--wanted' : ''}`}
      onPick={() => home.kitchen.eat(meal)}
    >
      <Picture id={meal} />
      <i className="quick-card__count">{count}</i>
      <b>{name}</b>
      {faster > 0.001 && <span className="quick-card__about">{percent(faster)} faster</span>}
      {more > 0.001 && <span className="quick-card__about">+{percent(more)} wood and ore</span>}
      {also && <em>{also}</em>}
    </QuickCard>
  );
}

// ---------- The chest ----------

/** First what the player can make room for, then what is full. */
const firstLook = (stock: Stock, has: readonly GoodId[]): GoodId | null =>
  has.find((good) => stock.canUpgrade(good)) ??
  has.find((good) => !stock.room(good) && stock.nextUpgrade(good)) ??
  has[0] ??
  null;

/** More kinds than this take two rows. */
const ONE_ROW = 5;

/** A quick look at what is there, with the button for more room. The backpack has the rest. */
function ChestMenu({ menu, leaving }: Props) {
  const showMenu = useGame((s) => s.showMenu);
  const stock = useLive((g) => g.player.stock);
  const has = GOOD_IDS.filter((good) => stock.stored(good) > 0 || stock.upgrades[good]);
  const [picked, setPicked] = useState(() => firstLook(stock, has));
  const good = picked && has.includes(picked) ? picked : (has[0] ?? null);
  const top = good ? <About good={good} stock={stock} /> : <p>What you gather is kept here</p>;
  return (
    <Panel
      label={pieceInfo(menu.piece!.id).name}
      leaving={leaving}
      top={top}
      double={has.length > ONE_ROW}
      more={{ label: 'Everything in the chest', onOpen: () => showMenu({ tab: 'bag', store: 'chest' }) }}
    >
      {has.map((id) => (
        <QuickCard
          key={id}
          label={`${GOODS[id].name}, ${amount(stock, id)}`}
          className={`quick-card--good ${stock.room(id) ? '' : 'quick-card--full'}`}
          pressed={id === good}
          onPick={() => {
            audio.play('tap');
            haptic('light');
            setPicked(id);
          }}
        >
          <Picture id={id} />
          <b>{stock.stored(id)}</b>
          {!isLight(id) && (
            <span className="bar">
              <i style={{ width: `${(stock.stored(id) / stock.limit(id)) * 100}%` }} />
            </span>
          )}
          {stock.canUpgrade(id) && <Icon name="up" className="slot__better" />}
        </QuickCard>
      ))}
      {stock.seeds > 0 && (
        <div className="quick-card quick-card--good">
          <Picture id="seed" label="Tree seeds" />
          <b>{stock.seeds}</b>
        </div>
      )}
    </Panel>
  );
}
const amount = (stock: Stock, good: GoodId) =>
  isLight(good) ? `${stock.stored(good)}` : `${stock.stored(good)} of ${stock.limit(good)}`;

function About({ good, stock }: { good: GoodId; stock: Stock }) {
  const { home } = useGame((s) => s.game);
  const button = useRef<HTMLButtonElement>(null);
  const next = stock.nextUpgrade(good);
  const canGrow = stock.canUpgrade(good);
  const canEat = useLive(() => isMeal(good) && home.kitchen.canEat(good));
  return (
    <>
      <p>
        <b>{GOODS[good].name}</b>
        {!isLight(good) && (
          <small>{stock.room(good) ? `Room for ${stock.room(good)} more` : 'Storage full'}</small>
        )}
      </p>
      {next && (
        <Button
          ref={button}
          cue={null}
          className="quick__grow"
          aria-disabled={!canGrow}
          onClick={() => (canGrow ? home.expand(good) : tooPoor(button.current, next))}
        >
          Room for {next.limit}
          <Cost goods={next.cost} gems={next.gems} />
        </Button>
      )}
      {isMeal(good) && canEat && (
        <Button cue={null} className="quick__grow" onClick={() => home.kitchen.eat(good)}>
          Eat
        </Button>
      )}
    </>
  );
}

// ---------- A cow ----------

/** Milk or a new home. Its meat takes a hunt. Nothing happens to the cow before the player picks one. */
function CowMenu({ menu, leaving }: Props) {
  const { home, player } = useGame((s) => s.game);
  const cow = menu.cow!;
  const isMilked = useLive(() => cow.milked);
  const count = useLive(() => player.stock.count(COW.milk));
  const about = useRef<HTMLSpanElement>(null);
  return (
    <Panel
      label="Cow"
      leaving={leaving}
      top={
        <p>
          <b>Cow</b>
          <small>
            {isMilked ? 'It has milk again tomorrow' : 'It has milk for you'}. Beef and hide take a hunt
          </small>
        </p>
      }
    >
      <QuickCard
        label={isMilked ? 'Milk it, not before tomorrow' : `Milk it, you have ${count} milk`}
        off={isMilked}
        onPick={() => !home.herds.milk(cow) && refuse(about.current)}
      >
        <Picture id="milk" />
        <i className="quick-card__count">{count}</i>
        <b>Milk</b>
        <span ref={about} className="quick-card__about">
          {isMilked ? 'Tomorrow' : 'Gives 1 milk'}
        </span>
      </QuickCard>
      <LassoCard cow={cow} />
    </Panel>
  );
}

const STAYS = {
  noHome: 'Needs a cow shed',
  far: 'No shed on this island',
  full: 'Your pen is full',
} as const;
/** A rope, to lead the cow to its new home. Or this says what that takes. */
function LassoCard({ cow }: { cow: Cow }) {
  const { home } = useGame((s) => s.game);
  const { livestock, catching } = home;
  const why = useLive(() => livestock.whyStays('cow', cow.body.position));
  const lock = useLive(() => home.lockOn('cowshed'));
  const isWanted = useLive(() => {
    const { step } = home.guide.next();
    return step?.do === 'catch' && step.who === 'cow';
  });
  const about = useRef<HTMLSpanElement>(null);
  return (
    <QuickCard
      label={why ? `Lasso. ${STAYS[why]}` : 'Throw a lasso, and lead it to your cow shed'}
      className={isWanted && !why ? 'quick-card--wanted' : ''}
      off={!!why}
      onPick={() => !catching.throwAt(cow) && refuse(about.current)}
    >
      <Picture id="lasso" />
      <b>Lasso</b>
      <span ref={about} className="quick-card__about">
        {!why
          ? 'Lead it home'
          : why === 'noHome' && lock
            ? `At farming ${pieceInfo('cowshed').needs!.level}`
            : STAYS[why]}
      </span>
    </QuickCard>
  );
}

// ---------- A helper ----------

/** Three errands to choose from. Or what they brought, for the player to take. */
function HelperMenu({ menu, leaving }: Props) {
  const helper = menu.helper!;
  const haul = useLive(() => helper.haul);
  const choices = useLive(() => helper.choices);
  // Once something is picked, the menu still has to leave the screen.
  const [shown] = useState(() => ({ haul, choices }));
  const goods = haul ?? (choices.length ? null : shown.haul);
  return (
    <Panel
      label={helper.name}
      leaving={leaving}
      top={
        <p>
          <b>{goods ? 'Look what I found!' : 'What shall I fetch?'}</b>
          <small>
            {goods
              ? helper.tired
                ? `After this ${helper.name} sleeps until tomorrow`
                : 'And then I can go again'
              : `${helper.name} is back in ${duration(Math.round(helper.takes / 10) * 10)}`}
          </small>
        </p>
      }
    >
      {goods ? (
        <QuickCard
          label={`Take ${listOf(goods)}`}
          className="quick-card--errand quick-card--haul"
          onPick={() => helper.give()}
        >
          <Haul goods={goods} />
          <span className="errand__take">Take it</span>
        </QuickCard>
      ) : (
        (choices.length ? choices : shown.choices).map(({ way, goods: haulOf }) => (
          <QuickCard
            key={way}
            label={`${WAYS[way].name}: ${listOf(haulOf)}`}
            className="quick-card--errand"
            onPick={() => helper.send(way)}
          >
            <b>{WAYS[way].name}</b>
            <Haul goods={haulOf} />
          </QuickCard>
        ))
      )}
    </Panel>
  );
}
/** Every kind with its picture, its number and its name. */
function Haul({ goods }: { goods: Goods }) {
  return (
    <span className="errand__goods">
      {entries(goods).map(([good, n]) => (
        <span key={good} className="errand__good">
          <Picture id={good} />
          <i>{n}</i>
          <small>{GOODS[good].name}</small>
        </span>
      ))}
    </span>
  );
}

// ---------- A home for animals ----------

/** Look after everybody with one tap, and fill the trough with what grows on the fields. */
function BarnMenu({ menu, leaving }: Props) {
  const { home } = useGame((s) => s.game);
  const { livestock } = home;
  const barn = menu.piece as Barn;
  const who = whoIn(barn);
  const { name, herd } = livestockInfo(who);
  const feeds = useLive(() => livestock.feeds);
  const wanted = useLive(() => {
    const { step } = home.guide.next();
    return step?.do === 'feed' && step.who === who;
  });
  const trough = useRef<HTMLSpanElement>(null);
  const openSheet = useGame((s) => s.openSheet);
  const animals = useLive(() => barn.barn.animals);
  const count = useLive(() => animals.length);
  return (
    <Panel
      label={pieceInfo(barn.id).name}
      leaving={leaving}
      top={<Trough barn={barn} isWanted={wanted} ref={trough} />}
    >
      {count > 0 && <LookAfter barn={barn} />}
      <PenCard barn={barn} />
      {who === 'hen' && count > 0 && <EggCard barn={barn} />}
      <KeeperCard barn={barn} />
      {feeds.map((crop) => (
        <Feed key={crop} crop={crop} barn={barn} onFull={() => refuse(trough.current)} />
      ))}
      <QuickCard label={`Your ${herd.toLowerCase()}, ${count}`} onPick={() => openSheet('animals')}>
        <Picture id={animalPicture(who, animals[0]?.coat)} />
        <i className="quick-card__count">{count}</i>
        <b>{herd}</b>
        <span className="quick-card__about">{count ? 'Who is who' : `No ${name.toLowerCase()} yet`}</span>
      </QuickCard>
    </Panel>
  );
}

/** How many have room, and the way to change that. */
function PenCard({ barn }: { barn: Barn }) {
  const { pens } = useGame((s) => s.game.home);
  const { n, room, isFull, canExtend } = useLive(() => pens.roomOf(barn));
  return (
    <QuickCard label={`Change the pen. ${n} of ${room} live here`} onPick={() => pens.open(barn)}>
      <Picture id="pen" />
      <i className={`quick-card__count ${n > room ? 'short' : ''}`}>
        {n}/{room}
      </i>
      <b>Pen</b>
      <span className="quick-card__about">{isFull && canExtend ? 'Make it bigger' : 'Change it'}</span>
    </QuickCard>
  );
}

/** Whether somebody takes the eggs, or they stay until chicks come out. */
function EggCard({ barn }: { barn: Barn }) {
  const { livestock } = useGame((s) => s.game.home);
  const isOn = useLive(() => !!barn.barn.hatch);
  const isFull = useLive(() => isOn && !livestock.keepsEggs(barn));
  return (
    <QuickCard
      label={isOn ? 'The eggs stay and hatch. Take them again' : 'Leave the eggs, so that they hatch'}
      pressed={isOn}
      onPick={() => livestock.letHatch(barn, !isOn)}
    >
      <Picture id="hen" />
      <b>{isOn ? 'Hatching' : 'Let hatch'}</b>
      <span className="quick-card__about">
        {isFull ? 'No room for chicks' : isOn ? 'Nobody takes eggs' : 'Leave the eggs'}
      </span>
    </QuickCard>
  );
}

/** Who looks after them while the player does something else. */
function KeeperCard({ barn }: { barn: Barn }) {
  const { home } = useGame((s) => s.game);
  const { keepers } = home.livestock;
  const openSheet = useGame((s) => s.openSheet);
  const id = useLive(() => keepers.at(barn));
  const why = useLive(() => id && keepers.whyNot(barn));
  const isAway = useLive(() => !!id && !keepers.isAtWork(id));
  const isWanted = useLive(() => home.guide.next().step?.do === 'keeper');
  return (
    <QuickCard
      label={id ? `${nameOf(id)} looks after them${why ? `. ${STUCK[why]}` : ''}` : 'Choose a keeper'}
      className={`quick-card--keeper ${isWanted ? 'quick-card--wanted' : ''}`}
      onPick={() => openSheet('keeper')}
    >
      <Picture id={id ?? 'basket'} />
      {why && <i className="quick-card__count short">!</i>}
      <b>{id ? nameOf(id) : 'Keeper'}</b>
      <span className="quick-card__about">
        {isAway ? 'Builds first' : why ? STUCK[why] : id ? 'Cares for them' : 'Choose one'}
      </span>
    </QuickCard>
  );
}

/** How the first one comes. */
const WILD_WORDS = {
  hen: 'Catch a wild hen and bring it here',
  sheep: 'Herd wild sheep through the gate',
  cow: 'Lead a wild cow here on a rope',
} as const satisfies Record<LivestockId, string>;

interface TroughProps {
  barn: Barn;
  isWanted: boolean;
  ref: Ref<HTMLSpanElement>;
}
/** What is in the trough, how long it lasts, and a button for as much as fits. */
function Trough({ barn, isWanted, ref }: TroughProps) {
  const { home, player } = useGame((s) => s.game);
  const { livestock } = home;
  useSeconds();
  const who = whoIn(barn);
  const { trough, eats } = livestockInfo(who);
  const feed = useLive(() => barn.barn.feed);
  const canFill = useLive(
    () => barn.barn.feed < trough - 1 && livestock.feeds.some((crop) => player.stock.count(crop) > 0),
  );
  const lasts = livestock.lasts(barn);
  const isHungry = livestock.isHungry(barn);
  const words = !barn.barn.animals.length
    ? WILD_WORDS[who]
    : feed < eats
      ? isHungry
        ? 'The trough is empty'
        : 'Everybody has eaten'
      : `Food for ${shortTime(lasts)}`;
  return (
    <>
      <p>
        <b>{pieceInfo(barn.id).name}</b>
        <small>{words}</small>
      </p>
      <span
        ref={ref}
        className={`bar trough ${isHungry ? 'trough--empty' : ''}`}
        role="img"
        aria-label={`The trough holds ${Math.round(feed)} of ${trough}`}
      >
        <i style={{ width: `${(feed / trough) * 100}%` }} />
      </span>
      {canFill && (
        <Button
          cue={null}
          className={`quick__fill ${isWanted ? 'quick__fill--wanted' : ''}`}
          onClick={() => livestock.fill()}
        >
          Fill
        </Button>
      )}
    </>
  );
}

/** The hero goes around: takes what they have, and pets everybody. */
function LookAfter({ barn }: { barn: Barn }) {
  const { home } = useGame((s) => s.game);
  const { livestock } = home;
  const { gives } = livestockInfo(whoIn(barn));
  const pets = useLive(() => livestock.chores(barn).pets);
  const goods = useLive(() => livestock.chores(barn).goods);
  const isWanted = useLive(() => {
    const { step } = home.guide.next();
    return step?.do === 'tend' && step.who === whoIn(barn);
  });
  const about = useRef<HTMLSpanElement>(null);
  const isDone = !pets && !goods;
  return (
    <QuickCard
      label={
        isDone
          ? 'Everybody is happy'
          : `Look after all${goods ? `, ${goods} ${GOODS[gives].name.toLowerCase()} ready` : ''}`
      }
      className={isWanted && goods ? 'quick-card--wanted' : ''}
      off={isDone}
      onPick={() => {
        if (livestock.lookAfter(barn)) {
          audio.play('tap');
          haptic('light');
        } else refuse(about.current);
      }}
    >
      <Picture id={goods ? gives : 'heart'} />
      {goods > 0 && <i className="quick-card__count">{goods}</i>}
      <b>Look after</b>
      <span ref={about} className="quick-card__about">
        {isDone ? 'All happy' : goods ? 'Take it' : 'Pet them'}
      </span>
    </QuickCard>
  );
}

function Feed({ crop, barn, onFull }: { crop: FeedId; barn: Barn; onFull: () => void }) {
  const { home, player } = useGame((s) => s.game);
  const who = whoIn(barn);
  const count = useLive(() => player.stock.count(crop));
  const isFull = useLive(() => barn.barn.feed >= livestockInfo(who).trough);
  const about = useRef<HTMLSpanElement>(null);
  const { name } = GOODS[crop];
  const isLoved = livestockInfo(who).loves === crop;
  const add = () => {
    if (home.livestock.add(crop)) return;
    if (isFull) onFull();
    else refuse(about.current);
  };
  return (
    <QuickCard
      label={`Put ${name.toLowerCase()} in the trough, you have ${count}${isLoved ? '. It is what they like best' : ''}`}
      off={!count || isFull}
      onPick={add}
      onHold={() => home.livestock.add(crop)}
    >
      <Picture id={crop} />
      <i className={`quick-card__count ${count ? '' : 'short'}`}>{count}</i>
      <b>{name}</b>
      <span ref={about} className={`quick-card__about ${isLoved ? 'quick-card__loved' : ''}`}>
        {isLoved && <Icon name="heart" />}
        {isFull ? 'It is full' : isLoved ? 'Makes happy' : `Feeds ${FEED[crop]}`}
      </span>
    </QuickCard>
  );
}

// ---------- The field ----------

/** What to sow. The hero only sows what is picked on this visit, and a second tap on it stops that. */
function FieldMenu({ leaving }: Props) {
  const { home } = useGame((s) => s.game);
  const { fields } = home;
  const choices = useLive(() => fields.choices);
  const wanted = useLive(() => {
    const { step } = home.guide.next();
    return step?.do === 'sow' ? step.crop : null;
  });
  return (
    <Panel
      label="Field"
      leaving={leaving}
      top={
        <>
          <FieldNews />
          <Purposes />
        </>
      }
    >
      {choices.map((crop) => (
        <Seeds key={crop} crop={crop} isWanted={crop === wanted} />
      ))}
    </Panel>
  );
}

/** How the field around the hero does, and the water that is left. */
function FieldNews() {
  const { fields } = useGame((s) => s.game.home);
  useLive(() => fields.version);
  const seconds = useSeconds();
  const { beds, can, canHolds, isThirsty, asksForCrop: asks } = fields;
  const growing = beds.filter(({ soil }) => soil.crop && soil.left > 0);
  const ripe = beds.filter(({ soil }) => isRipe(soil)).length;
  const next = Math.min(...growing.map(({ soil }) => soil.left));
  const first = growing.find(({ soil }) => soil.left === next);
  return (
    <>
      <p data-second={seconds}>
        <b>
          {beds.length} of {fields.mostBeds} beds
        </b>
        <small>
          {asks
            ? 'Pick what to sow'
            : ripe
              ? `${ripe} ready to harvest`
              : isThirsty && !can
                ? 'Can empty. Fill it at the water'
                : first
                  ? `${GOODS[first.soil.crop!].name} in ${shortTime(next)}${first.soil.wet ? ', watered' : ''}`
                  : 'Nothing grows here'}
        </small>
      </p>
      <Button
        look="plain"
        className={`can ${can ? '' : 'can--empty'}`}
        aria-label={`Watering can, water for ${can} of ${canHolds} beds`}
        onClick={() =>
          say(
            can ? `Water for ${can} of ${canHolds} beds` : 'The watering can is empty',
            `${CAN_FILLS}. ${WATER_HELPS}`,
            {
              picture: 'can',
            },
          )
        }
      >
        <Ring part={canHolds ? can / canHolds : 0}>
          <Picture id="can" />
        </Ring>
        {can}
      </Button>
    </>
  );
}
/** One seed for crops, or one crop for more seeds. */
function Purposes() {
  const { fields } = useGame((s) => s.game.home);
  const crop = useLive(() => fields.crop);
  const forSeeds = useLive(() => fields.forSeeds);
  return (
    <div className="purposes">
      {[false, true].map((seeds) => {
        const n = seeds ? HARVEST.seeds : HARVEST.crops;
        const [from, to] = seeds ? [crop, crop && seedOf(crop)] : [crop && seedOf(crop), crop];
        const name = crop ? GOODS[crop].name.toLowerCase() : 'a crop';
        return (
          <Button
            key={`${seeds}`}
            look="plain"
            cue={null}
            aria-pressed={seeds === forSeeds}
            aria-label={seeds ? `Plant ${name} for ${n} seeds` : `Sow a seed for ${n} crops`}
            onClick={() => fields.choose(crop, seeds)}
          >
            {from && to ? (
              <>
                1<Picture id={from} />
                <Icon name="arrow" />
                {n}
                <Picture id={to} />
              </>
            ) : seeds ? (
              'For seeds'
            ) : (
              'For crops'
            )}
          </Button>
        );
      })}
    </div>
  );
}
/** Runs again every second, for a clock. */
function useSeconds(): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return seconds;
}

function Seeds({ crop, isWanted }: { crop: CropId; isWanted: boolean }) {
  const { home, player } = useGame((s) => s.game);
  const { fields } = home;
  const knows = useLive(() => fields.knows(crop));
  const isPicked = useLive(() => fields.crop === crop);
  const what = useLive(() => sownFor(crop, fields.forSeeds));
  const count = useLive(() => player.stock.count(what));
  const card = useRef<HTMLSpanElement>(null);
  const { name } = GOODS[crop];
  const { level, seconds } = cropInfo(crop);
  return (
    <QuickCard
      label={
        knows
          ? `Sow ${name.toLowerCase()}, you have ${count}${what === crop ? '' : ' seeds'}`
          : `${name}, opens at farming level ${level}`
      }
      className={`quick-card--crop ${isWanted && !isPicked ? 'quick-card--wanted' : ''}`}
      pressed={isPicked}
      off={!knows}
      onPick={() => {
        if (!fields.choose(isPicked ? null : crop)) refuse(card.current);
      }}
    >
      <Picture id={what} />
      {knows && <i className={`quick-card__count ${count ? '' : 'short'}`}>{count}</i>}
      <b>{name}</b>
      <span ref={card} className="quick-card__about">
        {knows ? shortTime(seconds) : <Lock skill="farming" level={level} />}
      </span>
    </QuickCard>
  );
}
