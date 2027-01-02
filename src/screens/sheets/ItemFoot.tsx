import type { ReactNode } from 'react';
import { changesWith, isSame, toolFacts, type Change, finerBy } from '../../app/gear';
import { useLive } from '../../app/live';
import { ARMOUR_SLOTS, GRADE, itemInfo, stoneGives, suitInfo, suitWith } from '../../core/data';
import { nameOfCopy, type Copy, type Items } from '../../core/rules/items';
import { Picture } from '../../ui/Picture';
import { SheetFoot } from '../../ui/Sheet';
import { ItemPicture } from './ItemPicture';

/** What it does, with the stone in it and how well it was made. */
const givesOf = (copy: Copy) =>
  [itemInfo(copy.id).gives, copy.stone && stoneGives(copy.stone), finerBy(copy)].filter(Boolean).join('. ');

interface Props {
  copy: Copy;
  items: Items;
  /** Worn right now, so there is nothing to compare it with. */
  worn?: boolean;
  /** Buttons beside the name. */
  children?: ReactNode;
  /** Under everything else. */
  more?: ReactNode;
}

/** Everything about a piece of gear: what it does, and what changes for the hero with it on. */
export function ItemFoot({ copy, items, worn = false, children, more }: Props) {
  const { slot, tier } = itemInfo(copy.id);
  const name = nameOfCopy(copy);
  const now = items.worn[slot];
  return (
    <SheetFoot label={name}>
      <div className="foot__head">
        <span className="foot__plate" data-tier={tier}>
          <ItemPicture copy={copy} />
        </span>
        <p className="foot__name">
          <b>{name}</b>
          {copy.grade === GRADE.master && <em>Masterpiece, {itemInfo(copy.id).name.toLowerCase()}</em>}
          <small>{givesOf(copy)}</small>
        </p>
        {children}
      </div>
      {worn && <Facts copy={copy} />}
      {!worn && now && isSame(now, copy) && <p className="foot__now">The same as you wear</p>}
      {!worn && !(now && isSame(now, copy)) && <Compared copy={copy} items={items} />}
      <SuitOf copy={copy} items={items} />
      {more}
    </SheetFoot>
  );
}

/** The numbers of a tool that is in use. */
function Facts({ copy }: { copy: Copy }) {
  const facts = toolFacts(copy);
  if (!facts.length) return null;
  return (
    <ul className="deltas">
      {facts.map(({ name, picture, text }) => (
        <li key={name}>
          <Picture id={picture} />
          <small>{name}</small>
          <b>{text}</b>
        </li>
      ))}
    </ul>
  );
}

/** Green is better and red is worse, for the hero as a whole. */
function Compared({ copy, items }: { copy: Copy; items: Items }) {
  const xp = useLive((g) => g.player.xp.combat);
  const now = items.worn[itemInfo(copy.id).slot];
  const changes = changesWith(items, copy, xp);
  return (
    <>
      <Deltas changes={changes} />
      {now && (
        <p className="foot__now">
          Now: {nameOfCopy(now)}
          {/* Jewelry has no numbers to show above. */}
          {!changes.length && `. ${givesOf(now)}`}
        </p>
      )}
    </>
  );
}

export function Deltas({ changes }: { changes: readonly Change[] }) {
  if (!changes.length) return null;
  return (
    <ul className="deltas" aria-label="What changes">
      {changes.map(({ name, picture, from, to, better }) => (
        <li key={name} className={better ? 'deltas__up' : 'deltas__down'}>
          <Picture id={picture} />
          <small>{name}</small>
          {from}
          <i>→</i>
          <b>{to}</b>
        </li>
      ))}
    </ul>
  );
}

/** How far the player is with the suit that it belongs to. */
function SuitOf({ copy, items }: { copy: Copy; items: Items }) {
  const suit = suitWith(copy.id);
  if (!suit) return null;
  const has = suitInfo(suit.id).items.filter((id) => items.count(id) > 0).length;
  return (
    <p className="foot__suit">
      <Pips n={has} />
      {suit.name} suit: you have{' '}
      {has === ARMOUR_SLOTS.length ? 'all five pieces' : `${has} of ${ARMOUR_SLOTS.length}`}
    </p>
  );
}
export const Pips = ({ n }: { n: number }) => (
  <span className="suit-pips" aria-hidden>
    {ARMOUR_SLOTS.map((slot, i) => (
      <i key={slot} className={i < n ? 'suit-pips__on' : ''} />
    ))}
  </span>
);
