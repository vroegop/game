import { type Ref, useEffect, useRef, useState } from 'react';
import { useLive } from '../../app/live';
import { overlay } from '../../app/overlay';
import { useGame } from '../../app/store';
import {
  cropInfo,
  FIRE,
  FUEL,
  GOOD_IDS,
  GOODS,
  HARVEST,
  isLight,
  isMeal,
  pieceInfo,
  seedOf,
  SMELT,
  type CropId,
  type GoodId,
  type OreId,
} from '../../core/data';
import type { HearthState } from '../../core/home/hearths';
import type { QuickMenu as Menu } from '../../core/home/home';
import type { Piece } from '../../core/home/pieces';
import type { Vec2 } from '../../core/math';
import { isFilled, lanesOf, queueOf } from '../../core/rules/furnace';
import type { Stock } from '../../core/rules/stock';
import { isRipe, sownFor } from '../../core/rules/fields';
import { audio } from '../../platform/audio';
import { haptic } from '../../platform/haptics';
import { shortTime } from '../../ui/time';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { motion, useLinger } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Lock } from '../../ui/Lock';
import { Picture } from '../../ui/Picture';
import { QuickCard, QuickMenu } from '../../ui/QuickMenu';
import { Ring } from '../../ui/Ring';

/** As long as the way out in CSS. */
const LEAVE_MS = 160;

interface Props {
  piece: Piece;
  leaving: boolean;
}
const menus = { furnace: FurnaceMenu, chest: ChestMenu, field: FieldMenu } satisfies Record<
  Exclude<Menu['id'], 'campfire'>,
  unknown
>;

/** The menu of what the hero stands at. It opens and closes by itself. */
export function StationMenu() {
  const menu = useLive((g) => g.home.menu);
  const { shown, leaving } = useLinger(menu, LEAVE_MS);
  if (!shown) return null;
  if (shown.id === 'campfire') return <FireMenu fire={shown.at} leaving={leaving} />;
  const Content = menus[shown.id];
  // The hero goes from bed to bed, and the menu stays.
  return (
    <Content key={shown.id === 'field' ? shown.id : shown.piece.key} piece={shown.piece} leaving={leaving} />
  );
}

/** Says no, without words: the thing that is in the way shakes. */
function refuse(element?: Element | null): void {
  motion.shake(element);
  audio.play('no');
  haptic('medium');
}

// ---------- The furnace ----------

/** Every tap on a metal puts one more bar in the queue. */
function FurnaceMenu({ piece, leaving }: Props) {
  const { home } = useGame((s) => s.game);
  const ores = useLive(() => home.knownOres);
  const isFull = useLive(() => isFilled(piece.furnace!));
  const wanted = useLive(() => {
    const { step } = home.guide.next();
    return step?.do === 'smelt' ? step.bar : null;
  });
  const queue = useRef<HTMLButtonElement>(null);
  const top = (
    <>
      <Queue piece={piece} ref={queue} />
      <Rush />
    </>
  );
  return (
    <QuickMenu label={pieceInfo(piece.id).name} leaving={leaving} top={top}>
      {ores.map((ore) => (
        <Metal
          key={ore}
          ore={ore}
          isFull={isFull}
          isWanted={SMELT[ore].gives === wanted}
          onFull={() => refuse(queue.current)}
        />
      ))}
    </QuickMenu>
  );
}

interface MetalProps {
  ore: OreId;
  isFull: boolean;
  /** The quest asks for it. */
  isWanted: boolean;
  onFull: () => void;
}
function Metal({ ore, isFull, isWanted, onFull }: MetalProps) {
  const { home, player } = useGame((s) => s.game);
  const { gives, needs } = SMELT[ore];
  const canPay = useLive(() => player.stock.has(needs));
  const count = useLive(() => player.stock.count(gives));
  const price = useRef<HTMLSpanElement>(null);
  const { name } = GOODS[gives];
  const add = () => {
    if (home.smelt(ore)) return;
    if (canPay) onFull();
    else refuse(price.current);
  };
  return (
    <QuickCard
      label={`Add a ${name.toLowerCase()}, you have ${count}`}
      className={isWanted && canPay ? 'quick-card--wanted' : ''}
      off={!canPay || isFull}
      onPick={add}
    >
      <Picture id={gives} />
      <i className="quick-card__count">{count}</i>
      <b>{name}</b>
      <span ref={price}>
        <Cost goods={needs} />
      </span>
    </QuickCard>
  );
}

