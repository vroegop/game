import { overlay } from '../app/overlay';

/** The small arrow above whoever the player aims at. A view moves it. With `lands` it falls on a line. */
export function Mark({ name, lands = false }: { name: string; lands?: boolean }) {
  return (
    <div ref={overlay.ref(name)} className="mark">
      <MarkArrow lands={lands} />
    </div>
  );
}
export function MarkArrow({ lands = false }: { lands?: boolean }) {
  return (
    <svg viewBox="-24 -62 48 72" aria-hidden>
      {lands && <path className="mark__line" d="M-13 3H13" />}
      <path className="mark__arrow" d="M-6 -25H6V-14H14L0 -1L-14 -14H-6Z" />
    </svg>
  );
}

/** Light on the tip of what the hero holds. A view moves it. */
export function Gleam() {
  return (
    <div ref={overlay.ref('gleam')} className="gleam">
      <i />
      <svg viewBox="-30 -30 60 60" aria-hidden>
        <path d="M0 -28Q3 -3 28 0Q3 3 0 28Q-3 3 -28 0Q-3 -3 0 -28Z" />
      </svg>
    </div>
  );
}

/** A star on a tree that creaks or a piece that glints: tap it now. A hand shows how, for the first few times. */
export function KnackStar() {
  return (
    <div ref={overlay.ref('knack')} className="knack">
      <i />
      <svg className="knack__star" viewBox="-30 -30 60 60" aria-hidden>
        <path d="M0 -28Q3 -3 28 0Q3 3 0 28Q-3 3 -28 0Q-3 -3 0 -28Z" />
      </svg>
      <svg className="knack__hand" viewBox="0 0 48 56" aria-hidden>
        <path d="M17 29V9a5 5 0 0 1 10 0v13l11 3a7 7 0 0 1 5 8l-2 11a10 10 0 0 1-10 8h-7a10 10 0 0 1-8-4L6 35a4.6 4.6 0 0 1 7-6z" />
      </svg>
      <b>Tap!</b>
    </div>
  );
}
