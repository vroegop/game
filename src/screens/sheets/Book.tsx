import { useEffect, useState } from 'react';
import { entryWords, EXHIBIT_NAMES, PAGE_BEGINS, PAGE_PICTURES, type EntryWords } from '../../app/book';
import { useLive } from '../../app/live';
import { statuePicture } from '../../app/names';
import { useGame } from '../../app/store';
import {
  BOOK_PAGE_IDS,
  BOOK_STAGES,
  bookPage,
  ENTRY_IDS,
  entriesOf,
  GREAT_CAPES,
  HARVEST,
  RARITIES,
  stageSize,
  type BookPageId,
  type EntryId,
} from '../../core/data';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';
import { FireBook } from './FireBook';
import { beside, Leafing } from './Leafing';
import { Prize } from './Prize';

/** Everything that there is to find, on fourteen pages, with a prize for each and for the whole. */
export function Book() {
  const page = useGame((s) => s.menu.page);
  const entry = useGame((s) => s.menu.entry);
  return page ? <Page key={page} id={page} first={entry ?? null} /> : <Overview />;
}

function Overview() {
  const book = useLive((g) => g.player.book);
  const showMenu = useGame((s) => s.showMenu);
  const { total, stage } = book;
  const all = ENTRY_IDS.length;
  // A prize that waits comes before the next one.
  const waiting = BOOK_STAGES.findIndex((_, i) => book.waits(`book:${i}`));
  const at = waiting >= 0 ? waiting : Math.min(stage, BOOK_STAGES.length - 1);
  const begun = BOOK_PAGE_IDS.filter((id) => book.countOn(id) > 0);
  const later = BOOK_PAGE_IDS.filter((id) => !begun.includes(id));
  return (
    <div className="book">
      <header className="book__head">
        <Ring part={total / all}>
          <Picture id="book" />
        </Ring>
        <p>
          <b>
            {total} <small>of {all} found</small>
          </b>
          <span className="book__bar">
            <span className="bar">
              <i style={{ width: `${(total / all) * 100}%` }} />
            </span>
            {BOOK_STAGES.slice(0, -1).map(({ name, part }, i) => (
              <i
                key={name}
                className={`book__mark ${stage > i ? 'book__mark--done' : ''}`}
                style={{ left: `${part * 100}%` }}
              />
            ))}
          </span>
        </p>
      </header>
      <Prize
        id={`book:${at}`}
        picture={statuePicture(at + 1)}
        title={BOOK_STAGES[at]!.name}
        text={
          stage > at
            ? 'You can build it at any camp'
            : `${stageSize(at) - total} more things, and you can build ${at ? 'a better one' : 'a statue of yourself'}`
        }
      />
      <UpNext />
      <ul className="book__pages">
        {begun.map((id) => (
          <li key={id}>
            <PageCard id={id} onOpen={() => showMenu({ tab: 'book', page: id })} />
          </li>
        ))}
      </ul>
      {later.length > 0 && (
        <section className="book__later">
          <h3>{begun.length ? 'Still to begin' : 'Your pages'}</h3>
          <ul>
            {later.map((id) => (
              <li key={id}>
                <Button look="plain" onClick={() => showMenu({ tab: 'book', page: id })}>
                  <Picture id={PAGE_PICTURES[id]} />
                  <span>
                    <b>{bookPage(id).name}</b>
                    <small>{PAGE_BEGINS[id]}</small>
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {book.isComplete && (
        <p className="note note--center">{GREAT_CAPES.collector.title}. The book is full!</p>
      )}
    </div>
  );
}

/** The next thing to look for, on the page that is closest to full. */
function UpNext() {
  const next = useLive((g) => g.player.book.next);
  const words = useLive((g) => next && entryWords(next.entry, g));
  const showMenu = useGame((s) => s.showMenu);
  if (!next || !words || !useGame.getState().game.player.book.total) return null;
  const { page, entry, left } = next;
  const { name, picture, secret, how } = words;
  return (
    <Button
      look="plain"
      className="up-next"
      onClick={() => showMenu({ tab: 'book', page, ...(page !== 'fires' && { entry }) })}
    >
      <span className="thing__plate thing__plate--missing">
        {secret ? <i>?</i> : <Picture id={picture} />}
      </span>
      <span>
        <b>{secret ? 'Look for something new' : `Look for: ${name}`}</b>
        <small>{how}</small>
        <small>
          {left} more for the page {bookPage(page).name}
        </small>
      </span>
      <Icon name="forward" />
    </Button>
  );
}

function PageCard({ id, onOpen }: { id: BookPageId; onOpen: () => void }) {
  const book = useLive((g) => g.player.book);
  const { name, ids, gems } = bookPage(id);
  const count = book.countOn(id);
  const isFull = count === ids.length;
  const waits = book.waits(`page:${id}`);
  const fresh = entriesOf(id).filter((entry) => book.fresh.has(entry)).length;
  return (
    <Button
      look="plain"
      className={`book-card ${isFull ? 'book-card--full' : ''}`}
      aria-label={`${name}: ${count} of ${ids.length}${waits ? ', gems to pick up' : ''}${fresh ? `, ${fresh} new` : ''}`}
      onClick={onOpen}
    >
      <Picture id={PAGE_PICTURES[id]} />
      <b>{name}</b>
      <span className="bar">
        <i style={{ width: `${(count / ids.length) * 100}%` }} />
      </span>
      <small>
        {count} of {ids.length}
      </small>
      {waits ? (
        <span className="book-card__gems">
          <Picture id="gem" />
          {gems}
        </span>
      ) : fresh ? (
        <span className="book-card__new">{fresh} new</span>
      ) : (
        isFull && <Icon name="check" className="book-card__done" />
      )}
    </Button>
  );
}

function Page({ id, first }: { id: BookPageId; first: EntryId | null }) {
  const { book } = useGame((s) => s.game.player);
  const showMenu = useGame((s) => s.showMenu);
  const count = useLive(() => book.countOn(id));
  const beds = useLive((g) => g.home.fields.mostBeds);
  const [picked, setPicked] = useState(first);
  // What is new stays marked for as long as the page is open.
  const [fresh] = useState(() => new Set(book.fresh));
  useEffect(() => () => book.looked(id), [book, id]);
  const { name, ids } = bookPage(id);
  return (
    <div className="book">
      <Leafing
        to="all pages"
        name={name}
        onBack={() => showMenu({ tab: 'book' })}
        onTurn={(by) => showMenu({ tab: 'book', page: beside(BOOK_PAGE_IDS, id, by) })}
      />
      <Prize
        id={`page:${id}`}
        picture="showcase"
        title={`${count} of ${ids.length}`}
        text={`A full page puts ${EXHIBIT_NAMES[id]} on your cabinet`}
      />
      {id === 'fires' ? (
        <FireBook />
      ) : picked ? (
        <Detail id={picked} />
      ) : (
        <div className="picked picked--stays">
          <p className="note">
            {id === 'crops'
              ? `One seed grows into ${HARVEST.crops} crops, and a crop that you plant gives ${HARVEST.seeds} seeds. You can look after ${beds} patches.`
              : 'Tap something to see where it comes from.'}
          </p>
        </div>
      )}
      {/* The story of the fires has a page for each of them. */}
      {id !== 'fires' && (
        <ul className="book__things">
          {entriesOf(id).map((entry) => (
            <li key={entry}>
              <Thing
                id={entry}
                isNew={fresh.has(entry)}
                isPicked={entry === picked}
                onPick={() => setPicked(entry === picked ? null : entry)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const UNKNOWN = '???';
/** One thing in the book. What was not found yet is a dark shape, or only a question mark. */
function Thing(props: { id: EntryId; isNew: boolean; isPicked: boolean; onPick: () => void }) {
  const { id, isNew, isPicked, onPick } = props;
  const has = useLive((g) => g.player.book.has(id));
  const { name, picture, secret, rarity } = useLive((g) => entryWords(id, g));
  const shown = has || !secret ? name : UNKNOWN;
  return (
    <Button
      look="plain"
      className={`thing ${has ? '' : 'thing--missing'} ${rarity === 'legend' ? 'thing--legend' : ''}`}
      aria-pressed={isPicked}
      aria-label={`${shown}, ${has ? 'found' : 'not found yet'}`}
      onClick={onPick}
    >
      <span className="thing__plate">
        {has || !secret ? <Picture id={picture} /> : <i>?</i>}
        {isNew && <em>New</em>}
      </span>
      <small>{shown}</small>
    </Button>
  );
}

function Detail({ id }: { id: EntryId }) {
  const has = useLive((g) => g.player.book.has(id));
  const words: EntryWords = useLive((g) => entryWords(id, g));
  const { name, picture, how, record, rarity, secret } = words;
  const isHidden = !has && !!secret;
  return (
    <div className="picked picked--stays entry" role="status">
      <span className={`thing__plate ${has ? '' : 'thing__plate--missing'}`}>
        {isHidden ? <i>?</i> : <Picture id={picture} />}
      </span>
      <p>
        <b>{isHidden ? UNKNOWN : name}</b>
        {rarity && <span className={`rarity rarity--${rarity}`}>{RARITIES[rarity].name}</span>}
        <small>{how}</small>
        {record && (has || id.startsWith('meals') || id.startsWith('fires')) && (
          <small className="entry__record">{record}</small>
        )}
      </p>
    </div>
  );
}
