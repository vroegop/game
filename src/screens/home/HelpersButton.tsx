import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';

/** Opens the list of helpers. The dot says that one of them has nothing to do, or that the cart of the mine is full. */
export function HelpersButton() {
  const openSheet = useGame((s) => s.openSheet);
  const helpers = useLive((g) => g.home.helpers);
  const isIdle = useLive(() => helpers.some((helper) => helper.activity.what === 'idle'));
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
            : isIdle
              ? 'Helpers, one has nothing to do'
              : 'Helpers'
      }
      onClick={() => openSheet('helpers')}
    >
      <span className="round">
        <Icon name="helpers" />
      </span>
      {(isIdle || isFull || isStuck) && <i className="dot" />}
    </Button>
  );
}
