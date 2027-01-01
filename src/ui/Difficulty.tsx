import { Icon } from './Icon';

/** How hard a dungeon is: a skull with its level, in gold once its captain fell. */
export function Difficulty({ level, won = false }: { level: number; won?: boolean }) {
  return (
    <span
      className={`difficulty ${won ? 'difficulty--won' : ''}`}
      role="img"
      aria-label={`Difficulty ${level}${won ? ', beaten' : ''}`}
    >
      <Icon name="skull" />
      {level}
    </span>
  );
}
