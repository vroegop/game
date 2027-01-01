import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';

/** Opens the list of helpers. The dot says that one of them waits for the player, or that the cart of the mine is full. */
export function HelpersButton() {
  const openSheet = useGame((s) => s.openSheet);
  const helpers = useLive((g) => g.home.helpers);
  const isBack = useLive(() => helpers.some((helper) => helper.haul));
  const isFree = useLive(() => helpers.some((helper) => helper.isFree));
  const isFull = useLive(({ home: { mine } }) => mine.isFull && mine.crew.length > 0);
  const isStuck = useLive(({ home: { livestock } }) =>
    livestock.barns.some((barn) => livestock.keepers.at(barn) && livestock.keepers.whyNot(barn)),
  );
  if (!helpers.length) return null;
  return (
    <Button
      look="plain"
      cue="open"
      className="helpers-button"
      aria-label={
        isFull
          ? 'Helpers, the mine cart is full'
          : isStuck
            ? 'Helpers, someone with your animals cannot go on'
            : isBack
              ? 'Helpers, one is back with something for you'
              : isFree
                ? 'Helpers, one can fetch something'
                : 'Helpers'
      }
      onClick={() => openSheet('helpers')}
    >
      <span className="round">
        <Icon name="helpers" />
      </span>
      {(isBack || isFree || isFull || isStuck) && <i className="dot" />}
    </Button>
  );
}
