import { useState } from 'react';
import { percent, skillPicture } from '../../app/feedback';
import { useLive } from '../../app/live';
import { capePicture } from '../../app/names';
import { useGame } from '../../app/store';
import { unlockName, unlockPicture } from '../../app/unlocks';
import {
  ALL_STARS,
  CAPE_STARS,
  CARRY,
  GREAT_CAPES,
  MASTERS,
  DUNGEON_IDS,
  SKILL_IDS,
  SKILLS,
  unlocksOf,
  type SkillId,
} from '../../core/data';
import { capeName, type FeatState } from '../../core/rules/mastery';
import { carryWith, levelOf, weaponSkill, workSpeed, workYield } from '../../core/rules/skills';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { beside, Leafing } from './Leafing';
import { Prize } from './Prize';

const number = (n: number) => n.toLocaleString('en');

export function Skills() {
  const open = useGame((s) => s.menu.skill);
  return open ? <SkillPage key={open} id={open} /> : <SkillList />;
}

function SkillList() {
  const { hunts, xp, mastery } = useLive((g) => g.player);
  const begun = SKILL_IDS.filter((id) => xp[id] > 0);
  const left = SKILL_IDS.length - begun.length;
  const masters = mastery.masters.length;
  return (
    <>
      {begun.map((id) => (
        <SkillRow key={id} id={id} />
      ))}
      {left > 0 && (
        <p className="note">
          {begun.length === 0
            ? 'You get better at everything you do'
            : `${left} more ${left === 1 ? 'skill waits' : 'skills wait'} until you try something new`}
        </p>
      )}
      {masters > 0 && (
        <div className={`gift ${masters === SKILL_IDS.length ? 'gift--has' : ''}`}>
          <Picture id={capePicture('keeper')} />
          <span>
            <b>{GREAT_CAPES.keeper.title}</b>
            <small>Master every skill for the cape of the keeper</small>
          </span>
          <i>
            {masters} of {SKILL_IDS.length}
          </i>
        </div>
      )}
      {hunts.conquered.length > 0 && (
        <p className="note">
          {hunts.conquered.length} of {DUNGEON_IDS.length} dungeons beaten
        </p>
      )}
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
  if (hits) return `${hits} ${percent(weaponSkill(xp) - 1)} harder`;
  if (id === 'carrying')
    return `Your backpack holds ${carryWith(xp)}, and ${CARRY.perLevel} more with every level`;
  if (id !== 'woodcutting' && id !== 'mining') return SKILLS[id].gives;
  const [faster, more] = [workSpeed(xp) - 1, workYield(xp) - 1];
  if (!faster) return SKILLS[id].gives;
  return `You work ${percent(faster)} faster${more ? `, and get ${percent(more)} more` : ''}`;
}

/** Stars for the feats of a skill. */
function Stars({ n }: { n: number }) {
  return (
    <span className="stars" role="img" aria-label={`${n} of ${ALL_STARS} stars`}>
      {Array.from({ length: ALL_STARS }, (_, i) => (
        <Icon key={i} name="star" className={i < n ? '' : 'stars__empty'} />
      ))}
    </span>
  );
}

/** One skill in the list, with the next thing that it opens. A tap shows everything about it. */
function SkillRow({ id }: { id: SkillId }) {
  const { xp, mastery, book } = useLive((g) => g.player);
  const showMenu = useGame((s) => s.showMenu);
  const { level, progress } = levelOf(xp[id]);
  const next = unlocksOf(id).find((unlock) => unlock.level > level);
  const feat = mastery.nextFeat(id);
  const waits = book.waits(`${id}:3`) || book.waits(`${id}:5`);
  return (
    <Button look="plain" className="skill-row" onClick={() => showMenu({ tab: 'skills', skill: id })}>
      <span className="skill-row__picture">
        <Picture id={skillPicture(id)} />
        {waits && <i className="dot" />}
      </span>
      <b>
        {SKILLS[id].name} {level}
      </b>
      <Stars n={mastery.stars(id)} />
      <span className="bar">
        <i style={{ width: `${progress * 100}%` }} />
      </span>
      <small>
        {next
          ? `Level ${next.level} opens: ${unlockName(next)}`
          : feat
            ? `Next star: ${feat.text}`
            : MASTERS[id]}
      </small>
      <Icon name="forward" className="skill-row__more" />
    </Button>
  );
}

function SkillPage({ id }: { id: SkillId }) {
  const { xp, mastery } = useLive((g) => g.player);
  const player = useGame((s) => s.game.player);
  const showMenu = useGame((s) => s.showMenu);
  const begun = SKILL_IDS.filter((skill) => xp[skill] > 0 || skill === id);
  const { level, progress } = levelOf(xp[id]);
  const stars = mastery.stars(id);
  const isMaster = stars === ALL_STARS;
  // It stays in its place when they are picked up.
  const [waits] = useState(() => player.book.waits(`${id}:3`) || player.book.waits(`${id}:5`));
  const wears = useLive((g) => g.player.items.cape === id);
  const wear = (
    <Button
      look={wears ? 'sand' : 'gold'}
      cue={null}
      className="prize__wear"
      onClick={() => player.wearCape(wears ? null : id)}
    >
      {wears ? 'Take off' : 'Wear it'}
    </Button>
  );
  return (
    <div className="skill-page">
      <Leafing
        to="all skills"
        name={SKILLS[id].name}
        onBack={() => showMenu({ tab: 'skills' })}
        onTurn={(by) => showMenu({ tab: 'skills', skill: beside(begun, id, by) })}
      />
      <header>
        <Picture id={skillPicture(id)} />
        <p>
          <b>Level {level}</b>
          <span className="bar">
            <i style={{ width: `${progress * 100}%` }} />
          </span>
          <small>{givesNow(id, xp[id])}</small>
        </p>
      </header>
      {/* Gems to pick up come before what is already known. */}
      {!waits && <Opens id={id} level={level} />}
      <section>
        <h3>
          {isMaster ? MASTERS[id] : 'Mastery'}
          <Stars n={stars} />
        </h3>
        <ul className="feats">
          {mastery.feats(id).map((feat) => (
            <Feat key={feat.text} feat={feat} />
          ))}
        </ul>
        <Prize
          id={`${id}:${CAPE_STARS}`}
          picture={capePicture(id)}
          title={capeName(id, false)}
          text={stars < CAPE_STARS ? `For any ${CAPE_STARS} stars` : 'Show what you are good at'}
        >
          {isMaster ? undefined : wear}
        </Prize>
        <Prize
          id={`${id}:${ALL_STARS}`}
          picture={capePicture(id, true)}
          title={capeName(id)}
          text={`${isMaster ? '' : 'For all stars. '}With a banner to build, and the title “${MASTERS[id]}”`}
        >
          {wear}
        </Prize>
      </section>
      {waits && <Opens id={id} level={level} />}
    </div>
  );
}

function Feat({ feat: { text, count, of, done } }: { feat: FeatState }) {
  return (
    <li className={done ? 'feat feat--done' : 'feat'}>
      <Icon name="star" />
      <span>{text}</span>
      {!done && (
        <>
          <span className="bar">
            <i style={{ width: `${(count / of) * 100}%` }} />
          </span>
          <small>
            {number(count)} / {number(of)}
          </small>
        </>
      )}
    </li>
  );
}

/** What the levels open. Closed things show their level, and a tap says what something is. */
function Opens({ id, level }: { id: SkillId; level: number }) {
  const unlocks = unlocksOf(id);
  const next = unlocks.findIndex((unlock) => unlock.level > level);
  const [picked, setPicked] = useState(next < 0 ? unlocks.length - 1 : next);
  const chosen = unlocks[picked];
  if (!chosen) return null;
  return (
    <section>
      <h3>What it opens</h3>
      <p className="opens__name" role="status">
        <b>{unlockName(chosen)}</b>
        {chosen.level <= level ? 'Open' : `Level ${chosen.level}`}
      </p>
      <ul className="unlocks">
        {unlocks.map((unlock, i) => {
          const isOpen = unlock.level <= level;
          const name = unlockName(unlock);
          return (
            <li key={name}>
              <Button
                look="plain"
                className={isOpen ? 'unlock' : 'unlock unlock--closed'}
                aria-pressed={i === picked}
                aria-label={`${name}, ${isOpen ? 'open' : `opens at level ${unlock.level}`}`}
                onClick={() => setPicked(i)}
              >
                <Picture id={unlockPicture(unlock)} />
                <i>{isOpen ? <Icon name="check" /> : unlock.level}</i>
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
