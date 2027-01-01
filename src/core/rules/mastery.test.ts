import { describe, expect, it } from 'vitest';
import { ALL_STARS, CAPE_STARS, MASTERY, SKILL_IDS, SKILLS, UNLOCKS, type Feat, type SkillId } from '../data';
import { Emitter } from '../events';
import type { GameEvents } from '../gameEvents';
import { newPlayer, Player } from '../player';
import { Timers } from '../sim/timers';
import { capeName, capeTitle } from './mastery';
import { xpAfter } from './skills';

function start() {
  const events = new Emitter<GameEvents>();
  const player = new Player(newPlayer(), events, new Timers());
  const won: GameEvents['starWon'][] = [];
  events.on('starWon', (star) => won.push(star));
  const reach = (skill: SkillId, level: number) => {
    let needed = -player.xp[skill];
    for (let i = 1; i < level; i++) needed += xpAfter(i);
    player.gain(skill, needed);
  };
  const finish = (skill: SkillId) => {
    for (const feat of MASTERY[skill] as readonly Feat[])
      if ('level' in feat) reach(skill, feat.level);
      else player.reach(feat.deed, feat.of);
  };
  return { player, won, reach, finish, events };
}

describe('Mastery', () => {
  it('starts with a level in the middle and ends behind the last thing that the skill opens', () => {
    for (const skill of SKILL_IDS) {
      const feats = MASTERY[skill] as readonly Feat[];
      const levels = feats.flatMap((feat) => ('level' in feat ? [feat.level] : []));
      const last = Math.max(0, ...UNLOCKS.filter((u) => u.skill === skill).map(({ level }) => level));
      expect([levels.length, feats.length], skill).toEqual([2, ALL_STARS]);
      expect(levels[1]!, skill).toBeGreaterThan(levels[0]!);
      expect(levels[1]!, skill).toBeGreaterThanOrEqual(last);
    }
  });

  it('gives a star for each feat, a cape for three and the cape of a master for five', () => {
    const { player, won, reach } = start();
    player.reach('tree', 299);
    expect(player.mastery.stars('woodcutting')).toBe(0);
    player.reach('tree');
    player.reach('plant', 30);
    expect(won.map(({ stars }) => stars)).toEqual([1, 2]);
    expect(player.hasCape('woodcutting')).toBe(false);
    reach('woodcutting', 30);
    expect(won.at(-1)).toEqual({ skill: 'woodcutting', stars: CAPE_STARS, before: 2 });
    expect(player.wearCape('woodcutting')).toBe(true);
    expect(player.cape).toEqual({ id: 'woodcutting', isMaster: false });
    player.reach('starwood', 25);
    reach('woodcutting', 65);
    expect(player.cape).toEqual({ id: 'woodcutting', isMaster: true });
    expect([capeName('woodcutting'), capeTitle('woodcutting', true)]).toEqual([
      'Master’s cape of woodcutting',
      'Master woodcutter',
    ]);
    expect(player.quests.times('masters')).toBe(1);
  });

  it('puts on no cape that was not earned, and takes one off again', () => {
    const { player, finish } = start();
    expect([player.wearCape('magic'), player.wearCape('keeper'), player.cape]).toEqual([false, false, null]);
    finish('magic');
    expect(player.wearCape('magic')).toBe(true);
    player.wearCape(null);
    expect(player.cape).toBeNull();
  });

  it('gives the cape of the keeper to whoever mastered everything', () => {
    const { player, finish } = start();
    for (const skill of SKILL_IDS) {
      expect(player.hasCape('keeper')).toBe(false);
      finish(skill);
      expect(player.mastery.isMaster(skill), SKILLS[skill].name).toBe(true);
    }
    expect(player.hasCape('keeper')).toBe(true);
    expect(player.mastery.closest).toBeNull();
  });

  it('gives gems once for each prize', () => {
    const { player, finish } = start();
    finish('fishing');
    const { gems } = player.stock;
    expect(player.book.waiting).toEqual(['fishing:3', 'fishing:5']);
    expect([player.takePrize('fishing:3'), player.takePrize('fishing:3')]).toEqual([true, false]);
    expect(player.takePrize('cooking:3')).toBe(false);
    expect(player.stock.gems).toBe(gems + 20);
  });

  it('points at the skill that is closest', () => {
    const { player } = start();
    player.reach('plant', 24);
    player.reach('tree', 290);
    expect(player.mastery.closest).toBe('woodcutting');
    expect(player.mastery.nextFeat('woodcutting')).toMatchObject({ count: 290, of: 300 });
  });
});
