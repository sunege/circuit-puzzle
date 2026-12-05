import { describe, expect, it } from 'vitest';
import { cellWidth, layoutLegend, legendTop, lessonLegendLayout, styleSamples, TOP_BASE } from './graphLessonLegend';

const probes = ['OUT', '入力', 'ベース', 'エミッタ'].map((label, p) => ({ p, label }));
const styles = styleSamples({ band: true, out: true, live: true });

describe('lessonLegendLayout', () => {
  it('375 px 幅で測定点 4 つ + 線種の見本は 2 行以上に折り返し、項目どうし重ならない', () => {
    const o = { x0: 42, right: 375 - 32, firstLeft: 80, reserve: 0 };
    const layout = lessonLegendLayout({ styles, probes }, o);
    expect(layout.rows).toBeGreaterThanOrEqual(2);
    const widths = [styles.map((st) => cellWidth(st.text)), probes.map((pr) => cellWidth(pr.label))];
    const boxes = layout.cells.flatMap((g, gi) => g.map((c, i) => ({ ...c, w: widths[gi][i] })));
    for (const b of boxes) expect(b.x + b.w).toBeLessThanOrEqual(o.right + 1e-9);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        if (boxes[i].row !== boxes[j].row) continue;
        expect(boxes[i].x + boxes[i].w <= boxes[j].x || boxes[j].x + boxes[j].w <= boxes[i].x).toBe(true);
      }
    }
    // 1 行目は試しのトグルの右から
    expect(Math.min(...layout.cells[0].filter((c) => c.row === 0).map((c) => c.x))).toBeGreaterThanOrEqual(80);
  });

  it('幅が広ければ行が減る', () => {
    const narrow = lessonLegendLayout({ styles, probes }, { x0: 42, right: 343, firstLeft: 80, reserve: 0 });
    const wide = lessonLegendLayout({ styles, probes }, { x0: 42, right: 1000, firstLeft: 80, reserve: 0 });
    expect(wide.rows).toBe(1);
    expect(narrow.rows).toBeGreaterThan(wide.rows);
  });

  it('行が増えた分だけ枠の上の余白が広がる', () => {
    expect(legendTop(1)).toBe(TOP_BASE);
    expect(legendTop(3)).toBeGreaterThan(legendTop(2));
  });

  it('1 行目の右の予約に届くなら折り返す', () => {
    const r = layoutLegend([[100, 100]], { x0: 0, right: 250, firstLeft: 0, reserve: 60 });
    expect(r.cells[0].map((c) => c.row)).toEqual([0, 1]);
  });
});

describe('styleSamples の「試し」', () => {
  it('liveToggle があれば押せる見本になる', () => {
    const toggle = (): void => {};
    expect(styleSamples({ band: false, out: false, live: true, liveToggle: { hidden: true, toggle } }).find((st) => st.kind === 'live')?.own).toEqual({ key: 'live', hidden: true, toggle });
    expect(styleSamples({ band: false, out: false, live: true }).find((st) => st.kind === 'live')?.own).toBeUndefined();
  });
});
