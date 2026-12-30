import { SKILLS, TRADER, type Needs } from '../core/data';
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
/** The trader has the plan for this. */
export function PlanLock() {
  return (
    <span className="lock">
      <Icon name="lock" />
      Ask {TRADER.name}
    </span>
  );
}
