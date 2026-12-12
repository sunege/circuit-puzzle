// 実験室のグラフの表示の状態の初期値(T295・T300): 回路例が決めるグラフの種類と、XY の「縦横をそろえる」。
import { describe, expect, it } from 'vitest';
import { DEFAULT_LAB_VIEW } from '../labView';
import { createLabScope } from './labScope';

describe('createLabScope の初期値', () => {
  it('何も渡さなければ既定(波形・縦横をそろえない)', () => {
    expect(createLabScope(() => {}, 2).get()).toBe(DEFAULT_LAB_VIEW);
  });
  it('グラフの種類だけ渡すと、その種類で縦横はそろえない(トレーサーの回路例)', () => {
    expect(createLabScope(() => {}, 2, 'iv').get()).toMatchObject({ mode: 'iv', xySquare: false, xyHalf: 6 });
  });
  it('XY と縦横をそろえるを渡すと、どちらもオン(お絵かきの回路例)。範囲は既定の ±6 V', () => {
    expect(createLabScope(() => {}, 2, 'xy', true).get()).toMatchObject({ mode: 'xy', xySquare: true, xyHalf: 6 });
  });
});
