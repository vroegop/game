import { useState } from 'react';
import { useLive } from '../../app/live';
import { say } from '../../app/messages';
import { captainName } from '../../app/names';
import { useGame } from '../../app/store';
import {
  cardOf,
  pageOf,
  PART_IDS,
  PARTS,
  pieceInfo,
  roleOf,
  STYLES,
  TROPHIES,
  type PieceId,
} from '../../core/data';
import { audio } from '../../platform/audio';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { useLinger } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { PriceButton } from '../../ui/PriceButton';
import { Catalog } from './Catalog';
import { PiecePicture, Price, useCardName } from './PieceCard';

/** As long as the way out of a sheet in CSS. */
const LEAVE_MS = 260;

/**
 * Build mode. The piece in hand with a few others in reach of the thumb, so that the world stays in view.
 * Everything else is one tap away in the catalog. Dragging happens on the rest of the screen.
 */
export function BuilderPanel() {
  const builder = useLive((g) => g.home.builder);
  const { active, moving } = builder;
  const catalog = useGame((s) => s.catalog);
  const { shown, leaving } = useLinger(active ? catalog : null, LEAVE_MS);
  return (
    <>
      <div className={`builder ${active ? 'builder--open' : ''}`} inert={!active || catalog !== null}>
        {active && !moving && <Tip />}
        <Controls />
        <div className="palette">
          <InHand />
          {moving ? <Changes /> : <Quick />}
        </div>
      </div>
      {shown && <Catalog page={shown} leaving={leaving} />}
    </>
  );
}

/** Once per visit is enough. */
let tipShown = false;
/** Nothing else tells that a finger can pick up what stands there. */
function Tip() {
  const built = useLive((g) => g.home.pieces.list.length > 2);
  const [show] = useState(() => !tipShown && built);
  if (!show) return null;
  return (
    <p className="builder__tip" onAnimationEnd={() => (tipShown = true)}>
      Tap something you built to change it
    </p>
  );
}

function Controls() {
  const builder = useLive((g) => g.home.builder);
  const { moving, id, kind, canTakeBack, canTurn, canPlace, problem, shortage } = builder;
  // A tap names what is missing, unless the place is wrong.
  const { cost } = useLive((g) => g.home.saleOf(id));
  const price = problem || !shortage ? {} : { goods: cost };
  const label =
    problem ||
    shortage ||
    (moving ? 'Done' : kind === 'seed' ? 'Plant' : id === 'house' ? 'Build here' : 'Place');
  return (
    <div className="builder__controls">
      <Button
        look="cream"
        cue="back"
        aria-label={moving ? 'Put it back' : 'Stop building'}
        onClick={() => (moving ? builder.cancel() : builder.close())}
      >
        <Icon name="close" />
      </Button>
      {canTakeBack && !moving && (
        <Button look="cream" aria-label="Take back" onClick={takeBack}>
          <Icon name="trash" />
        </Button>
      )}
      {canTurn && (
        <Button look="cream" aria-label="Turn" onClick={() => builder.rotate()}>
          <Icon name="turn" />
        </Button>
      )}
      <PriceButton
        cue="snap"
        className="builder__confirm"
        price={price}
        disabled={!canPlace}
        onClick={() => builder.confirm()}
      >
        {canPlace && <Icon name="check" />}
        {label}
      </PriceButton>
    </div>
  );
}

function takeBack(): void {
  const problem = useGame.getState().game.home.builder.takeBack();
  if (!problem) return;
  audio.play('no');
  say(problem, '', { bad: true });
}

/** More styles than this take the place of the large picture, so that nobody has to scroll. */
const BESIDE_PLATE = 6;
/** The piece in hand: what it is, what it takes, and what it does or in which styles it comes. */
function InHand() {
  const builder = useLive((g) => g.home.builder);
  const { id, moving, menu } = builder;
  const styles = useLive(() => (moving ? [] : menu.stylesOf(id)));
  const note = useNote();
  const saleName = useCardName(id);
  // What stands there already is just a furnace.
  const name = moving && id === 'furnace' ? pieceInfo(id).name : saleName;
  const { kind, cost } = pieceInfo(id);
  const inRows = kind === 'edge' || kind === 'floor' || id === 'field';
  const enough = inRows && !moving ? menu.enoughFor(id) : 0;
  return (
    <div className={`in-hand ${styles.length > BESIDE_PLATE ? 'in-hand--many' : ''}`}>
      <span className="in-hand__plate" key={id}>
        <PiecePicture id={id} />
      </span>
      <div className="in-hand__about">
        <p className="in-hand__name">
          <b>{name}</b>
          {!moving && <Price id={id} />}
          {enough > 0 && <small>{id === 'field' ? `${enough} more` : `Enough for ${enough}`}</small>}
          {moving && Object.keys(cost).length > 0 && <Cost goods={cost} later />}
        </p>
        {styles.length ? <Styles ids={styles} chosen={id} /> : <p className="in-hand__note">{note}</p>}
      </div>
    </div>
  );
}

