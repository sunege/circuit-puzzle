// 信号源のシートの波の見本(T390): 2 周期ぶんの線と、上・下の電圧、0 V の点線、時間の幅。線にすると形が出ない速い波は、上下の幅を塗る。
import { sourceEmf } from '../sim/source';
import type { SourceParams } from '../sim/types';
import { s } from './board/svg';
import { previewColumns } from './sourceEnvelope';
import { nearly, previewSpan, showNumber, showTime } from './sourceModel';

const W = 343;
const H = 92;
const X0 = 60; // 「−16.5 V」「−0.125 V」が切れない幅
const X1 = W - 8;
const POINTS = 600;

const label = (x: number, y: number, text: string, cls: string, anchor: string): SVGElement => {
  const el = s('text', { x: String(x), y: y.toFixed(1), class: `src-t ${cls}`.trim(), 'text-anchor': anchor });
  el.textContent = text;
  return el;
};

/** 見本の SVG と、設定が変わるたびに呼ぶ描き直し。 */
export function createPreview(): { el: SVGElement; draw(p: SourceParams): void } {
  const el = s('svg', { class: 'src-preview', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '波の見本' });
  return {
    el,
    draw(p) {
      const span = previewSpan(p);
      const v = Array.from({ length: POINTS + 1 }, (_, i) => sourceEmf(p, (span * i) / POINTS));
      const { columns, dense } = previewColumns(p, POINTS);
      const top = Math.max(...columns.map((c) => c[1]));
      const bot = Math.min(...columns.map((c) => c[0]));
      const hi = Math.max(0, top);
      const lo = Math.min(0, bot);
      const y = (u: number): number => 10 + ((hi - u) / (hi - lo || Math.max(Math.abs(top), 1e-3))) * (H - 34);
      const stepped = [p, p.extra].some((w) => w?.wave === 'square' || w?.wave === 'bits'); // 方形波・ビット列は縦の線で描く(斜めにならない)
      const cells = p.wave === 'bits' && nearly(span * p.hz, (p.bits ?? '01').length) ? [...(p.bits ?? '01')] : null; // マスの数字(合成波が長くて横がずれるときは時間を書く)
      const at = (i: number): string => (X0 + ((X1 - X0) * i) / POINTS).toFixed(1);
      const band = (): string => {
        const upper = columns.map((c, i) => `${at(i + 0.5)} ${y(c[1]).toFixed(1)}`);
        const lower = columns.map((c, i) => `${at(i + 0.5)} ${y(c[0]).toFixed(1)}`).reverse();
        return `M${[...upper, ...lower].join('L')}Z`;
      };
      const line = (): string => v.map((u, i) => {
        const x = at(i);
        const py = y(u).toFixed(1);
        return i === 0 ? `M${x} ${py}` : stepped && !nearly(u, v[i - 1]) ? `H${x} V${py}` : `L${x} ${py}`;
      }).join('');
      // 上と下の電圧。近すぎる(一定の電圧・0 V の線の近く)ときは重ねない
      const marks = [top, bot].filter((u, i, a) => i === 0 || Math.abs(y(u) - y(a[0])) > 12);
      const zeroFree = marks.every((u) => Math.abs(y(u) - y(0)) > 12);
      el.replaceChildren(
        s('line', { x1: String(X0), x2: String(X1), y1: y(0).toFixed(1), y2: y(0).toFixed(1), class: 'src-zero' }),
        ...(cells ? cells.map((b, i, a) => label(X0 + ((X1 - X0) * (i + 0.5)) / a.length, H - 6, b, '', 'middle')) : [label(X0, H - 6, '0', '', 'middle'), label(X1, H - 6, showTime(span), '', 'end')]),
        s('path', dense ? { d: band(), class: 'src-line src-band' } : { d: line(), class: 'src-line' }),
        ...marks.map((u) => label(X0 - 6, y(u) + 4, `${showNumber(Number(u.toPrecision(3)))} V`, 'src-strong', 'end')),
        ...(zeroFree ? [label(X0 - 6, y(0) + 4, '0 V', '', 'end')] : []),
      );
    },
  };
}