/** What melts and what waits. A tap takes the last one out again, for a tap too many. */
function Queue({ piece, ref }: { piece: Piece; ref: Ref<HTMLButtonElement> }) {
  const { home } = useGame((s) => s.game);
  const furnace = piece.furnace!;
  const { queue } = furnace;
  const last = queue.at(-1);
  const lanes = lanesOf(furnace);
  const size = queueOf(furnace);
  const label = last
    ? `${queue.length} of ${size} in the furnace. Take back the last ${GOODS[SMELT[last].gives].name.toLowerCase()}`
    : 'The furnace is empty';
  return (
    <Button
      ref={ref}
      look="plain"
      cue={null}
      className={`queue ${lanes > 1 ? 'queue--twin' : ''}`}
      aria-label={label}
      aria-disabled={!last}
      onClick={() => home.unsmelt()}
    >
      {Array.from({ length: size }, (_, i) => {
        const ore = queue[i];
        if (!ore) return <i key={i} className="queue__free" />;
        return (
          // Another metal in the same place drops in anew.
          <span key={`${i}${ore}`} className="queue__bar">
            {i < lanes ? (
              <Ring ref={overlay.ref(`melting-${i}`)}>
                <Picture id={SMELT[ore].gives} />
              </Ring>
            ) : (
              <span className="round">
                <Picture id={SMELT[ore].gives} />
              </span>
            )}
            {i === queue.length - 1 && (
              <i className="queue__undo">
                <Icon name="close" />
              </i>
            )}
          </span>
        );
      })}
    </Button>
  );
}

/** Gems finish everything at once. */
function Rush() {
  const { home, player } = useGame((s) => s.game);
  const gems = useLive(() => home.rushPrice);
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
      onClick={() => (canPay ? home.rushFurnace() : refuse(button.current))}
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
  const { home } = useGame((s) => s.game);
  const { hearths, kitchen, night } = home;
  const hearth = useLive(() => hearths.at(fire));
  const fuels = useLive(() => hearths.fuels);
  const hasFood = useLive(() => kitchen.hasFood);
  const canRest = useLive(() => night.canRest);
  const logs = useRef<HTMLSpanElement>(null);
  const top = hearth ? (
    <WoodLeft hearth={hearth} ref={logs} />
  ) : (
    <p>
      <b>Campfire</b>
      <small>Burns by itself until you live here</small>
    </p>
  );
  return (
    <QuickMenu label="Campfire" leaving={leaving} top={top}>
      {hearth && fuels.map((good) => <Fuel key={good} good={good} onFull={() => refuse(logs.current)} />)}
      {hasFood && (
        <QuickCard
          label="Cook"
          onPick={() => {
            audio.play('open');
            home.events.emit('kitchenOpened', undefined);
          }}
        >
          <Picture id="grilled" />
          <b>Cook</b>
          <span className="quick-card__about">A meal</span>
        </QuickCard>
      )}
      {canRest && (
        <QuickCard label="Rest by the fire" onPick={() => night.restByFire()}>
          <Picture id="campfire" />
          <b>Rest</b>
          <span className="quick-card__about">Half a day</span>
        </QuickCard>
      )}
    </QuickMenu>
  );
}

const nightsOf = (n: number) => (n === 1 ? 'One more night' : `Lasts ${n} nights`);

