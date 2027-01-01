import { useState } from 'react';
import { useGame } from '../../app/store';
import type { PictureId } from '../../assets/pictures';
import { listOf } from '../../app/feedback';
import { landmarkPicture, nameOf } from '../../app/names';
import { siteName } from '../../core/home/crew';
import type { MineReport } from '../../core/home/deepMine';
import {
  entries,
  GOODS,
  livestockInfo,
  total,
  type GoodId,
  type Goods,
  type KeeperId,
} from '../../core/data';
import { Button } from '../../ui/Button';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

const plural = (n: number, one: string, more: string) => `${n} ${n > 1 ? more : one}`;

function mineNews({ metres, pieces, isFull, atWall }: MineReport): string {
  const deeper = Math.round(metres);
  const dug = deeper
    ? `Your crew dug ${plural(deeper, 'metre', 'metres')} deeper`
    : `Your crew dug up ${pieces} pieces`;
  return `${dug}${isFull ? ', and the cart is full' : atWall ? ', up to a wall' : ''}`;
}

/** What helpers, furnaces and saplings did while the game was closed. */
export function AwaySheet({ leaving, onClose }: SheetProps) {
  // Closing the sheet clears the report, and the sheet still has to leave the screen.
  const [report] = useState(() => useGame.getState().away);
  if (!report) return null;
  const { brought, bars, flour, cloth, trees, crops, built, mine, animals, kept } = report;
  const lines: [PictureId, string][] = [];
  for (const [good, n] of entries(brought))
    lines.push([good, `Your helpers brought ${n} ${GOODS[good].name.toLowerCase()}`]);
  const byKeeper = new Map<KeeperId, { brought: Goods; used: Goods }>();
  for (const { id, brought: more, used } of kept) {
    const all = byKeeper.get(id) ?? { brought: {}, used: {} };
    for (const [good, n] of entries(more)) all.brought[good] = (all.brought[good] ?? 0) + n;
    for (const [good, n] of entries(used)) all.used[good] = (all.used[good] ?? 0) + n;
    byKeeper.set(id, all);
  }
  for (const [id, all] of byKeeper) {
    const got = entries(all.brought).length ? `brought ${listOf(all.brought)}` : 'fed your animals';
    const eaten = total(all.used);
    if (eaten || got.startsWith('brought'))
      lines.push([id, `${nameOf(id)} ${got}${eaten ? `, for ${plural(eaten, 'crop', 'crops')}` : ''}`]);
  }
  // What the chest has no room for is told once, and not as news from the animals too.
  const stuck = new Set<GoodId>();
  for (const { id, who, why } of kept) {
    if (!why) continue;
    const { home, herd, gives } = livestockInfo(who);
    const thing = GOODS[gives].name.toLowerCase();
    if (why === 'full') stuck.add(gives);
    lines.push([
      home,
      why === 'full'
        ? `Your chest has no room for more ${thing}. ${nameOf(id)} waits`
        : why === 'noFeed'
          ? `${nameOf(id)} has nothing left to feed your ${herd.toLowerCase()}`
          : `${nameOf(id)} needs a chest for your ${herd.toLowerCase()}`,
    ]);
  }
  for (const id of built)
    lines.push([
      id === 'gate' ? id : landmarkPicture(id),
      `Your helpers worked on ${siteName(id)}. Go and see`,
    ]);
  if (bars) lines.push(['bar', `The furnace finished ${plural(bars, 'bar', 'bars')}`]);
  if (flour) lines.push(['flour', `The mill ground ${flour} flour`]);
  if (cloth) lines.push(['cloth', `The loom made ${plural(cloth, 'piece', 'pieces')} of cloth`]);
  if (trees) lines.push(['tree', `${plural(trees, 'tree', 'trees')} grew up`]);
  if (crops) lines.push(['field', `${plural(crops, 'patch is', 'patches are')} ready to harvest`]);
  for (const [good, n] of entries(animals))
    if (!stuck.has(good))
      lines.push([good, `Your animals have ${n} ${GOODS[good].name.toLowerCase()} for you`]);
  if (mine?.pieces) lines.push(['minecart', mineNews(mine)]);
  if (mine?.stones)
    lines.push(['amber', `${plural(mine.stones, 'precious stone lies', 'precious stones lie')} in the cart`]);
  return (
    <Sheet title="Welcome back" leaving={leaving} onClose={onClose}>
      <p className="note">While you were away:</p>
      <ul className="gains">
        {lines.map(([picture, text]) => (
          <li key={picture}>
            <Picture id={picture} />
            {text}
          </li>
        ))}
      </ul>
      {mine?.pieces ? (
        <div className="away__ways">
          <Button look="sand" cue="back" onClick={onClose}>
            Good
          </Button>
          <Button onClick={() => useGame.getState().openSheet('mine')}>Look down the mine</Button>
        </div>
      ) : (
        <Button className="btn--wide" onClick={onClose}>
          Good
        </Button>
      )}
    </Sheet>
  );
}
