import { terminalPositions } from '../../board/model';
import { stageMarkers } from '../../stages/types';
import type { BoardState, GridPoint } from '../../board/model';
import { clearPins, formatAtTime, formatDifference, formatReading, isSteady, NO_PINS, pointKey, setPlacing, tapPin, testerPoints, testerReading, testerSeries, testerState, voltageAt } from '../tester';
import type { Evaluation } from '../../stages/evaluate';
import type { TesterPins, TesterReading, TesterState } from '../tester';
import { thumbPath, thumbY } from '../thumb';
import { hitConnection } from '../wiring';
import type { InteractionCtx } from './context';
import { CELL } from './geometry';
import { CALLOUT_H, boardRect, calloutWidth, placeCallout } from './labels';
import type { Rect } from './labels';
import { s } from './svg';
import { boxHiddenAt } from './blackBoxMark';

/** ミニ波形の大きさ(ワールド座標。吹き出しの文字と同じく盤といっしょに拡大縮小する)。 */
const SPARK_W = 96;
const SPARK_H = 28;
const SPARK_PAD = 2; // 線が枠に触れないための余白
const SPARK_BOTTOM = 6; // 折れ線の下の余白
const CALLOUT_PAD_X = 10;

/** 吹き出しの中身: 文字と、変化する点ならミニ波形。 */
interface CalloutBody {
  text: string;
  w: number;
  h: number;
  spark: SVGElement | null;
}

/** 変化する点のミニ波形(左上を原点にした g)。縦は その点の min〜max、0 V が範囲に入れば薄い基準線。 */
function sparkline(series: Float64Array, r: TesterReading): SVGElement {
  const range = { lo: r.min, hi: r.max };
  const g = s('g', { class: 'tester-spark' });
  if (r.min <= 0 && r.max >= 0) {
    const y = thumbY(0, range, SPARK_H, SPARK_PAD);
    g.append(s('line', { x1: 0, x2: SPARK_W, y1: y, y2: y, class: 'tester-spark-zero' }));
  }
  g.append(s('path', { d: thumbPath(series, range, SPARK_W, SPARK_H, SPARK_PAD), class: 'tester-spark-line' }));
  return g;
}

/** at = 一時停止の時刻(あれば、その時刻の電圧と時刻の文字を出し、ミニ波形に縦線を引く。T86)。 */
function calloutBody(ev: Evaluation | null, p: GridPoint, r: TesterReading | null, at: number | null, durationS: number, lab: boolean): CalloutBody {
  const text = at === null ? formatReading(r) : formatAtTime(r ? voltageAt(ev, p, at) : null, at, durationS, lab);
  const textW = calloutWidth(text);
  const series = r && !isSteady(r) ? testerSeries(ev, p) : null;
  if (!r || !series) return { text, w: textW, h: CALLOUT_H, spark: null };
  const spark = sparkline(series, r);
  const end = ev?.sim?.times[ev.sim.times.length - 1] ?? 0;
  if (at !== null && end > 0) {
    const x = SPARK_W * Math.min(1, Math.max(0, at / end));
    spark.append(s('line', { x1: x, x2: x, y1: 0, y2: SPARK_H, class: 'tester-spark-now' }));
  }
  return { text, w: Math.max(textW, SPARK_W + CALLOUT_PAD_X * 2), h: CALLOUT_H + SPARK_H + SPARK_BOTTOM, spark };
}

export interface TesterMode {
  /** ピンを立てる状態か(テスターのボタンがオン)。 */
  isOn(): boolean;
  /** ピンを立てる状態の入り切り。切ってもピンは残す(刺したまま。T123)。 */
  setOn(on: boolean): void;
  state(): TesterState;
  /** 刺しているピンの数。 */
  pinCount(): number;
  /** ピンを全部外す。 */
  clear(): void;
  /** 押した位置の、ピンを立てられる点(なければ null)。 */
  pinAt(board: BoardState, wx: number, wy: number, scale: number): GridPoint | null;
  /** 部品の本体を押したとき: その部品の、押した位置に近いほうの端子(部品がなければ null)。 */
  pinOnPart(board: BoardState, partId: string, wx: number, wy: number): GridPoint | null;
  /** 押した位置がブラックボックスの中か(端子以外。T106)。 */
  hiddenAt(w: { x: number; y: number }): boolean;
  /** ピンを立てる状態で、同じ点なら外し、違えば立てる(2 本を超えたら古いほうを消す)。 */
  toggle(p: GridPoint): void;
  /** ピンと吹き出しを svg に重ね、「2 点の差」が変わったら知らせる。ピンがあれば入り切りによらず描く。 */
  draw(shown: BoardState): void;
}

/**
 * テスターのピンと吹き出し。値は今の(移動中・スライダ操作中は仮の)盤面の評価から読む。
 * ピンを立てる状態を抜けてもピンは残り、描き直すたびに今の盤面で読み直す(T123)。
 */