/** The logs on the fire, how long they last, and a button for as many as fit. */
function WoodLeft({ hearth, ref }: { hearth: HearthState; ref: Ref<HTMLSpanElement> }) {
  const { hearths } = useGame((s) => s.game.home);
  const wood = useLive(() => hearth.wood);
  const canFill = useLive(() => hearths.fuels.some((good) => hearths.canAdd(good)));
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

// ---------- The chest ----------

/** First what the player can make room for, then what is full. */
const firstLook = (stock: Stock, has: readonly GoodId[]): GoodId | null =>
  has.find((good) => stock.canUpgrade(good)) ??
  has.find((good) => !stock.room(good) && stock.nextUpgrade(good)) ??
  has[0] ??
  null;

/** A quick look at what is there, with the button for more room. The backpack has the rest. */
function ChestMenu({ piece, leaving }: Props) {
  const stock = useLive((g) => g.player.stock);
  const has = GOOD_IDS.filter((good) => stock.stored(good) > 0 || stock.upgrades[good]);
  const [picked, setPicked] = useState(() => firstLook(stock, has));
  const good = picked && has.includes(picked) ? picked : (has[0] ?? null);
  const top = good ? <About good={good} stock={stock} /> : <p>What you gather is kept here</p>;
  return (
    <QuickMenu label={pieceInfo(piece.id).name} leaving={leaving} top={top}>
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
          {stock.canUpgrade(id) && <i className="dot" />}
        </QuickCard>
      ))}
      {stock.seeds > 0 && (
        <div className="quick-card quick-card--good">
          <Picture id="seed" label="Tree seeds" />
          <b>{stock.seeds}</b>
        </div>
      )}
    </QuickMenu>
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
          onClick={() => (canGrow ? home.expand(good) : refuse(button.current))}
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

// ---------- The field ----------

/** What to sow. The hero goes on by themselves, and a tap also changes what was sown a moment ago. */
function FieldMenu({ leaving }: Props) {
  const { home } = useGame((s) => s.game);
  const { fields } = home;
  const choices = useLive(() => fields.choices);
  const wanted = useLive(() => {
    const { step } = home.guide.next();
    return step?.do === 'sow' ? step.crop : null;
  });
  return (
    <QuickMenu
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
    </QuickMenu>
  );
}

/** How the field around the hero does, and the water that is left. */
function FieldNews() {
  const { fields } = useGame((s) => s.game.home);
  useLive(() => fields.version);
  const seconds = useSeconds();
  const { beds, can, canHolds } = fields;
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
          {ripe
            ? `${ripe} ready to harvest`
            : first
              ? `${GOODS[first.soil.crop!].name} in ${shortTime(next)}`
              : 'Choose what to sow'}
        </small>
      </p>
      <span className={`can ${can ? '' : 'can--empty'}`} aria-label={`Water for ${can} beds`}>
        <Ring part={canHolds ? can / canHolds : 0}>
          <Picture id="can" />
        </Ring>
        {can}
      </span>
    </>
  );
}
/** One seed for crops, or one crop for more seeds. */
function Purposes() {
  const { fields } = useGame((s) => s.game.home);
  const crop = useLive(() => fields.crop);
  const forSeeds = useLive(() => fields.forSeeds);
  const { name } = GOODS[crop];
  return (
    <div className="purposes">
      {[false, true].map((seeds) => {
        const n = seeds ? HARVEST.seeds : HARVEST.crops;
        const [from, to] = seeds ? [crop, seedOf(crop)] : [seedOf(crop), crop];
        return (
          <Button
            key={to}
            look="plain"
            cue={null}
            aria-pressed={seeds === forSeeds}
            aria-label={seeds ? `Plant ${name.toLowerCase()} for ${n} seeds` : `Sow a seed for ${n} crops`}
            onClick={() => fields.choose(crop, seeds)}
          >
            1<Picture id={from} />
            <Icon name="arrow" />
            {n}
            <Picture id={to} />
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
        if (!fields.choose(crop)) refuse(card.current);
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
