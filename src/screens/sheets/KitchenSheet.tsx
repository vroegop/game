import { useLive } from '../../app/live';
import { workText } from '../../app/feedback';
import { useGame } from '../../app/store';
import { MEAL_IDS, mealInfo, PERKS, type MealId } from '../../core/data';
import { mealGives } from '../../core/rules/energy';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { PriceButton } from '../../ui/PriceButton';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** What the player can make at the campfire. */
export function KitchenSheet({ leaving, onClose }: SheetProps) {
  const { night, kitchen, repairs } = useGame((s) => s.game.home);
  const thanks = useLive(() => repairs.isDone('mill') && kitchen.mealsLeft > 0);
  const canRest = useLive(() => night.canRest);
  const restsLeft = useLive((g) => g.player.energy.restsLeft);
  const rest = () => {
    onClose();
    night.restByFire();
  };
  return (
    <Sheet title="Campfire" leaving={leaving} onClose={onClose}>
      <p className="note kitchen__note">
        A meal makes your work faster or gives more, until you sleep. <MealsLeft />
        {thanks && ' The mill gives you one every day.'}
      </p>
      {canRest && (
        <Button look="sand" className="btn--wide kitchen__rest" onClick={rest}>
          Take a short rest instead ({restsLeft} left)
        </Button>
      )}
      <div className="dishes">
        {MEAL_IDS.map((meal) => (
          <Dish key={meal} meal={meal} />
        ))}
      </div>
    </Sheet>
  );
}

/** How many more meals the player can eat today. */
export function MealsLeft() {
  const left = useLive((g) => g.home.kitchen.mealsLeft);
  if (!left) return <>You ate enough for today.</>;
  return (
    <>
      You can eat {left} more {left === 1 ? 'meal' : 'meals'} today.
    </>
  );
}

function Dish({ meal }: { meal: MealId }) {
  const { home, player } = useGame((s) => s.game);
  const { name, level, cost, boost, perk } = mealInfo(meal);
  const knows = useLive(() => home.kitchen.knows(meal));
  const ready = useLive(() => home.kitchen.canCook(meal));
  const count = useLive(() => player.stock.count(meal));
  // Meals of one day add up, so a second one gives something else than the first.
  const eaten = useLive(() => player.energy.boost);
  const [now, then] = [mealGives(eaten), mealGives(eaten + boost)];
  const cook = () => {
    // Close first: an open sheet would stop the hero.
    useGame.getState().openSheet(null);
    home.kitchen.cook(meal);
  };
  return (
    <div className={`dish ${knows ? '' : 'dish--locked'}`}>
      <Picture id={meal} />
      <span>
        <b>{name}</b>
        <small>
          {knows
            ? workText(then.faster - now.faster, then.more - now.more)
            : `Opens at cooking level ${level}`}
          {count > 0 && `. You have ${count}`}
        </small>
        {knows && perk && <small className="perk">{PERKS[perk].text}</small>}
      </span>
      {knows && (
        <PriceButton
          price={{ goods: cost }}
          disabled={!ready}
          aria-label={`Cook ${name.toLowerCase()}`}
          onClick={cook}
        >
          <Cost goods={cost} />
        </PriceButton>
      )}
    </div>
  );
}