export function createTesterMode(ctx: InteractionCtx): TesterMode {
  const { svg, stage, viewport } = ctx.opts;
  let st: TesterPins = NO_PINS;
  let lastDiff: string | null = null;
  // ピンの数が変わったら、ボタン(.has-pins・「ピンを外す」)の見た目を直してもらう
  const update = (next: TesterPins): void => {
    const changed = next.pins.length !== st.pins.length;
    st = next;
    if (changed) ctx.opts.onToolChange();
  };

  function draw(shown: BoardState): void {
    let diff: string | null = null;
    const pins = st.pins;
    if (pins.length > 0) {
      const view = viewport.getView();
      const box = svg.getBoundingClientRect();
      const visible: Rect = { x0: view.x + 4, y0: view.y + 4, x1: view.x + box.width / view.scale - 4, y1: view.y + box.height / view.scale - 4 };
      const ev = ctx.opts.evaluate(shown);
      const readings = pins.map((p) => testerReading(ev, p));
      const pausedAt = ctx.pausedAt;
      // 一時停止の間は、「2 点の差」も止めた時刻の値で出す
      const shownReadings = pausedAt === null ? readings : readings.map((r, i) => {
        const v = voltageAt(ev, pins[i], pausedAt);
        return r && v !== null ? { ...r, final: v } : r;
      });
      const taken: Rect[] = pins.map((p) => ({ x0: p.x * CELL - 8, y0: p.y * CELL - 8, x1: p.x * CELL + 8, y1: p.y * CELL + 8 }));
      // 一時停止の電流の札(T86)も避ける
      for (const el of svg.querySelectorAll<SVGGElement>('.cur-label')) {
        const b = el.getBBox();
        taken.push({ x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height });
      }
      pins.forEach((p, i) => {
        const { text, w, h, spark } = calloutBody(ev, p, readings[i], pausedAt, stage.durationS, stage.lab === true);
        const at = { x: p.x * CELL, y: p.y * CELL };
        const r = placeCallout(shown, stageMarkers(stage, shown), at, w, taken, visible, h, boardRect(stage.board.cols, stage.board.rows));
        taken.push(r);
        const cx = (r.x0 + r.x1) / 2;
        if (spark) spark.setAttribute('transform', `translate(${cx - SPARK_W / 2},${r.y0 + CALLOUT_H})`);
        svg.append(
          s(
            'g',
            { class: i === 0 ? 'tester-pin' : 'tester-pin second', 'data-pin': pointKey(p) },
            // 吹き出しがピンから離れたときのために、ピンから吹き出しの一番近い点へ引き出し線を引く
            s('line', {
              x1: at.x,
              y1: at.y,
              x2: Math.min(Math.max(at.x, r.x0), r.x1),
              y2: Math.min(Math.max(at.y, r.y0), r.y1),
              class: 'tester-leader',
            }),
            s('rect', { x: r.x0, y: r.y0, width: w, height: h, rx: 6, class: 'tester-callout' }),
            s('text', { x: cx, y: r.y0 + CALLOUT_H / 2 + 4.5, 'text-anchor': 'middle', class: 'tester-text' }, text),
            spark,
            s('circle', { cx: at.x, cy: at.y, r: 9, class: 'tester-ring' }),
            s('circle', { cx: at.x, cy: at.y, r: 4, class: 'tester-dot' }),
          ),
        );
      });
      if (pins.length === 2) diff = formatDifference(shownReadings[0], shownReadings[1]);
    }
    if (diff !== lastDiff) {
      lastDiff = diff;
      ctx.opts.onTesterDiff(diff);
    }
  }

  return {
    isOn: () => st.on,
    setOn: (on) => update(setPlacing(st, on)),
    state: () => testerState(st.on, st.pins),
    pinCount: () => st.pins.length,
    clear: () => update(clearPins(st)),
    // ブラックボックスの端子は、つないでいなくてもピンを立てられる(中の点は立てられない。T106)
    pinAt: (board, wx, wy, scale) => hitConnection([...testerPoints(board, stageMarkers(stage, board)), ...(stage.blackBox?.terminals ?? [])], wx, wy, scale),
    hiddenAt: (w) => boxHiddenAt(stage.blackBox, w.x, w.y),
    pinOnPart(board, partId, wx, wy) {
      const part = board.parts.find((p) => p.id === partId);
      if (!part) return null;
      let best: GridPoint | null = null;
      let bestD = Infinity;
      for (const t of terminalPositions(part)) {
        const d = Math.hypot(t.x * CELL - wx, t.y * CELL - wy);
        if (d < bestD) {
          bestD = d;
          best = { x: t.x, y: t.y };
        }
      }
      return best;
    },
    toggle: (p) => update(tapPin(st, p)),
    draw,
  };
}
