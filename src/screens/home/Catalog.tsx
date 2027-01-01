import { useState, type MouseEvent } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import {
  cardOf,
  PAGES,
  pieceInfo,
  SHELF_IDS,
  SHELVES,
  shelfOf,
  type PageId,
  type PieceId,
  type ShelfId,
} from '../../core/data';
import { audio } from '../../platform/audio';
import { Button } from '../../ui/Button';
import { motion } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import { PiecePicture, Price, useCardName } from './PieceCard';

/** Everything that can be built. Every page fits on the screen, and a tap takes the piece in hand. */
export function Catalog({ page, leaving }: { page: PageId; leaving: boolean }) {
  const { menu } = useLive((g) => g.home.builder);
  const showCatalog = useGame((s) => s.showCatalog);
  const [onlyNow, setOnlyNow] = useState(false);
  const pages = useLive(() => menu.pages);
  const shelf = shelfOf(page);
  const shelves = SHELF_IDS.filter((one) => pagesOf(one, pages).length);
  const parts = pagesOf(shelf, pages);
  const filter = (
    <Button
      look="plain"
      role="switch"
      className="only-now"
      aria-checked={onlyNow}
      onClick={() => setOnlyNow(!onlyNow)}
    >
      <i>{onlyNow && <Icon name="check" />}</i>Can build now
    </Button>
  );
  return (
    <Sheet title="Build" leaving={leaving} aside={filter} onClose={() => showCatalog(null)}>
      <div className="catalog">
        <div className="shelves" role="tablist">
          {shelves.map((one) => (
            <Button
              key={one}
              look="plain"
              role="tab"
              className="shelf"
              aria-selected={one === shelf}
              onClick={() => one !== shelf && showCatalog(pagesOf(one, pages)[0]!)}
            >
              <Picture id={SHELVES[one].picture} />
              {SHELVES[one].name}
              {one !== shelf && pagesOf(one, pages).some((part) => menu.hasNews(part)) && (
                <i className="dot" />
              )}
            </Button>
          ))}
        </div>
        {parts.length > 1 && (
          <div className="tabs tabs--small catalog__parts" role="tablist">
            {parts.map((part) => (
              <Button
                key={part}
                look="plain"
                role="tab"
                aria-selected={part === page}
                onClick={() => showCatalog(part)}
              >
                {PAGES[part].name}
                {part !== page && menu.hasNews(part) && <i className="dot" />}
              </Button>
            ))}
          </div>
        )}
        <Cards key={page} page={page} onlyNow={onlyNow} />
      </div>
    </Sheet>
  );
}

const pagesOf = (shelf: ShelfId, pages: readonly PageId[]) => pages.filter((page) => shelfOf(page) === shelf);

function Cards({ page, onlyNow }: { page: PageId; onlyNow: boolean }) {
  const { builder, guide } = useLive((g) => g.home);
  const { menu } = builder;
  const { open, later } = useLive(() => menu.page(page));
  const wanted = guide.wantedPiece();
  const isPayable = (card: PieceId) => card === 'house' || menu.enoughFor(menu.pieceOf(card)) > 0;
  const cards = onlyNow ? open.filter(isPayable) : [...open, ...later];
  if (!cards.length) return <p className="catalog__none">Nothing here with what you have now</p>;
  return (
    <div className="cards">
      {cards.map((card) => (
        <PieceCard
          key={card}
          card={card}
          locked={later.includes(card)}
          poor={!isPayable(card)}
          chosen={cardOf(builder.id) === card}
          wanted={wanted !== null && cardOf(wanted) === card}
        />
      ))}
    </div>
  );
}

interface CardProps {
  card: PieceId;
  locked: boolean;
  poor: boolean;
  chosen: boolean;
  wanted: boolean;
}
function PieceCard({ card, locked, poor, chosen, wanted }: CardProps) {
  const { builder, night } = useLive((g) => g.home);
  const showCatalog = useGame((s) => s.showCatalog);
  const id = chosen ? builder.id : builder.menu.pieceOf(card);
  const { name, masterOf } = pieceInfo(card);
  const own = useCardName(id);
  const has = useLive(() => night.furniture.includes(card) || night.trophies.includes(card));
  const comfort = night.comfortOf(card);
  const isNew = builder.menu.isNew(card);
  const pick = (e: MouseEvent) => {
    if (locked) {
      audio.play('no');
      motion.shake(e.currentTarget);
      return;
    }
    if (!chosen) builder.pick(card);
    showCatalog(null);
  };
  return (
    <Button
      look="plain"
      cue={locked ? null : 'tap'}
      className={`piece ${locked ? 'piece--locked' : poor ? 'piece--poor' : ''}`}
      data-piece={card}
      aria-pressed={chosen}
      aria-disabled={locked}
      onClick={pick}
    >
      <PiecePicture id={id} />
      <b>{masterOf ? 'Master’s banner' : builder.menu.stylesOf(card).length ? name : own}</b>
      <Price id={id} />
      {comfort > 0 && !locked && (
        <i
          className={`piece__comfort ${has ? 'piece__comfort--has' : ''}`}
          role="img"
          aria-label={has ? 'In your house' : `Gives ${comfort} comfort`}
        >
          {has ? <Icon name="check" /> : `+${comfort}`}
        </i>
      )}
      {isNew ? <i className="piece__new">New</i> : wanted && <i className="dot" />}
    </Button>
  );
}
