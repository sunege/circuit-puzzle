import { describe, expect, it } from 'vitest';
import { costText, showsCost } from './costLine';
import type { StageDef } from '../stages/types';

describe('costText', () => {
  it('「いまのコスト N / 想定解 M コイン」。想定解以下なら ok', () => {
    expect(costText(10, 10)).toEqual({ text: 'いまのコスト 10 / 想定解 10 コイン', ok: true });
    expect(costText(25, 15)).toEqual({ text: 'いまのコスト 25 / 想定解 15 コイン', ok: false });
    expect(costText(0, 15).ok).toBe(true);
  });
});

describe('showsCost', () => {
  const st = (o: Partial<StageDef>): StageDef => o as StageDef;
  it('単元の面・実験室・ブラックボックスでは出さない(T179)', () => {
    expect(showsCost(st({}))).toBe(true);
    expect(showsCost(st({ lesson: true }))).toBe(false);
    expect(showsCost(st({ lab: true }))).toBe(false);
    expect(showsCost(st({ blackBox: {} as StageDef['blackBox'] }))).toBe(false);
  });
});
