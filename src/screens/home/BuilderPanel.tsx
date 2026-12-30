import { useEffect, useRef } from 'react';
import { useLive } from '../../app/live';
import { say } from '../../app/messages';
import { useGame } from '../../app/store';
import { FURNITURE, PIECE_IDS, pieceInfo, STYLED, type PieceId } from '../../core/data';
import { audio } from '../../platform/audio';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Icon } from '../../ui/Icon';
import { Lock, PlanLock } from '../../ui/Lock';
import { Picture } from '../../ui/Picture';

/** Choose a piece, turn it, and confirm. Dragging happens on the rest of the screen. */
export function BuilderPanel() {
  const builder = useLive((g) => g.home.builder);
  const { active, moving, id, canTakeBack } = builder;
  const pieces = useLive((g) => g.home.pieces.list.length);
  const helperBed = useLive((g) => g.home.builder.helperBed);
  const comfort = useLive((g) =>
    pieceInfo(id).comfort ? g.home.night.comfortAt(id, g.home.builder.spot) : null,
  );
  const note = helperBed
    ? gatheringNote(helperBed)
    : comfort !== null && !moving
      ? comfortNote(comfort)
      : pieceInfo(id).note;
  const about = moving
    ? 'Drag it somewhere else, turn it, or take it back'
    : pieces > 2 && !STYLED.includes(id)
      ? `${note}. Tap a piece to change it`
      : note;
  const takeBack = () => {
    const problem = builder.takeBack();
    if (!problem) return;
    audio.play('no');
    say(problem, '', { bad: true });
  };
  return (
    <div className={`builder ${active ? 'builder--open' : ''}`} inert={!active}>
      <div className="builder__controls">
        <Button
          look="cream"
          cue="back"
          aria-label={moving ? 'Put it back' : 'Stop building'}
          onClick={() => (moving ? builder.cancel() : builder.close())}
        >
          <Icon name="close" />
        </Button>
        {canTakeBack && (
          <Button look="cream" aria-label="Take back" onClick={takeBack}>
            <Icon name="trash" />
          </Button>
        )}
        {builder.canTurn && (
          <Button look="cream" aria-label="Turn" onClick={() => builder.rotate()}>
            <Icon name="turn" />
          </Button>
        )}
        <Confirm />
      </div>
      <div className="palette">
        <Shelves />
        <Pieces />
        <p className="palette__about">{about}</p>
      </div>
    </div>
  );
}

const gatheringNote = ({ name, trees }: { name: string; trees: number }) =>
  trees
    ? `${name} would gather beneath ${trees} ${trees === 1 ? 'tree' : 'trees'} here`
    : `No trees here for ${name} to gather beneath`;

const comfortNote = (comfort: number | 'double' | 'outside') =>
  comfort === 'outside'
    ? 'Gives comfort inside your own house'
    : comfort === 'double'
      ? 'Your house has one. Another kind gives more comfort'
      : `Makes your house more cosy: +${comfort} comfort`;

/** What is useful, what is only comfortable, and other materials for a house. */
const SHELVES = {
  build: { name: 'Build', ids: PIECE_IDS.filter((id) => !pieceInfo(id).comfort && !STYLED.includes(id)) },
  furniture: { name: 'Furniture', ids: FURNITURE },
  styles: { name: 'Styles', ids: STYLED },
};
type ShelfId = keyof typeof SHELVES;
const shelfOf = (id: PieceId): ShelfId =>
  STYLED.includes(id) ? 'styles' : pieceInfo(id).comfort ? 'furniture' : 'build';

/** The shelf follows the chosen piece, so there is nothing to keep in step. */
function Shelves() {
  const { builder, guide } = useLive((g) => g.home);
  const open = shelfOf(builder.id);
  const show = (shelf: ShelfId) => {
    if (shelf === open) return;
    const wanted = guide.wantedPiece();
    const { ids } = SHELVES[shelf];
    builder.choose(wanted && ids.includes(wanted) ? wanted : ids.find((id) => builder.offers(id))!);
  };
  return (
    <div className="tabs tabs--small palette__tabs" role="tablist">
      {(Object.keys(SHELVES) as ShelfId[]).map((shelf) => (
        <Button
          key={shelf}
          look="plain"
          role="tab"
          aria-selected={shelf === open}
          onClick={() => show(shelf)}
        >
          {SHELVES[shelf].name}
        </Button>
      ))}
    </div>
  );
}

function Confirm() {
  const builder = useLive((g) => g.home.builder);
  const { problem, shortage, moving, id, canPlace } = builder;
  const label =
    problem ||
    shortage ||
    (moving ? 'Done' : id === 'seed' ? 'Plant' : id === 'house' ? 'Build here' : 'Place');
  return (
    <Button cue="snap" className="builder__confirm" disabled={!canPlace} onClick={() => builder.confirm()}>
      {canPlace && <Icon name="check" />}
      {label}
    </Button>
  );
}

function Pieces() {
  const { builder, guide } = useLive((g) => g.home);
  const { id, active } = builder;
  const wanted = guide.wantedPiece();
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const card = row.current?.querySelector<HTMLElement>(`[data-piece="${id}"]`);
    if (!active || !card || !row.current) return;
    const left = card.offsetLeft - row.current.clientWidth / 2 + card.clientWidth / 2;
    row.current.scrollTo({ left, behavior: 'smooth' });
  }, [id, active]);
  return (
    <div ref={row} className="palette__row">
      {SHELVES[shelfOf(id)].ids
        .filter((piece) => builder.offers(piece))
        .map((piece) => (
          <PieceCard key={piece} id={piece} chosen={piece === id} wanted={piece === wanted} />
        ))}
    </div>
  );
}

function PieceCard({ id, chosen, wanted }: { id: PieceId; chosen: boolean; wanted: boolean }) {
  const { home, player } = useGame((s) => s.game);
  const { name, cost, needs } = pieceInfo(id);
  const locked = useLive(() => home.lockOn(id) !== '');
  const { seeds } = useLive(() => player.stock);
  const later = id === 'house';
  const affordable = id === 'seed' ? seeds > 0 : later || player.stock.has(cost);
  return (
    <Button
      look="plain"
      className={`piece ${affordable && !locked ? '' : 'piece--poor'} ${wanted ? 'piece--wanted' : ''}`}
      data-piece={id}
      aria-pressed={chosen}
      onClick={() => home.builder.choose(id)}
    >
      <Picture id={id} />
      <b>{name}</b>
      {locked ? (
        needs ? (
          <Lock {...needs} />
        ) : (
          <PlanLock />
        )
      ) : id === 'seed' ? (
        <span className="cost">
          <i className={seeds ? '' : 'short'}>{seeds} left</i>
        </span>
      ) : (
        <Cost goods={cost} later={later} />
      )}
    </Button>
  );
}
