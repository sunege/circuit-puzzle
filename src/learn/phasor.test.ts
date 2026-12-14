import { describe, expect, it } from 'vitest';
import { PHASOR_SIZE, phasorLabel, phasorLayout, splitSubscript } from './phasor';
import type { PhasorLayout } from './phasor';
import type { PhasorFigure } from './types';
import { figure } from './validate';

const rc: PhasorFigure = {
  kind: 'phasor',
  arrows: [
    { re: 3, im: 0, label: 'V_R' },
    { re: 0, im: -4, from: 0, label: 'V_C' },
    { re: 3, im: -4, label: 'V', dot: true },
  ],
};
const unit: PhasorFigure = {
  kind: 'phasor',
  circle: 1,
  arrows: [{ re: 0.7071, im: 0.7071, label: 'P', proj: true }],
  arcs: [{ from: 're', to: 0, text: 'θ' }],
};

function expectInside(lay: PhasorLayout): void {
  const boxes = [...lay.arrows.map((a) => a.label), ...lay.arcs.flatMap((a) => (a.label ? [a.label] : [])), lay.axisNames.re, lay.axisNames.im].map((t) => t.box);
  const values = [...lay.arrows.flatMap((a) => [a.x0, a.y0, a.x1, a.y1]), ...boxes.flatMap((b) => [b.x0, b.y0, b.x1, b.y1])];
  for (const v of values) {
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(PHASOR_SIZE);
  }
}

/** 弧の d から、始点・終点の y と回る向き(sweep 0 が反時計回り) */
function arcEnds(d: string): { y0: number; y1: number; sweep: number } {
  const n = d.split(/[ ]/).filter((t) => t !== 'M' && t !== 'A').map(Number);
  return { y0: n[1]!, sweep: n[6]!, y1: n[8]! };
}

describe('phasorLayout', () => {
  it('継ぎ足す矢印は前の矢印の先から始まり、縦横の縮尺が同じ', () => {
    const [a, b, c] = phasorLayout(rc).arrows as [PhasorLayout['arrows'][number], PhasorLayout['arrows'][number], PhasorLayout['arrows'][number]];
    expect(b.x0).toBeCloseTo(a.x1);
    expect(b.y0).toBeCloseTo(a.y1);
    expect(c.x1).toBeCloseTo(b.x1);
    expect(c.y1).toBeCloseTo(b.y1);
    expect(Math.hypot(c.x1 - c.x0, c.y1 - c.y0) / 5).toBeCloseTo((a.x1 - a.x0) / 3);
    expectInside(phasorLayout(rc));
  });

  it('円の上に矢印の先が乗り、弧は反時計回り', () => {
    const lay = phasorLayout(unit);
    const a = lay.arrows[0]!;
    expect(Math.hypot(a.x1 - lay.origin.x, a.y1 - lay.origin.y)).toBeCloseTo(lay.circle!, 1);
    const arc = arcEnds(lay.arcs[0]!.d);
    expect(arc.sweep).toBe(0);
    expect(arc.y1).toBeLessThan(arc.y0);
    expectInside(lay);
  });

  it('角が負なら時計回り', () => {
    const lay = phasorLayout({ ...rc, arcs: [{ from: 0, to: 1 }] });
    const arc = arcEnds(lay.arcs[0]!.d);
    expect(arc.sweep).toBe(1);
    expect(arc.y1).toBeGreaterThan(arc.y0);
    expect(lay.arcs[0]!.label).toBeNull();
  });

  it('目盛りは原点を除いて、図の中に並ぶ', () => {
    const lay = phasorLayout({ ...rc, ticks: 1 });
    expect(lay.ticks.filter((t) => t.axis === 're' && t.x > lay.origin.x)).toHaveLength(3); // 4 は図の端の外;
    expect(lay.ticks.filter((t) => t.axis === 'im' && t.y > lay.origin.y)).toHaveLength(4);
    for (const t of lay.ticks) expect(Math.hypot(t.x - lay.origin.x, t.y - lay.origin.y)).toBeGreaterThan(1);
  });

  it('長い札も図の中に収まる', () => {
    expectInside(phasorLayout({ kind: 'phasor', arrows: [{ re: 1, im: 0, label: 'あいうえおかきくけこさし' }, { re: -1, im: 0.2, label: 'V_abcdefgh' }] }));
  });

  it('下付きを分ける', () => {
    expect(splitSubscript('V_R')).toEqual(['V', 'R']);
    expect(splitSubscript('P')).toEqual(['P', '']);
  });

  it('読み上げは大きさと角', () => {
    expect(phasorLabel(rc)).toBe('フェーザ図: V_R(大きさ 3、角 0°)、V_C(大きさ 4、角 −90°)、V(大きさ 5、角 −53°)');
  });
});

describe('phasor の検証', () => {
  const check = (change: Record<string, unknown>): unknown => figure({ ...rc, ...change }, 'f');
  const a = { re: 1, im: 0, label: 'a' };

  it('正しい図はそのまま通る', () => {
    const fig = { ...unit, ticks: 0.5, axes: { re: 'Re', im: 'Im' }, caption: '単位円' };
    expect(figure(fig, 'f')).toEqual(fig);
    expect(figure(rc, 'f')).toEqual(rc);
    expect(check({ arrows: [{ ...a, label: 'V_abcdefghijk' }] })).toBeTruthy();
  });

  it.each([
    [{ arrows: [{ re: 0, im: 0, label: 'a' }] }, '長さが 0'],
    [{ arrows: [a, { ...a, from: 1 }] }, '自分より前'],
    [{ arcs: [{ from: 0, to: 0 }] }, 'from と to は違う'],
    [{ arcs: [{ from: 'im', to: 0 }] }, 'の番号'],
    [{ arrows: [a, a, a, a, a] }, '1〜4 個'],
    [{ arrows: [{ ...a, label: 'abcdefghijklm' }] }, '12 文字まで'],
    [{ ticks: 0.1 }, '10 本以下'],
    [{ circle: 0 }, '0 より大きい'],
    [{ axes: { re: '1234567' } }, '6 文字まで'],
    [{ arcs: [{ from: 're', to: 0, text: '123456789' }] }, '8 文字まで'],
  ])('%j は理由つきで不正', (change, reason) => {
    expect(() => check(change)).toThrow('単元の定義が不正です');
    expect(() => check(change)).toThrow(reason);
  });
});
