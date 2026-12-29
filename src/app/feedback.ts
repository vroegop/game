import type { PictureId } from '../assets/pictures';
import {
  DAY,
  GOODS,
  SKILLS,
  TIERS,
  FORGE,
  type GearId,
  type LooseId,
  type SkillId,
  type Tier,
} from '../core/data';
import type { Emitter } from '../core/events';
import type { GameEvents, HintId, Refusal } from '../core/gameEvents';
import { isBossWave, givesBoost, stageOf } from '../core/rules/waves';
import { audio, type SoundCue } from '../platform/audio';
import { haptic, type HapticCue } from '../platform/haptics';
import { cheer, got, note, say } from './messages';
import { useGame } from './store';

/** What the player hears and feels. Most events need no more than this. */
const CUES: Partial<Record<keyof GameEvents, readonly [SoundCue, HapticCue?]>> = {
  treeHit: ['chop', 'light'],
  treeFalls: ['creak'],
  treeDown: ['crash', 'heavy'],
  rockHit: ['rock', 'light'],
  rockBreaks: ['crumble', 'heavy'],
  hint: ['no'],
  refused: ['no', 'medium'],
  forgeBlow: ['forge', 'medium'],
  furnaceFed: ['fire'],
  barsDone: ['fire'],
  gemsSpent: ['gem', 'light'],
  ghostMoved: ['snap', 'light'],
  pieceMoved: ['build', 'light'],
  pieceTaken: ['crumble', 'light'],
  chestGrown: ['level', 'success'],
  seedPlanted: ['build', 'light'],
  gateFed: ['thud', 'light'],
  gateOpened: ['portal', 'success'],
  gateEntered: ['portal', 'medium'],
  goalDone: ['perfect'],
  levelUp: ['level', 'success'],
  boostTaken: ['level'],
  foeRises: ['crumble'],
  foeWarns: ['warn'],
  gemPicked: ['gem', 'light'],
  heroHurt: ['hurt', 'heavy'],
};
const REFUSALS: Record<Refusal, [string, string]> = {
  'chest-full': ['Storage capacity reached', 'Build something, or make the chest bigger'],
  'nothing-holds-more': ['Storage capacity reached', 'Build a chest to hold more'],
  'pack-full': ['Your backpack is full', 'Walk past the chest to empty it'],
};
const HINTS: Record<HintId, (tier: Tier) => [string, string]> = {
  'needs-axe': () => ['You need an axe', 'A stick and a piece of flint make one'],
  'needs-pickaxe': () => ['You need a pickaxe', 'Another stick and flint make one'],
  'needs-axe-first': () => ['You need a pickaxe', 'Make an axe first'],
  'needs-better-pickaxe': (tier) => [
    `You need ${tier === 3 ? 'an' : 'a'} ${TIERS[tier].toLowerCase()} pickaxe`,
    'Forge one at the anvil',
  ],
};

export const gearPicture = (gear: GearId, tier: Tier): PictureId =>
  gear === 'armor' ? 'armor3' : `${gear}${tier || 1}`;
export function skillPicture(skill: SkillId): PictureId {
  const { gear } = useGame.getState().game.player;
  switch (skill) {
    case 'woodcutting':
      return gearPicture('axe', gear.axe);
    case 'mining':
      return gearPicture('pick', gear.pick);
    case 'smithing':
      return 'anvil';
    case 'building':
      return 'hammer';
    case 'combat':
      return gear.sword === 3 ? 'sword3' : 'sword2';
  }
}
export const looseName = (what: LooseId) => (what === 'seed' ? 'Seed' : GOODS[what].name);
export const gearName = (gear: GearId, tier: Tier) => `${TIERS[tier]} ${FORGE[gear].name}`;

/** Events of the simulation in; sound, vibration and messages out. */
export function connectFeedback(events: Emitter<GameEvents>): void {
  for (const type of Object.keys(CUES) as (keyof GameEvents)[]) {
    const [sound, touch] = CUES[type]!;
    events.on(type, () => {
      audio.play(sound);
      if (touch) haptic(touch);
    });
  }
  connectHome(events);
  connectWild(events);
}

