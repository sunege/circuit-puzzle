// 単元の面(測定点が 2 つ以上)の凡例(T177)。線種の見本の行と、測定点ごとの出し隠しの項目の行。
// 並べ方(layoutLegend)は DOM に触れない純粋な関数。
import { s } from './board/svg';
import { LEGEND_Y, textWidth, toggleItem } from './graphLegend';
import type { OwnToggle } from './graphLegend';
export { textWidth } from './graphLegend';

/** 凡例の 1 行の高さ。 */
export const LEGEND_ROW = 16;
/** 凡例が 1 行のときの枠の上の余白(これに 2 行目からの分を足す)。 */
export const TOP_BASE = 22;
/** 項目の見本の線の幅と、見本と文字の間・項目どうしの間。 */
const SAMPLE = 22;
const GAP = 8;

/** 項目 1 つの占める幅(見本 + 文字 + 右の間)。 */
export const cellWidth = (text: string): number => SAMPLE + textWidth(text) + GAP;

export interface LegendLayoutOpts {
  /** 枠の左端と、凡例が使える右端(画面の x)。 */
  x0: number;
  right: number;
  /** 左端(試しのトグルの右。x0 より左にはならない。トグルの押せる範囲が下の行にかかるので、全部の行でそろえる)と、1 行目の右端から空ける幅(拡大のトグル)。 */
  firstLeft: number;
  reserve: number;
}

export interface LegendLayout {
  /** groups と同じ並びで、項目ごとの行(0 始まり)と左端の x。 */
  cells: { row: number; x: number }[][];
  rows: number;
}

/**
 * 項目の幅の並び(グループごと)から位置を決める。全部が 1 行に入れば 1 行。
 * 入らなければグループごとに行を改め、グループの中も入りきらなければ折り返す。
 */
export function layoutLegend(groups: readonly (readonly number[])[], o: LegendLayoutOpts): LegendLayout {
  const left0 = Math.max(o.x0, o.firstLeft);
  const total = groups.flat().reduce((a, w) => a + w, 0);
  const oneRow = total <= o.right - o.reserve - left0;
  let row = 0;
  let x = left0;
  const cells = groups.map((g, gi) => {
    if (gi > 0 && !oneRow && x > left0) {
      row++;
      x = left0;
    }
    return g.map((w) => {
      const end = row === 0 ? o.right - o.reserve : o.right;
      if (!oneRow && x + w > end && x > left0) {
        row++;
        x = left0;
      }
      const cell = { row, x };
      x += w;
      return cell;
    });
  });
  return { cells, rows: row + 1 };
}

/** 凡例の行数に応じた枠の上の余白。 */
export const legendTop = (rows: number): number => TOP_BASE + LEGEND_ROW * (rows - 1);

/** 線種の見本 1 つ(色のない線)。 */
export interface StyleSample {
  kind: 'target' | 'out' | 'live' | 'band';
  text: string;
  /** 押して出し隠しする(試しの線)。 */
  own?: OwnToggle;
}

/** 見えている線種の見本。出力・試し・許容幅は、あるときだけ。 */
export function styleSamples(o: { band: boolean; out: boolean; live: boolean; liveToggle?: { hidden: boolean; toggle: () => void } }): StyleSample[] {
  const list: StyleSample[] = [{ kind: 'target', text: '目標' }];
  if (o.band) list.push({ kind: 'band', text: '許容幅' });
  if (o.out) list.push({ kind: 'out', text: '出力' });
  if (o.live) list.push({ kind: 'live', text: '試し', own: o.liveToggle && { key: 'live', ...o.liveToggle } });
  return list;
}

export interface LessonLegendInput {
  styles: readonly StyleSample[];
  probes: readonly { p: number; label: string }[];
}

/** 凡例の並べ方(項目の幅は文字から決める)。 */
export function lessonLegendLayout(input: LessonLegendInput, o: LegendLayoutOpts): LegendLayout {
  return layoutLegend([input.styles.map((st) => cellWidth(st.text)), input.probes.map((pr) => cellWidth(pr.label))], o);
}

/** 凡例を svg に足す。測定点の項目はボタン(押すと出し隠し)。 */
export function appendLessonLegend(svg: SVGSVGElement, input: LessonLegendInput, layout: LegendLayout, hidden: (p: number) => boolean, toggle?: (p: number) => void): void {
  const legend = s('g', { class: 'g-legend' });
  const yOf = (row: number): number => LEGEND_Y + row * LEGEND_ROW;
  input.styles.forEach((st, i) => {
    const { row, x } = layout.cells[0][i];
    const y = yOf(row);
    const sample =
      st.kind === 'band'
        ? s('rect', { class: 'g-sample g-sample-band', x, y: y - 5, width: 18, height: 10 })
        : s('line', { class: `g-sample g-sample-${st.kind}`, x1: x, x2: x + 18, y1: y, y2: y });
    const parts = [sample, s('text', { x: x + SAMPLE, y, 'dominant-baseline': 'central' }, st.text)];
    if (st.own) legend.append(toggleItem(st.own.key, st.text, x, cellWidth(st.text) - GAP / 2, parts, st.own.hidden, st.own.toggle, y, LEGEND_ROW));
    else legend.append(...parts);
  });
  input.probes.forEach((pr, i) => {
    const { row, x } = layout.cells[1][i];
    const y = yOf(row);
    const parts = [s('line', { class: `g-out probe-${pr.p}`, x1: x, x2: x + 18, y1: y, y2: y }), s('text', { x: x + SAMPLE, y, 'dominant-baseline': 'central' }, pr.label)];
    if (toggle) legend.append(toggleItem(pr.p, pr.label, x, cellWidth(pr.label) - GAP / 2, parts, hidden(pr.p), toggle, y, LEGEND_ROW));
    else legend.append(...parts);
  });
  svg.append(legend);
}
