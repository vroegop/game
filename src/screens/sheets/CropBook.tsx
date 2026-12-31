import { useLive } from '../../app/live';
import { CROP_IDS, cropInfo, GOODS, HARVEST, ISLE_IDS, isleInfo, WILD, type CropId } from '../../core/data';
import { Lock } from '../../ui/Lock';
import { Picture } from '../../ui/Picture';
import { shortTime } from '../../ui/time';

/** Every crop: how long it takes, and how many the player grew. */
export function CropBook() {
  const beds = useLive((g) => g.home.fields.mostBeds);
  return (
    <>
      <p className="note">
        One seed grows into {HARVEST.crops} crops. Plant a crop instead, and it gives {HARVEST.seeds} seeds.
        You can look after {beds} field beds. Water halves the time that is left, and only watered crops can
        turn out perfect.
      </p>
      <ul className="fish-book">
        {CROP_IDS.map((id) => (
          <Page key={id} id={id} />
        ))}
      </ul>
    </>
  );
}

/** The far island with the most of it. */
function wildOn(crop: CropId): string {
  return isleInfo(ISLE_IDS.find((id) => WILD[id].crops.includes(crop))!).name.replace(/^The /, 'the ');
}

function Page({ id }: { id: CropId }) {
  const record = useLive((g) => g.player.crops[id]);
  const knows = useLive((g) => g.home.fields.knows(id));
  const { level, seconds } = cropInfo(id);
  return (
    <li className={knows ? 'fish' : 'fish fish--unknown'}>
      <Picture id={id} />
      <b>{GOODS[id].name}</b>
      <small>
        {shortTime(seconds)}. Wild on {wildOn(id)}
      </small>
      {knows ? (
        <small>{record ? `${record.n} grown, ${record.perfect} perfect` : 'Not grown yet'}</small>
      ) : (
        <small>
          <Lock skill="farming" level={level} />
        </small>
      )}
    </li>
  );
}
