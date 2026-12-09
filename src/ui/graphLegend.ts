import { s } from './board/svg';

/** 凡例の 1 項目(小さな見本線 + 文字)。width は文字の幅の目安、short は狭いときの短い表記。 */
export interface LegendItem {
  sample: (x: number) => SVGElement;
  text: string;
  width: number;
  short: string;
  shortWidth: number;
  /** 実験室: 測定点の番号(押して隠す・出す。T125) */
  probe?: number;
  /** この項目だけのトグル(「いまの回路」)。あれば appendLegend の toggle によらず押せるボタンにする(data-probe は key)。 */
  own?: OwnToggle;
}

/** 凡例の項目ひとつの出し隠し。 */
export interface OwnToggle {
  key: string;
  hidden: boolean;
  toggle: () => void;
}

export const LEGEND_Y = 8;

/** 凡例の見本の線(クラスは g-out・g-live など。実験室は測定点ごとに `probe-N` も付ける)。 */
export const legendLine = (cls: string) => (x: number): SVGElement => s('line', { class: cls, x1: x, x2: x + 18, y1: LEGEND_Y, y2: LEGEND_Y });

/** 凡例の文字の幅の目安(全角は 10 px、半角は 6 px)。 */
export const textWidth = (text: string): number => Array.from(text).reduce((w, c) => w + (c.charCodeAt(0) < 0x100 ? 6 : 10), 0);

/** 実験室の凡例の、測定点 1 つぶんの項目(線の色と線種は p 本目のもの。T90)。幅は 1 字 8 px か日本語の字の幅の大きい方(T184)。 */
export function probeLegendItem(p: number, label: string, band = false): LegendItem {
  const width = Math.max(8 * label.length, textWidth(label)) + 4;
  // 音響モード(T270)は塗った小さな四角
  const sample = band ? (x: number): SVGElement => s('rect', { class: `g-out-band probe-${p}`, x, y: LEGEND_Y - 5, width: 18, height: 10 }) : legendLine(`g-out probe-${p}`);
  return { sample, text: label, width, short: label, shortWidth: width, probe: p };
}

/** 折り返したときの行の間隔(単元の面の凡例と同じ。T177)。 */
const ROW = 16;

/** 凡例の並べ方。cells は項目ごとの行(0 始まり)と左端の x。 */
export interface StandardLegendLayout {
  cells: { row: number; x: number }[];
  rows: number;
  compact: boolean;
}

/**
 * 凡例の並べ方。右端の予約(拡大のトグル)に届くなら短い表記にする。
 * wrap(実験室。T184)のときは、短い表記でも 1 行に入らなければ折り返す(2 行目からは右端まで使う)。
 * left は凡例の左端(画面の x。軸の左端より左にはならない。全部の行でそろえる)。
 */
export function placeLegend(items: readonly LegendItem[], x0: number, width: number, left: number, reserve: number, wrap = false): StandardLegendLayout {
  const legendX = Math.max(x0, left);
  const fullEnd = items.reduce((x, it) => x + 22 + it.width, legendX);
  const compact = fullEnd > width - reserve;
  let row = 0;
  let lx = legendX;
  const cells = items.map((it) => {
    const w = 22 + (compact ? it.shortWidth : it.width);
    if (wrap && lx > legendX && lx + w > (row === 0 ? width - reserve : width)) {
      row++;
      lx = legendX;
    }
    const cell = { row, x: lx };
    lx += w;
    return cell;
  });
  return { cells, rows: row + 1, compact };
}

/**
 * 凡例を svg の左上に足す(並べ方は placeLegend。layout を省くと折り返さない)。
 * toggle があれば、probe を持つ項目は押して隠す・出すボタンになる(T125)。
 */
export function appendLegend(svg: SVGSVGElement, items: readonly LegendItem[], x0: number, width: number, left: number, reserve: number, toggle?: LegendToggle, layout = placeLegend(items, x0, width, left, reserve)): void {
  const legend = s('g', { class: 'g-legend' });
  const { compact } = layout;
  items.forEach((it, i) => {
    const { row, x: lx } = layout.cells[i];
    const y = LEGEND_Y + row * ROW;
    const w = 22 + (compact ? it.shortWidth : it.width);
    const sample = it.sample(lx);
    if (row > 0) shiftY(sample, row * ROW);
    const parts = [sample, s('text', { x: lx + 22, y, 'dominant-baseline': 'central' }, compact ? it.short : it.text)];
    if (it.own) legend.append(toggleItem(it.own.key, it.text, lx, w, parts, it.own.hidden, it.own.toggle, y, layout.rows > 1 ? ROW : 24));
    else if (toggle?.toggle && it.probe !== undefined) legend.append(toggleItem(it.probe, it.text, lx, w, parts, toggle.hidden(it.probe), toggle.toggle, y, layout.rows > 1 ? ROW : 24));
    else legend.append(...parts);
  });
  svg.append(legend);
}

