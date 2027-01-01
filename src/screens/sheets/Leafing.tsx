import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';

interface Props {
  /** What the button back leads to. */
  to: string;
  name: string;
  onBack: () => void;
  /** To the page before this one and the one after it. */
  onTurn: (by: -1 | 1) => void;
}
/** The head of a page in the menu, with the way back and to the pages beside it. */
export function Leafing({ to, name, onBack, onTurn }: Props) {
  return (
    <nav className="leafing">
      <Button look="sand" cue="back" className="leafing__back" aria-label={`Back to ${to}`} onClick={onBack}>
        <Icon name="back" />
        <Icon name="grid" />
      </Button>
      <h3>{name}</h3>
      <Button look="sand" className="leafing__turn" aria-label="The page before" onClick={() => onTurn(-1)}>
        <Icon name="back" />
      </Button>
      <Button look="sand" className="leafing__turn" aria-label="The next page" onClick={() => onTurn(1)}>
        <Icon name="forward" />
      </Button>
    </nav>
  );
}
/** The one before or after something in a list that goes round. */
export const beside = <T,>(list: readonly T[], now: T, by: -1 | 1): T =>
  list[(list.indexOf(now) + by + list.length) % list.length]!;
