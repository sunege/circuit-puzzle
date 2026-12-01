import { currentPaths } from '../../board/currentPaths';
import type { CurrentPath } from '../../board/currentPaths';
import type { BoardState, Marker } from '../../board/model';
import type { SegmentFlow } from '../../board/wireFlow';
import { formatCurrent } from '../format';
import type { PlaybackView } from '../playback';
import { minFlow } from './flowModel';
import type { FlowSource } from './flowModel';
import { CELL } from './geometry';
import { labelSize, placeCalloutScored } from './labels';
import type { Rect } from './labels';
import { s } from './svg';

export const CURRENT_LABELS_CLASS = 'cur-layer';

export interface CurrentLabels {
  /** 測定した盤面(固定部品込み)の電流の元を受け取る(札は出さない。一時停止になったら setView で出す)。 */
  show(source: FlowSource, board: BoardState, markers: Marker[]): void;
  /** 再生の段階と時刻。`paused` の間だけ、その時刻の札を出す(同じ時刻なら作り直さない)。それ以外・null は消す。 */
  setView(view: PlaybackView | null): void;
  /** 盤を描き直して層が外れていたら付け直す。 */
  reattach(): void;
  stop(): void;
  destroy(): void;
}

const LABEL_H = 18;
const ARROW_W = 16; // 矢印のぶんの幅
const LEADER_MIN = 8; // ピンから札がこれより離れたら引き出し線を引く(どの配線の札か分かるよう、ほぼ常に引く)
const TRIES = 3; // 道の中で、長い区間から数えて何本まで置き場を探すか

const lengthOf = (f: SegmentFlow): number => Math.hypot(f.to.x - f.from.x, f.to.y - f.from.y);

/** 札の数値の元になる道: |amps| が下限以上のもの。大きい順。 */
export function labelPaths(frame: readonly SegmentFlow[], board: BoardState, markers: Marker[], iMax: number): CurrentPath[] {
  const iMin = minFlow(iMax);
  return currentPaths(frame, board, markers)
    .filter((p) => Math.abs(p.amps) >= iMin)
    .sort((a, b) => Math.abs(b.amps) - Math.abs(a.amps));
}

/**
 * 一時停止の間、配線のひと続きの道ごとに、電流の向きの矢印と大きさの札を重ねる層(T86)。
 * 置き場所は placeCallout と同じ探し方で、配線・部品・値の文字・他の札に重ならない所だけ。なければその札は出さない。
 * 盤の一番上に入れる(操作は下へ通す)。
 */
export function createCurrentLabels(svg: SVGSVGElement, bounds: Rect): CurrentLabels {
  let layer: SVGGElement | null = null;
  let source: FlowSource | null = null;
  let board: BoardState | null = null;
  let markers: Marker[] = [];
  let drawn: readonly SegmentFlow[] | null = null;

  const clear = (): void => {
    layer?.remove();
    layer = null;
    drawn = null;
  };

  const build = (frame: readonly SegmentFlow[], b: BoardState, iMax: number): SVGGElement => {
    const g = s('g', { class: CURRENT_LABELS_CLASS, 'aria-hidden': 'true' });
    const taken: Rect[] = [];
    for (const path of labelPaths(frame, b, markers, iMax)) {
      const text = formatCurrent(path.amps);
      const width = ARROW_W + labelSize(text).w + 4;
      const segs = [...path.segments].sort((x, y) => lengthOf(y) - lengthOf(x)).slice(0, TRIES);
      for (const seg of segs) {
        const pin = { x: ((seg.from.x + seg.to.x) / 2) * CELL, y: ((seg.from.y + seg.to.y) / 2) * CELL };
        const { rect, free } = placeCalloutScored(b, markers, pin, width, taken, bounds, LABEL_H);
        if (!free) continue;
        taken.push(rect);
        const cy = (rect.y0 + rect.y1) / 2;
        const angle = (Math.atan2(seg.to.y - seg.from.y, seg.to.x - seg.from.x) * 180) / Math.PI + (path.amps < 0 ? 180 : 0);
        const nx = Math.min(Math.max(pin.x, rect.x0), rect.x1);
        const ny = Math.min(Math.max(pin.y, rect.y0), rect.y1);
        const far = Math.hypot(nx - pin.x, ny - pin.y) > LEADER_MIN;
        g.append(
          s(
            'g',
            { class: 'cur-label' },
            far ? s('line', { x1: pin.x, y1: pin.y, x2: nx, y2: ny, class: 'cur-leader' }) : null,
            s('polygon', { class: 'cur-arrow', points: '-5,-5 6,0 -5,5', transform: `translate(${rect.x0 + 7} ${cy}) rotate(${angle})` }),
            s('text', { x: rect.x0 + ARROW_W, y: cy + 4.5, class: 'cur-text' }, text),
          ),
        );
        break;
      }
    }
    return g;
  };

  return {
    show(next, nextBoard, nextMarkers) {
      clear();
      source = next;
      board = nextBoard;
      markers = nextMarkers;
    },
    setView(view) {
      if (!view || view.phase !== 'paused' || !source || !board) {
        clear();
        return;
      }
      const frame = source.wiresAt(view.t);
      if (layer && frame === drawn) return;
      clear();
      layer = build(frame, board, source.iMax);
      drawn = frame;
      svg.append(layer);
    },
    reattach() {
      if (layer && !layer.isConnected) svg.append(layer);
    },
    stop() {
      clear();
      source = null;
      board = null;
    },
    destroy() {
      clear();
      source = null;
      board = null;
    },
  };
}
