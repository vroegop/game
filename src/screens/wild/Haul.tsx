import { GOODS, PART_IDS } from '../../core/data';
import type { Parts } from '../../core/wild/wild';
import { Picture } from '../../ui/Picture';

/** Gems and rare parts, in pictures and numbers. */
export function Haul({ gems, parts }: { gems: number; parts: Parts }) {
  const found = PART_IDS.filter((part) => parts[part]);
  if (!gems && !found.length) return null;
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
    </div>
  );
}
