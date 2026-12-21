import { describe, expect, it } from 'vitest';
import { pageWindow } from './pager';

describe('pageWindow', () => {
  it('shows every page when there are few', () => {
    expect(pageWindow(0, 5)).toEqual([0, 1, 2, 3, 4]);
  });

  it('keeps the first and last page and marks the gaps', () => {
    expect(pageWindow(10, 30)).toEqual([0, null, 8, 9, 10, 11, 12, null, 29]);
  });

  it('does not mark a gap next to the edges', () => {
    expect(pageWindow(0, 10)).toEqual([0, 1, 2, null, 9]);
    expect(pageWindow(3, 10)).toEqual([0, 1, 2, 3, 4, 5, null, 9]);
    expect(pageWindow(4, 10)).toEqual([0, 1, 2, 3, 4, 5, 6, null, 9]);
  });
});
