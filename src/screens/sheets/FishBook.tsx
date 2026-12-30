import { useLive } from '../../app/live';
import { FISH_IDS, fishInfo, RARITIES, type FishId } from '../../core/data';
import { Picture } from '../../ui/Picture';

/** Every kind of fish: how rare it is, where it lives, and the biggest that the player caught. */
export function FishBook() {
  const caught = useLive((g) => FISH_IDS.filter((id) => g.player.fish[id]).length);
  return (
    <>
      <p className="note">
        {caught === FISH_IDS.length
          ? 'You caught every kind there is!'
          : `You caught ${caught} of ${FISH_IDS.length} kinds. The water is better far from home.`}
      </p>
      <ul className="fish-book">
        {FISH_IDS.map((id) => (
          <Page key={id} id={id} />
        ))}
      </ul>
    </>
  );
}

/** A kind that was never caught is a dark shape. */
function Page({ id }: { id: FishId }) {
  const record = useLive((g) => g.player.fish[id]);
  const { name, rarity, lives } = fishInfo(id);
  return (
    <li className={record ? 'fish' : 'fish fish--unknown'}>
      <Picture id={id} />
      <b>{name}</b>
      <span className={`rarity rarity--${rarity}`}>{RARITIES[rarity].name}</span>
      <small>{lives}</small>
      <small>{record ? `Biggest ${record.best} cm, ${record.n} caught` : 'Not caught yet'}</small>
    </li>
  );
}
