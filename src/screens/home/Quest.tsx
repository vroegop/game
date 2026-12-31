import { useEffect } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { CROPS, entries, GOODS, pieceInfo, SKILLS, type SkillId } from '../../core/data';
import type { Step } from '../../core/home/guide';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Picture } from '../../ui/Picture';
import { Ring } from '../../ui/Ring';

/** After the first copper tool the arrow in the world shows this long. */
const ARROW_MS = 9_000;

/** The pinned quest, and what to do for it right now. A tap opens the list. */
export function Quest() {
  const { quests } = useLive((g) => g.player);
  const open = useGame((s) => s.questOpen);
  const openSheet = useGame((s) => s.openSheet);
  const news = useGame((s) => s.questNews);
  const { id, icon, text, count, of } = quests.current;
  useEffect(() => useGame.setState({ questOpen: true }), [id, count]);
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => useGame.setState({ questOpen: false }), ARROW_MS);
    return () => window.clearTimeout(timer);
  }, [open, id, count]);
  const counted = of > 1 && !id.startsWith('wave') && id !== 'beyond';
  return (
    <>
      <Button
        key={id}
        look="plain"
        cue="open"
        className={`quest ${count >= of ? 'quest--done' : ''}`}
        aria-label={`Current quest: ${text}`}
        onClick={() => openSheet('quests')}
      >
        <Ring part={count / of}>
          <Picture id={icon} />
          {news && <i className="dot" />}
        </Ring>
        <span className="quest__text">
          <b>
            {text}
            {counted && (
              <small>
                {' '}
                {count}/{of}
              </small>
            )}
          </b>
        </span>
      </Button>
      <NextStep />
    </>
  );
}

/** Under the quest: what is still missing, or where to go with it. Until the first copper tool there is always a hint. */
function NextStep() {
  const step = useLive((g) => g.home.guide.next().step);
  const { current, learning } = useLive((g) => g.player.quests);
  if (current.count >= current.of) return null;
  if (!step && !learning) return null;
  return (
    <p key={step ? step.do : current.id} className="next-step">
      {step ? <Words step={step} /> : current.hint}
    </p>
  );
}

/** What to do for a skill that something else waits for. */
const TRAINING: Partial<Record<SkillId, string>> = {
  woodcutting: 'Fell trees',
  mining: 'Break rocks',
  smelting: 'Melt bars',
  smithing: 'Forge nails',
  carrying: 'Fell, mine and haul',
};
function Words({ step }: { step: Step }) {
  switch (step.do) {
    case 'get':
      return (
        <>
          Get <Cost goods={step.goods} later named={entries(step.goods).length < 3} />
        </>
      );
    case 'build':
      return `Tap Build: ${pieceInfo(step.piece).name.toLowerCase()}`;
    case 'stow':
      return step.in === 'chest'
        ? 'Your backpack is full. Walk past a chest'
        : 'Your backpack is full. Go on board';
    case 'grow':
      return `Make more room for ${GOODS[step.good].name.toLowerCase()} at the chest`;
    case 'goHome':
      return 'Go back to your camp to build';
    case 'bring':
      return `Bring it to the ${step.to === 'greatfire' ? 'Great Fire' : step.to}`;
    case 'smelt':
      return `Tap the ${GOODS[step.bar].name.toLowerCase()}`;
    case 'wait':
      return `The ${step.at} is working`;
    case 'enlarge':
      return 'Tap the larger furnace';
    case 'sow':
      return `Choose ${GOODS[step.crop].name.toLowerCase()} at your field`;
    case 'replant':
      return `Plant ${GOODS[step.crop].name.toLowerCase()} for more seeds`;
    case 'wild':
      return `Look for wild ${GOODS[step.crop].name.toLowerCase()}`;
    case 'farm':
      return 'Stand beside your field';
    case 'fill':
      return 'Fill your watering can at the water';
    case 'ripen':
      return 'It grows now. Come back later';
    case 'learn':
      return `Opens at ${SKILLS.farming.name.toLowerCase()} level ${CROPS[step.crop].level}`;
    case 'grind':
      return step.isOpen ? 'Tap the flour' : 'Bring your wheat to the red mill';
    case 'cook':
      return `Cook ${GOODS[step.meal].name.toLowerCase()} at a campfire`;
    case 'eat':
      return 'Eat it with the button below';
    case 'forge':
      return 'Go to the anvil';
    case 'train':
      return `${TRAINING[step.skill] ?? 'Practise'} until ${SKILLS[step.skill].name.toLowerCase()} ${step.level}`;
    case 'nails':
      return 'Forge nails at the anvil';
    case 'open':
      return `${pieceInfo(step.piece).name}: ${step.lock.toLowerCase()}`;
    case 'nearWater':
      return 'Tap Build, and place a house by the water';
    case 'welcome':
      return `It waits for ${step.folk} more ${step.folk === 1 ? 'neighbour' : 'neighbours'}`;
  }
}
