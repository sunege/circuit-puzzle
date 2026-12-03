import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../store';
import type { AppState } from '../state';
import { completeLessonPass } from './lessonPassBanner';

const make = (learn: boolean) =>
  createStore({ learn: learn ? { lessonId: '6-1', card: 3, done: [] } : null } as unknown as AppState);

describe('completeLessonPass(T178)', () => {
  it('今のカードを済みにして、帯を出す', () => {
    const store = make(true);
    const show = vi.fn();
    completeLessonPass(store, show);
    expect(store.getState().learn?.done).toEqual([3]);
    expect(show).toHaveBeenCalledOnce();
  });
  it('learn がなくても帯は出す', () => {
    const show = vi.fn();
    completeLessonPass(make(false), show);
    expect(show).toHaveBeenCalledOnce();
  });
});
