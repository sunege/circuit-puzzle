import { s } from '../board/svg';
import { h } from '../dom';
import type { PartSpec, SpecCurve } from '../partSpecs';

const W = 300;
const H = 120;
const L = 40;
const R = 292;
const T = 14;
const B = 98;

const tick = (v: number): string => String(+v.toFixed(2));

/** 特性のグラフ(幅 300・高さ 120 の svg)。 */
export function curveView(c: SpecCurve): HTMLElement {
  const px = (x: number): number => L + ((R - L) * (x - c.x[0])) / (c.x[1] - c.x[0]);
  const py = (y: number): number => B - ((B - T) * (y - c.y[0])) / (c.y[1] - c.y[0]);
  const text = (x: number, y: number, str: string, cls: string, anchor: string): SVGElement =>
    s('text', { class: `curve-text ${cls}`, x, y, 'text-anchor': anchor }, str);
  const xs = [c.x[0], c.x[1]];
  const ys = [c.y[0], (c.y[0] + c.y[1]) / 2, c.y[1]];
  const kids: (SVGElement | null)[] = [
    s('rect', { class: 'curve-frame', x: L, y: T, width: R - L, height: B - T }),
    ...ys.map((y) => s('line', { class: 'curve-grid', x1: L, x2: R, y1: py(y), y2: py(y) })),
    ...(c.x[0] < 0 && c.x[1] > 0 ? [s('line', { class: 'curve-axis', x1: px(0), x2: px(0), y1: T, y2: B })] : []),
    ...ys.map((y) => text(L - 4, py(y) + 3, tick(y), 'curve-tick', 'end')),
    ...xs.map((x, i) => text(px(x), B + 11, tick(x), 'curve-tick', i === 0 ? 'start' : 'end')),
    text(L, T - 4, c.yLabel, 'curve-label', 'start'),
    text((L + R) / 2, B + 11, c.xLabel, 'curve-label', 'middle'),
    c.limit
      ? s('line', { class: 'curve-limit', x1: L, x2: R, y1: py(c.limit.y), y2: py(c.limit.y) })
      : null,
    c.limit ? text(R - 3, py(c.limit.y) - 3, c.limit.label, 'curve-limit-label', 'end') : null,
  ];
  c.lines.forEach((ln, i) => {
    const d = ln.points.map(([x, y], k) => `${k === 0 ? 'M' : 'L'}${px(x).toFixed(1)},${py(y).toFixed(1)}`).join(' ');
    kids.push(s('path', { class: `curve-line probe-${i}`, d }));
    if (ln.label) {
      const [x, y] = ln.points[ln.points.length - 1] as [number, number];
      kids.push(text(px(x) - 2, py(y) - 3, ln.label, `curve-name probe-${i}`, 'end'));
    }
  });
  const svg = s('svg', { class: 'card-curve-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': c.title }, ...kids);
  return h('figure', { class: 'card-curve' }, svg, h('figcaption', { class: 'card-demo-caption' }, c.title));
}

/** データの表・特性のグラフ・「実物では」。 */
export function specView(spec: PartSpec): HTMLElement[] {
  const out: HTMLElement[] = [
    h('h3', { class: 'card-spec-head' }, 'データ'),
    h(
      'table',
      { class: 'card-spec' },
      ...spec.rows.map((r) =>
        h(
          'tr',
          {},
          h('th', { scope: 'row' }, r.label),
          h('td', {}, r.value, r.note ? h('small', { class: 'card-spec-note' }, r.note) : null),
        ),
      ),
    ),
  ];
  if (spec.curve) out.push(curveView(spec.curve));
  if (spec.real) out.push(h('p', { class: 'card-real' }, spec.real));
  return out;
}
