import type { SegmentFlow } from '../../board/wireFlow';
import type { FlowSource } from './flowModel';
import { CELL } from './geometry';
import { flowSpeed, minFlow } from './flowModel';
import { s } from './svg';

export const FLOW_LAYER_CLASS = 'flow-layer';

export interface FlowLayer {
  /** 測定した盤面の電流の元を受け取って、盤の svg に層を作る(時刻 0 の流れ)。 */
  show(source: FlowSource): void;
  /** その時刻 t [s] の電流に、向き・速さを合わせる(T83 から `sampleIndex` のステップの値)。 */
  setTime(t: number): void;
  /** 破線の動きを止める・動かす(一時停止の間。T83)。 */
  freeze(on: boolean): void;
  /** 盤を描き直して層が外れていたら付け直す(流れている間だけ)。 */
  reattach(): void;
  /** 層を消して止める。 */
  stop(): void;
  destroy(): void;
}

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const DASH = '8 7';

/**
 * 「出力」の演出で、配線の区間ごとに電流の向き・大きさで流れる破線を重ねる層(T66)。
 * 配線の上・部品の下に入れる。`prefers-reduced-motion` では動かさず、区間の中ほどに向きの矢印を置く。
 */
export function createFlowLayer(svg: SVGSVGElement): FlowLayer {
  let layer: SVGGElement | null = null;
  let lines: SVGLineElement[] = [];
  let arrows: SVGPolygonElement[] = [];
  let source: FlowSource | null = null;
  let frame: readonly SegmentFlow[] = [];
  let iMax = 0;
  let frozen = false;
  let speeds: number[] = []; // 区間ごとの、今の向き付きの速さ [px/s](正 = from → to)
  let offsets: number[] = [];
  let raf = 0;
  let last = 0;
  let reduced = false;

  const insert = (): void => {
    if (!layer) return;
    const firstPart = svg.querySelector('.part');
    if (firstPart) svg.insertBefore(layer, firstPart);
    else svg.append(layer);
  };

  const apply = (): void => {
    const iMin = minFlow(iMax);
    frame.forEach((seg, i) => {
      const v = flowSpeed(seg.amps, iMax);
      const idle = !(Math.abs(seg.amps) >= iMin) || v === 0;
      speeds[i] = idle ? 0 : seg.amps > 0 ? v : -v;
      lines[i]?.classList.toggle('idle', idle);
      const arrow = arrows[i];
      if (arrow) {
        arrow.style.display = idle ? 'none' : '';
        if (!idle) {
          const a = Math.atan2(seg.to.y - seg.from.y, seg.to.x - seg.from.x) + (seg.amps < 0 ? Math.PI : 0);
          const cx = ((seg.from.x + seg.to.x) / 2) * CELL;
          const cy = ((seg.from.y + seg.to.y) / 2) * CELL;
          arrow.setAttribute('transform', `translate(${cx} ${cy}) rotate(${(a * 180) / Math.PI})`);
        }
      }
    });
  };

  const tick = (now: number): void => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    for (let i = 0; i < lines.length; i++) {
      if (speeds[i] === 0) continue;
      // 破線のパターンは offset が減るほど from → to へ進む
      offsets[i] -= speeds[i] * dt;
      lines[i].setAttribute('stroke-dashoffset', offsets[i].toFixed(2));
    }
    raf = requestAnimationFrame(tick);
  };

  const halt = (): void => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  const run = (): void => {
    if (raf || reduced || frozen || !layer) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  const clear = (): void => {
    halt();
    layer?.remove();
    layer = null;
    lines = [];
    arrows = [];
    source = null;
    frame = [];
  };

  return {
    show(next) {
      clear();
      if (next.segments.length === 0) return;
      source = next;
      frame = next.segments;
      iMax = next.iMax;
      frozen = false;
      reduced = reducedMotion();
      const segs = next.segments;
      speeds = segs.map(() => 0);
      offsets = segs.map(() => 0);
      lines = segs.map((seg) =>
        s('line', {
          x1: seg.from.x * CELL,
          y1: seg.from.y * CELL,
          x2: seg.to.x * CELL,
          y2: seg.to.y * CELL,
          class: 'flow-seg idle',
          'stroke-dasharray': DASH,
        }),
      );
      arrows = reduced ? segs.map(() => s('polygon', { class: 'flow-arrow', points: '-5,-5.5 6,0 -5,5.5' })) : [];
      layer = s('g', { class: FLOW_LAYER_CLASS, 'aria-hidden': 'true' }, ...lines, ...arrows);
      insert();
      apply();
      run();
    },
    setTime(t) {
      if (!layer || !source) return;
      const next = source.at(t);
      if (next === frame) return;
      frame = next;
      apply();
    },
    freeze(on) {
      frozen = on;
      if (on) halt();
      else run();
    },
    reattach() {
      if (layer && !layer.isConnected) insert();
    },
    stop: clear,
    destroy: clear,
  };
}