function connectHome(events: Emitter<GameEvents>): void {
  events.on('gained', ({ what, n }) => got(what, looseName(what), n));
  events.on('barStored', ({ bar }) => got(bar, GOODS[bar].name));
  events.on('pickedUp', () => {
    audio.playPickup();
    haptic('light');
  });
  events.on('tossed', ({ delay }) => window.setTimeout(() => audio.playPickup(), 320 + delay * 1000));
  events.on('refused', ({ why }) => say(...REFUSALS[why], { bad: true }));
  events.on('hint', ({ id, tier }) => say(...HINTS[id](tier)));
  events.on('levelUp', ({ skill, level }) => {
    const { trip } = useGame.getState().game;
    if (!trip) return note(skillPicture(skill), `${SKILLS[skill].name} level ${level}`);
    say(`${SKILLS[skill].name} level ${level}`, 'You hit 10% harder', { picture: skillPicture(skill) });
  });

  events.on('toolMade', ({ gear, tier }) =>
    proud(
      gearPicture(gear, tier),
      gearName(gear, tier),
      gear === 'axe' ? 'Walk up to a tree and let go' : 'Walk up to a rock and let go',
    ),
  );
  events.on('forged', ({ gear, tier }) =>
    proud(gearPicture(gear, tier), gearName(gear, tier), FORGE[gear].gives),
  );
  events.on('built', ({ piece }) => {
    window.setTimeout(() => {
      audio.play('build');
      haptic('medium');
    }, 170);
    if (piece.id === 'chest') proud('chest', 'Room for 30', 'Walk past the chest to empty your backpack');
  });
  events.on('chestGrown', ({ capacity }) =>
    say(`Your storage holds ${capacity}`, 'Backpack included', { picture: 'chest' }),
  );
  events.on('roomClosed', () => proud('house', 'A home!', 'Put a bed inside and a helper moves in'));
  events.on('helperMovedIn', ({ helper }) =>
    proud('bed', `${helper.name} moved in`, 'Helpers gather branches, also while you are away'),
  );
  events.on('gateOpened', () =>
    say('The gate is open', 'Your island stays safe while you fight', { picture: 'gate' }),
  );
  events.on('anvilOpened', () => useGame.getState().openSheet('anvil'));
  events.on('gateEntered', () => useGame.getState().dispatchScreen({ type: 'go', to: 'wild' }));
}
/** A big moment, with music. */
function proud(picture: PictureId, title: string, text: string): void {
  cheer(picture, title, text);
  audio.play('fanfare');
  haptic('success');
}

function connectWild(events: Emitter<GameEvents>): void {
  events.on('waveStarted', ({ wave }) => {
    const boss = isBossWave(wave);
    audio.play(boss ? 'roar' : 'horn');
    audio.setHeat(Math.min(1, 0.3 + wave * 0.08 + (boss ? 0.3 : 0)));
    if (boss) return say('The bone captain', 'Step out of the red before it falls');
    const tougher = wave > 1 && stageOf(wave) > stageOf(wave - 1);
    say(`Wave ${wave}`, tougher ? 'They are tougher now' : '');
  });
  events.on('waveBeaten', ({ wave }) => {
    audio.play('fanfare');
    audio.setHeat(0.1);
    if (!givesBoost(wave))
      say(`Wave ${wave} beaten`, wave === 1 ? 'Go on, or step into the gate to go home' : '');
  });
  events.on('swung', () => audio.play('swing'));
  events.on('perfectStrike', () => {
    audio.play('perfect');
    haptic('medium');
  });
  events.on('struck', () => {
    audio.play('hit');
    audio.play('bones');
    haptic('light');
  });
  events.on('foeStrikes', ({ foe }) => audio.play(foe.isBoss ? 'crash' : 'swing'));
  events.on('foeFalls', ({ foe }) => {
    if (!foe.isBoss) return;
    audio.play('crash');
    haptic('heavy');
  });
  events.on('tripEnded', ({ safe }) => {
    audio.setHeat(0);
    audio.play(safe ? 'portal' : 'hurt');
  });
}

/** Whether crickets sing instead of birds. */
export const isNight = () => {
  const hour = (useGame.getState().game.player.clock / DAY) % 1;
  return hour > 0.7 && hour < 0.95;
};
