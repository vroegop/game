import { describe, expect, it } from 'vitest';
import { scaleFor } from './scale';

describe('the size of the interface', () => {
  it('is as designed on a large phone, a tablet and a desktop', () => {
    expect(scaleFor(430, 932)).toBe(1);
    expect(scaleFor(820, 1180)).toBe(1);
    expect(scaleFor(1920, 1080)).toBe(1);
  });
  it('shrinks with a page that is narrow, or low because of the bars of a browser', () => {
    // A OnePlus 12R in Chrome.
    expect(scaleFor(360, 696)).toBe(0.84);
    expect(scaleFor(412, 750)).toBe(0.9);
  });
  it('stays large enough to read and to tap', () => {
    expect(scaleFor(280, 500)).toBe(0.7);
  });
});