function Styles({ ids, chosen }: { ids: readonly PieceId[]; chosen: PieceId }) {
  const { builder, lockOn } = useLive(({ home }) => ({
    builder: home.builder,
    lockOn: (id: PieceId) => home.lockOn(id),
  }));
  return (
    <div
      className="styles"
      role="radiogroup"
      aria-label={
        pieceInfo(chosen).masterOf
          ? 'Banner of'
          : pieceInfo(chosen).kind === 'seed'
            ? 'Kind of tree'
            : 'Made of'
      }
    >
      {ids.map((id) => {
        const lock = lockOn(id);
        const { name, style } = pieceInfo(id);
        return (
          <Button
            key={id}
            look="plain"
            role="radio"
            className={`style ${lock ? 'style--locked' : ''}`}
            aria-checked={id === chosen}
            aria-label={`${name}${style ? `, ${STYLES[style].toLowerCase()}` : ''}${lock && `. ${lock}`}`}
            onClick={() => builder.choose(id)}
          >
            <Picture id={id} />
            {lock && <Icon name="lock" />}
          </Button>
        );
      })}
    </div>
  );
}

/** What to know about the piece in hand, where it is now. */
function useNote(): string {
  return useLive(({ home, player }) => {
    const { id, moving, helperBed, spot } = home.builder;
    if (helperBed) {
      const { name, trees } = helperBed;
      if (!trees) return `No trees here for ${name} to gather beneath`;
      return `${name} would gather beneath ${trees} ${trees === 1 ? 'tree' : 'trees'} here`;
    }
    if (moving) return 'Drag it somewhere else, or turn it';
    const { comfort, cost } = pieceInfo(id);
    if (comfort || TROPHIES.includes(id)) {
      const more = home.night.comfortAt(id, spot);
      if (more === 'outside') return 'Gives comfort inside your own house';
      if (more === 'double') return 'Your house has one. Another kind gives more comfort';
      return `Makes your house more cosy: +${more} comfort`;
    }
    // Who has the rare parts that the player is short of.
    const part = PART_IDS.find((p) => PARTS[p].builds === id);
    if (part && player.stock.count(part) < cost[part]!)
      return `${captainName(PARTS[part].from)} drops ${PARTS[part].many}, in the Wildlands`;
    return home.saleOf(id).note;
  });
}

/** What the player builds most, and the way to everything else. */
function Quick() {
  const { builder, guide } = useLive((g) => g.home);
  const { menu, id } = builder;
  const wanted = guide.wantedPiece();
  const wantedCard = wanted && cardOf(wanted);
  const hasNews = useLive(() => menu.pages.some((page) => menu.hasNews(page)));
  const isElsewhere = wantedCard !== null && !menu.quick.includes(wantedCard);
  const showCatalog = useGame((s) => s.showCatalog);
  return (
    <div className="quick-pieces">
      {menu.quick.map((card) => (
        <QuickPiece key={card} card={card} chosen={cardOf(id) === card} wanted={card === wantedCard} />
      ))}
      {menu.hasMore && (
        <Button
          look="plain"
          className="quick-piece quick-piece--all"
          aria-label="Everything to build"
          onClick={() => showCatalog(pageOf(isElsewhere ? wanted! : id))}
        >
          <Icon name="grid" />
          <b>All</b>
          {(hasNews || isElsewhere) && <i className="dot" />}
        </Button>
      )}
    </div>
  );
}

function QuickPiece({ card, chosen, wanted }: { card: PieceId; chosen: boolean; wanted: boolean }) {
  const { builder } = useLive((g) => g.home);
  const id = chosen ? builder.id : builder.menu.pieceOf(card);
  const name = useCardName(card);
  const poor = card !== 'house' && builder.menu.enoughFor(id) < 1;
  return (
    <Button
      look="plain"
      className={`quick-piece ${poor ? 'quick-piece--poor' : ''}`}
      data-piece={card}
      aria-pressed={chosen}
      onClick={() => !chosen && builder.pick(card)}
    >
      <PiecePicture id={id} />
      {/* There is only room for one short word. */}
      <b>{roleOf(card) || card === 'furnace' ? pieceInfo(card).name : name}</b>
      {wanted && !chosen && <i className="dot" />}
    </Button>
  );
}

/** What can be done with a piece that stands already. */
function Changes() {
  const { builder } = useLive((g) => g.home);
  return (
    <div className="changes">
      <Button look="sand" onClick={takeBack}>
        <Icon name="trash" />
        Take back
      </Button>
      {builder.canCopy && (
        <Button look="sand" onClick={() => builder.copy()}>
          <Icon name="copy" />
          Build another
        </Button>
      )}
    </div>
  );
}
