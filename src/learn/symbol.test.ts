import { describe, expect, it } from 'vitest';
import { allChapters } from './chapters';
import { figure } from './validate';

const item = { part: 'resistor', label: '抵抗' };
const fig = (items: unknown[]): unknown => ({ kind: 'symbol', items });

describe('symbol の図の検証', () => {
  it('読める', () => {
    expect(figure(fig([item, { alt: 'resistor-box', label: '四角' }, { ground: true, label: 'GND' }]), 'f')).toMatchObject({ kind: 'symbol' });
    expect(figure(fig([{ part: 'acSource', wave: 'square', label: '信号源' }, { part: 'switch', closed: true, label: 'SW', pins: true }]), 'f')).toMatchObject({ kind: 'symbol' });
  });
  it('part・ground・alt はちょうど 1 つ', () => {
    expect(() => figure(fig([{ label: 'x' }]), 'f')).toThrow('ちょうど 1 つ');
    expect(() => figure(fig([{ part: 'resistor', ground: true, label: 'x' }]), 'f')).toThrow('ちょうど 1 つ');
    expect(() => figure(fig([{ part: 'nothing', label: 'x' }]), 'f')).toThrow('部品の種類');
  });
  it('wave は acSource、closed は switch だけ', () => {
    expect(() => figure(fig([{ part: 'resistor', wave: 'sine', label: 'x' }]), 'f')).toThrow('acSource');
    expect(() => figure(fig([{ part: 'resistor', closed: true, label: 'x' }]), 'f')).toThrow('switch');
  });
  it('items は 1〜4 個', () => {
    expect(() => figure(fig([]), 'f')).toThrow('1〜4');
    expect(() => figure(fig([item, item, item, item, item]), 'f')).toThrow('1〜4');
  });
  it('全章のデータに symbol の図が 18 枚ある', () => {
    let n = 0;
    for (const c of allChapters()) for (const l of c.lessons) for (const card of l.cards) if ('figure' in card && card.figure?.kind === 'symbol') n++;
    expect(n).toBe(18);
  });
});
