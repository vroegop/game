import { describe, expect, it } from 'vitest';
import { deviceOf, reportText } from './reportText';

describe('the feedback of a player', () => {
  it('names the phone, in the app and in a browser', () => {
    const app = 'Mozilla/5.0 (Linux; Android 15; CPH2609 Build/AP3A.240617.008; wv) AppleWebKit/537.36';
    expect(deviceOf(app)).toBe('Android 15, CPH2609');
    expect(deviceOf('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36')).toBe('Android 10, K');
    expect(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit')).toBe(
      'Macintosh; Intel Mac OS X 10_15_7',
    );
  });
  it('starts with the words of the player', () => {
    expect(reportText('unclear', '  Where is the copper? \n', ['Version 1', 'Day 2'])).toBe(
      'Campfire Isles: unclear\n\nWhere is the copper?\n\nVersion 1\nDay 2',
    );
  });
});
