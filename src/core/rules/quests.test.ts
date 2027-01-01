import { describe, expect, it } from 'vitest';
import { CALM_UNTIL, CHAPTERS, QUEST_IDS, QUEST_PATH, questInfo } from '../data';
import { newQuests, Quests } from './quests';

const FIRST_DAY = ['flint', 'tree', 'pick', 'stone', 'room', 'bed', 'chest', 'sleep'] as const;
const afterFirstDay = () => {
  const quests = new Quests();
  for (const id of FIRST_DAY) quests.finish(id);
  return quests;
};

describe('Quests', () => {
  it('give one thing to do at a time on the first day', () => {
    const quests = new Quests();
    for (const id of FIRST_DAY) {
      expect(quests.firstDay).toBe(true);
      expect(quests.open).toEqual([id]);
      expect(quests.pinned).toBe(id);
      quests.finish(id);
    }
    expect(quests.firstDay).toBe(false);
    expect(quests.pinned).toBe('smelt');
    expect(new Set(quests.open.map((id) => questInfo(id).group)).size).toBe(6);
  });

  it('count what was done before they opened', () => {
    const quests = new Quests();
    quests.hit('chest');
    expect(quests.ready).toEqual([]);
    for (const id of ['flint', 'tree', 'pick', 'stone', 'room', 'bed'] as const) quests.finish(id);
    expect(quests.ready).toEqual(['chest']);
    expect([quests.reached('stone'), quests.reached('rubble')]).toEqual([true, false]);
  });

  it('stay pinned until they are done, whatever else gets done', () => {
    const quests = afterFirstDay();
    quests.pin('armor');
    expect(quests.pinned).toBe('smelt');
    quests.pin('string');
    quests.finish('rubble');
    expect(quests.pinned).toBe('string');
    quests.finish('string');
    expect(quests.pinned).toBe('smelt');
  });

  it('suggest progression first, and the rest only after it', () => {
    const quests = afterFirstDay();
    quests.hit('iron');
    quests.hit('meet');
    quests.hit('home:wren');
    quests.hit('home:runa');
    quests.hit('forge:steel');
    for (const id of ['lighthouse', 'mill', 'oak', 'mine', 'wreck'] as const) quests.hit(`found:${id}`);
    for (const id of QUEST_PATH) {
      expect(quests.pinned).toBe(id);
      quests.finish(id);
    }
    expect(QUEST_PATH).not.toContain(quests.pinned);
    expect(quests.pinned).not.toBe('beyond');
  });

  it('lead to a landmark and a helper before the dungeons', () => {
    const order = (id: (typeof QUEST_PATH)[number]) => QUEST_PATH.indexOf(id);
    for (const id of ['mendLighthouse', 'helper', 'mendMill', 'sail'] as const) {
      expect(order(id)).toBeGreaterThan(order('forge'));
      expect(order(id)).toBeLessThan(order('rubble'));
    }
    // Only a helper can rebuild something.
    expect(order('helper')).toBeLessThan(order('mendLighthouse'));
    // The lighthouse is a goal before anyone found it.
    expect(afterFirstDay().isOpen('mendLighthouse')).toBe(true);
    expect(afterFirstDay().isOpen('mendOak')).toBe(false);
  });

  it('lead to a field soon after the first copper tool, and long before armour', () => {
    const quests = afterFirstDay();
    for (const id of ['smelt', 'forge'] as const) quests.finish(id);
    // The first neighbour comes first, and whoever wants the hoe now finds it right there.
    expect(quests.pinned).toBe('embers');
    expect(quests.offered).toEqual(['village', 'hoe']);
    for (const id of ['embers', 'hearth', 'meetPoppy', 'homePoppy'] as const) quests.finish(id);
    expect(quests.pinned).toBe('hoe');
    quests.finish('hoe');
    expect(quests.pinned).toBe('field');
    expect(QUEST_PATH.indexOf('soup')).toBeLessThan(QUEST_PATH.indexOf('armor'));
  });

  it('come a chapter at a time, with at most two others, until the player knows the game', () => {
    const quests = new Quests();
    quests.hit('meet');
    CHAPTERS.forEach((chapter, i) => {
      for (const id of chapter.quests) {
        expect(quests.chapter).toBe(i);
        expect(quests.pinned).toBe(id);
        expect(quests.offered.length).toBeLessThanOrEqual(2);
        expect(quests.offered).not.toContain(id);
        expect(quests.calm).toBe(i < CALM_UNTIL);
        // On the first day there is nothing else.
        if (!i) expect(quests.offered).toEqual([]);
        quests.finish(id);
      }
    });
    expect([quests.chapter, quests.calm, quests.offered]).toEqual([null, false, []]);
    expect(quests.open.length).toBeGreaterThan(10);
  });

  it('keep the way back to the chapter while the player follows another', () => {
    const quests = afterFirstDay();
    quests.pin('landmarks');
    expect(quests.offered).toEqual(['smelt', 'meet']);
  });

  it('are all open at once for who knows the game already', () => {
    const quests = new Quests({ ...newQuests(), done: [...FIRST_DAY, 'smelt', 'forge'], free: true });
    expect([quests.chapter, quests.calm, quests.inChapter(4)]).toEqual([null, false, true]);
    expect(quests.save().free).toBe(true);
  });

  it('show something else while a helper works on the followed one', () => {
    const quests = afterFirstDay();
    quests.pin('rubble');
    quests.wait('rubble');
    expect(quests.pinned).toBe('smelt');
    for (const id of QUEST_PATH) if (id !== 'rubble' && quests.isOpen(id)) quests.finish(id);
    expect(quests.pinned).not.toBe('rubble');
  });

  it('open the trees with the first seed', () => {
    const quests = afterFirstDay();
    expect(quests.isOpen('plant')).toBe(false);
    quests.hit('seed');
    expect(quests.isOpen('plant')).toBe(true);
    for (let i = 0; i < 5; i++) quests.hit('plant');
    expect(quests.ready).toEqual(['plant']);
  });

  it('count dungeons by the hardest one, and never run out', () => {
    const quests = new Quests({ ...newQuests(), done: QUEST_IDS.filter((id) => id !== 'beyond') });
    quests.hit('dungeon', 4);
    quests.hit('dungeon', 2);
    expect(quests.times('dungeon')).toBe(4);
    for (const n of [1, 2]) {
      expect(quests.current).toMatchObject({ id: 'beyond', of: n, count: n - 1 });
      expect(quests.ready).toEqual([]);
      quests.hit('delves');
    }
  });

  it('name a few good next steps, without the one that is followed or what a helper does', () => {
    const quests = afterFirstDay();
    const [first, ...rest] = quests.suggested;
    expect(rest).toHaveLength(2);
    expect(quests.suggested).not.toContain(quests.pinned);
    quests.wait(first!);
    expect(quests.isWaiting(first!)).toBe(true);
    expect(quests.suggested).not.toContain(first);
    quests.goOn(first!);
    expect(quests.suggested[0]).toBe(first);
  });

  it('remember in which order they were done', () => {
    expect(afterFirstDay().done).toEqual(FIRST_DAY);
  });
});
