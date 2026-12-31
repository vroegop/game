import { describe, expect, it } from 'vitest';
import { QUEST_IDS, QUEST_PATH, questInfo } from '../data';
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
    expect([quests.reached('stone'), quests.reached('gate')]).toEqual([true, false]);
  });

  it('stay pinned until they are done, whatever else gets done', () => {
    const quests = afterFirstDay();
    quests.pin('armor');
    expect(quests.pinned).toBe('smelt');
    quests.pin('string');
    quests.finish('gate');
    expect(quests.pinned).toBe('string');
    quests.finish('string');
    expect(quests.pinned).toBe('smelt');
  });

  it('suggest progression first, and the rest only after it', () => {
    const quests = afterFirstDay();
    quests.hit('iron');
    quests.hit('meet');
    quests.hit('home:wren');
    quests.hit('forge:steel');
    for (const id of ['lighthouse', 'mill', 'oak', 'mine', 'wreck'] as const) quests.hit(`found:${id}`);
    for (const id of QUEST_PATH) {
      expect(quests.pinned).toBe(id);
      quests.finish(id);
    }
    expect(QUEST_PATH).not.toContain(quests.pinned);
    expect(quests.pinned).not.toBe('beyond');
  });

  it('lead to a landmark and a helper before the Wildlands', () => {
    const order = (id: (typeof QUEST_PATH)[number]) => QUEST_PATH.indexOf(id);
    for (const id of ['mendLighthouse', 'helper', 'mendMill', 'sail'] as const) {
      expect(order(id)).toBeGreaterThan(order('forge'));
      expect(order(id)).toBeLessThan(order('gate'));
    }
    // Only a helper can rebuild something.
    expect(order('helper')).toBeLessThan(order('mendLighthouse'));
    // The lighthouse is a goal before anyone found it.
    expect(afterFirstDay().isOpen('mendLighthouse')).toBe(true);
    expect(afterFirstDay().isOpen('mendOak')).toBe(false);
  });

  it('lead to a field right after the first copper tool, and long before armour', () => {
    const quests = afterFirstDay();
    for (const id of ['smelt', 'forge'] as const) quests.finish(id);
    expect(quests.pinned).toBe('hoe');
    quests.finish('hoe');
    expect(quests.pinned).toBe('field');
    expect(QUEST_PATH.indexOf('soup')).toBeLessThan(QUEST_PATH.indexOf('armor'));
  });

  it('show something else while a helper works on the followed one', () => {
    const quests = afterFirstDay();
    quests.pin('gate');
    quests.wait('gate');
    expect(quests.pinned).toBe('smelt');
    for (const id of QUEST_PATH) if (id !== 'gate' && quests.isOpen(id)) quests.finish(id);
    expect(quests.pinned).not.toBe('gate');
  });

  it('open the trees with the first seed', () => {
    const quests = afterFirstDay();
    expect(quests.isOpen('plant')).toBe(false);
    quests.hit('seed');
    expect(quests.isOpen('plant')).toBe(true);
    for (let i = 0; i < 5; i++) quests.hit('plant');
    expect(quests.ready).toEqual(['plant']);
  });

  it('count waves by the highest one, and never run out', () => {
    const quests = new Quests({ ...newQuests(), done: QUEST_IDS.filter((id) => id !== 'beyond') });
    quests.hit('wave', 12);
    quests.hit('wave', 3);
    expect(quests.current).toMatchObject({ id: 'beyond', of: 13, text: 'Beat wave 13' });
    expect(quests.ready).toEqual([]);
    quests.hit('wave', 13);
    expect(quests.current.of).toBe(14);
  });
});