/** 見本(線か帯)を下の行へずらす。 */
function shiftY(el: SVGElement, dy: number): void {
  for (const a of ['y', 'y1', 'y2']) {
    const v = el.getAttribute(a);
    if (v !== null) el.setAttribute(a, String(Number(v) + dy));
  }
}

export interface LegendToggle {
  hidden(p: number): boolean;
  toggle?: (p: number) => void;
}

/** 押せる範囲(幅 w × 高さ height。既定 24)の透明な rect を敷いた、凡例の 1 項目のボタン。 */
export function toggleItem<K extends number | string>(p: K, label: string, x: number, w: number, parts: SVGElement[], hidden: boolean, toggle: (p: K) => void, y = LEGEND_Y, height = 24): SVGElement {
  const g = s('g', { class: `g-legend-item${hidden ? ' off' : ''}`, 'data-probe': String(p), role: 'button', tabindex: '0', 'aria-pressed': String(!hidden), 'aria-label': `${label} を${hidden ? '出す' : '隠す'}` });
  g.append(s('rect', { class: 'g-legend-hit', x: x - 2, y: y - height / 2, width: w + 2, height }), ...parts);
  g.addEventListener('pointerdown', (e) => e.stopPropagation()); // グラフをなぞる操作(graphScrub)を始めない
  g.addEventListener('click', (e) => {
    e.stopPropagation();
    toggle(p);
  });
  g.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    toggle(p);
  });
  return g;
}

/** 標準の凡例の項目(目標・許容幅・リップル上限・出力・試し。実験室は測定点ごと)。 */
export function standardLegendItems(o: { lab: boolean; labBand?: boolean; envelope?: boolean; band: boolean; ripple: boolean; measured: boolean; previous?: boolean; live: boolean; probeLabels: readonly string[]; togglePrev?: boolean; liveToggle?: { hidden: boolean; toggle: () => void }; inputToggle?: { hidden: boolean; toggle: () => void }; targetToggle?: { hidden: boolean; toggle: () => void }; bandToggle?: { hidden: boolean; toggle: () => void } }): LegendItem[] {
  // キャリアのある面(T219)の目標は包絡線の帯
  const target = o.envelope ? (x: number): SVGElement => s('rect', { class: 'g-target-band', x, y: LEGEND_Y - 5, width: 18, height: 10 }) : legendLine('g-target');
  const items: LegendItem[] = o.lab ? [] : [{ sample: target, text: '目標', width: 34, short: '目標', shortWidth: 30, own: o.targetToggle && { key: 'target', ...o.targetToggle } }];
  if (o.band) {
    items.push({ sample: (x) => s('rect', { class: 'g-band', x, y: LEGEND_Y - 5, width: 18, height: 10 }), text: '許容幅', width: 46, short: '許容幅', shortWidth: 40, own: o.bandToggle && { key: 'band', ...o.bandToggle } });
  }
  if (o.ripple) items.push({ sample: legendLine('g-ripple-limit'), text: 'リップル上限', width: 66, short: '上限', shortWidth: 30 });
  if (o.measured && o.lab) o.probeLabels.forEach((label, p) => items.push(probeLegendItem(p, label, o.labBand === true)));
  else if (o.measured) items.push({ sample: legendLine('g-out'), text: 'あなたの出力', width: 80, short: '出力', shortWidth: 30 });
  if (o.previous && !o.lab) items.push({ sample: legendLine('g-prev'), text: '直前の出力', width: 80, short: '直前', shortWidth: 30, probe: o.togglePrev ? 0 : undefined }); // 押して出し隠し(T226)
  // 押して試しの線を出し隠し(「試し」ボタンを置き換え)
  if (o.live) items.push({ sample: legendLine('g-live'), text: 'いまの回路', width: 62, short: '試し', shortWidth: 26, own: o.liveToggle && { key: 'live', ...o.liveToggle } });
  if (o.inputToggle) items.push({ sample: legendLine('g-input'), text: '入力', width: 34, short: '入力', shortWidth: 30, own: { key: 'input', ...o.inputToggle } });
  return items;
}
