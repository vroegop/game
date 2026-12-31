import { FAVORS, folkInfo, SKILLS, TRADER, type FolkId, type Needs } from '../core/data';
import { Icon } from './Icon';

/** What a skill still has to be before this opens. */
export function Lock({ skill, level }: Needs) {
  return (
    <span className="lock">
      <Icon name="lock" />
      {SKILLS[skill].name} {level}
    </span>
  );
}
/** Something else comes first. */
export function NoteLock({ children }: { children: string }) {
  return (
    <span className="lock">
      <Icon name="lock" />
      {children}
    </span>
  );
}
/** A neighbour shows it to a friend, or else the trader has the plan for this. */
export function PlanLock({ from }: { from?: FolkId | undefined }) {
  if (from)
    return (
      <span className="lock" aria-label={`${folkInfo(from).name} shows you at ${FAVORS.gift} hearts`}>
        <Icon name="heart" />
        {FAVORS.gift} with {folkInfo(from).name}
      </span>
    );
  return (
    <span className="lock">
      <Icon name="lock" />
      Ask {TRADER.name}
    </span>
  );
}
