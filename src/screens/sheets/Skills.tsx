import { useState } from 'react';
import { useLive } from '../../app/live';
import { percent, skillPicture } from '../../app/feedback';
import { unlockName, unlockPicture } from '../../app/unlocks';
import { CARRY, SKILL_IDS, SKILLS, unlocksOf, WEAPON_PER_LEVEL, type SkillId } from '../../core/data';
import { carryWith, levelOf, weaponSkill, workSpeed, workYield } from '../../core/rules/skills';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';

export function Skills() {
  const { quests, xp } = useLive((g) => g.player);
  const begun = SKILL_IDS.filter((id) => xp[id] > 0);
  const left = SKILL_IDS.length - begun.length;
  return (
    <>
      {begun.map((id) => (
        <Skill key={id} id={id} />
      ))}
      {left > 0 && (
        <p className="note">
          {begun.length === 0
            ? 'You get better at everything you do'
            : `${left} more ${left === 1 ? 'skill waits' : 'skills wait'} until you try something new`}
        </p>
      )}
      {quests.best > 0 && <p className="note">Best trip to the Wildlands: wave {quests.best}</p>}
    </>
  );
}

const HITS: Partial<Record<SkillId, string>> = {
  swords: 'Your sword hits',
  archery: 'Your arrows hit',
  magic: 'Your spells hit',
};
/** Chopping and mining say how much faster the levels make them so far, and how much more wood or ore comes out. */
function givesNow(id: SkillId, xp: number): string {
  const hits = HITS[id];
  if (hits) {
    return `${hits} ${percent(weaponSkill(xp) - 1)} harder`;
  }
  if (id !== 'woodcutting' && id !== 'mining') return SKILLS[id].gives;
  const [faster, more] = [workSpeed(xp) - 1, workYield(xp) - 1];
  if (!faster) return SKILLS[id].gives;
  return `${percent(faster)} faster${more ? `, ${percent(more)} more` : ''}`;
}

/** One skill with the next thing that it opens. A tap shows everything, and closed things show their level. */
function Skill({ id }: { id: SkillId }) {
  const xp = useLive((g) => g.player.xp[id]);
  const { level, progress } = levelOf(xp);
  const unlocks = unlocksOf(id);
  const next = unlocks.find((unlock) => unlock.level > level);
  const [all, setAll] = useState(false);
  const shown = all ? unlocks : [next ?? unlocks.at(-1)!].filter(Boolean);
  return (
    <div className="skill">
      <Picture id={skillPicture(id)} />
      <b>
        {SKILLS[id].name} {level}
      </b>
      <span>{givesNow(id, xp)}</span>
      <div className="bar">
        <i style={{ width: `${progress * 100}%` }} />
      </div>
      <p>
        {id === 'carrying'
          ? `Your backpack holds ${carryWith(xp)}, and ${CARRY.perLevel} more with the next level${next ? `. Level ${next.level}: ${unlockName(next).toLowerCase()}` : ''}`
          : next
            ? `Level ${next.level} opens: ${unlockName(next)}`
            : unlocks.length
              ? 'You have opened everything here'
              : `The next level adds ${percent(WEAPON_PER_LEVEL)}`}
      </p>
      <ul className="unlocks">
        {shown.map((unlock) => {
          const isOpen = unlock.level <= level;
          const name = unlockName(unlock);
          return (
            <li
              key={name}
              className={isOpen ? 'unlock' : 'unlock unlock--closed'}
              aria-label={`${name}, ${isOpen ? 'open' : `opens at level ${unlock.level}`}`}
            >
              <Picture id={unlockPicture(unlock)} />
              <i>{isOpen ? <Icon name="check" /> : unlock.level}</i>
            </li>
          );
        })}
        {unlocks.length > 1 && (
          <li>
            <Button look="plain" className="unlocks__all" aria-expanded={all} onClick={() => setAll(!all)}>
              {all ? 'Show less' : `Show all ${unlocks.length}`}
            </Button>
          </li>
        )}
      </ul>
    </div>
  );
}
