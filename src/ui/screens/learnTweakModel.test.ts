import { describe, expect, it } from 'vitest';
import { waveRoles } from './learnTweakModel';

describe('waveRoles', () => {
  it('試した線は faint、いまの線は main、試していない線は描かない', () => {
    expect(waveRoles(3, new Set([0, 2]), 2, false)).toEqual(['faint', null, 'main']);
  });
  it('済んで戻ったときは最初が main、残りは faint', () => {
    expect(waveRoles(3, new Set([0, 1, 2]), 0, true)).toEqual(['main', 'faint', 'faint']);
  });
});
