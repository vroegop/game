import { useLive } from '../../app/live';
import { CROP_IDS, cropInfo, GOODS, type CropId } from '../../core/data';
import { Lock } from '../../ui/Lock';
import { Picture } from '../../ui/Picture';
import { shortTime } from '../../ui/time';

/** Every crop: how long it takes, and how many the player grew. */
export function CropBook() {
  const beds = useLive((g) => g.home.fields.mostBeds);
  return (
    <>
      <p className="note">
        You can look after {beds} field beds, and one more with every farming level. Water halves the time
        that is left, and only watered crops can turn out perfect.
      </p>
      <ul className="fish-book">
        {CROP_IDS.map((id) => (
          <Page key={id} id={id} />
        ))}
      </ul>
    </>
  );
}

function Page({ id }: { id: CropId }) {
  const record = useLive((g) => g.player.crops[id]);
  const knows = useLive((g) => g.home.fields.knows(id));
  const { level, seconds, gives } = cropInfo(id);
  return (
    <li className={knows ? 'fish' : 'fish fish--unknown'}>
      <Picture id={id} />
      <b>{GOODS[id].name}</b>
      <small>
        {shortTime(seconds)}, {gives} a bed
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
