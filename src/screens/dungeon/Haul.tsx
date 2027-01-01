import { GOODS, PART_IDS } from '../../core/data';
import type { Parts } from '../../core/dungeon/dungeon';
import { Picture } from '../../ui/Picture';

/** Coins, gems and rare parts, in pictures and numbers. */
export function Haul({ gems, coins, parts }: { gems: number; coins: number; parts: Parts }) {
  const found = PART_IDS.filter((part) => parts[part]);
  if (!gems && !coins && !found.length) return null;
  return (
    <div className="haul">
      {found.map((part) => (
        <span key={part}>
          <Picture id={part} label={GOODS[part].name} />
          {parts[part]}
        </span>
      ))}
      {gems > 0 && (
        <span>
          <Picture id="gem" label="Gems" />
          {gems}
        </span>
      )}
      {coins > 0 && (
        <span>
          <Picture id="coin" label="Coins" />
          {coins}
        </span>
      )}
    </div>
  );
}
