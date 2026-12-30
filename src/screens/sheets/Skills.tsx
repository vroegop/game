import { useLive } from '../../app/live';
import { skillPicture } from '../../app/feedback';
import { SKILL_IDS, SKILLS } from '../../core/data';
import { levelOf } from '../../core/rules/skills';
import { Picture } from '../../ui/Picture';

export function Skills() {
  const { xp, quests } = useLive((g) => g.player);
  return (
    <>
      {SKILL_IDS.map((id) => {
        const { level, progress } = levelOf(xp[id]);
        return (
          <div key={id} className="skill">
            <Picture id={skillPicture(id)} />
            <b>
              {SKILLS[id].name} {level}
            </b>
            <span>{SKILLS[id].gives}</span>
            <div className="bar">
              <i style={{ width: `${progress * 100}%` }} />
            </div>
          </div>
        );
      })}
      {quests.best > 0 && <p className="note">Best trip to the Wildlands: wave {quests.best}</p>}
    </>
  );
}
