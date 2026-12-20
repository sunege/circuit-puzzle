import { CHARGE_MARKS, capacitorsOf, chargeAt, chargeMarks, chargeMax } from '../../board/charge';
import type { BoardState } from '../../board/model';
import { sampleIndex } from '../../board/wireFlow';
import type { Netlist, SimResult } from '../../sim/types';
import { CELL, rotatePx } from './geometry';
import { s } from './svg';

export interface ChargeLayer {
  /** 描く盤(ブラックボックスを除いたもの)・シミュレーション・ネットリストから層を作る(時刻 0 の電荷)。 */
  show(board: BoardState, sim: SimResult, netlist: Netlist): void;
  setTime(t: number): void;
  /** 盤を描き直して層が外れていたら付け直す。 */
  reattach(): void;
  stop(): void;
}

/** ± の字の腕の長さ・間隔 [px](1 マス = CELL)と、後ろの線を隠す地の丸の半径 */
const ARM = 2.6;
const PITCH = 7;
const HALO_R = 3.6;
/** 極板(rot 0 で x = 35・45)から字の中心までの距離 */
const OFF = 5.8;
/** 並べる順: 真ん中から外へ */
const ORDER = [0, -1, 1, -2, 2];

interface Mark {
  g: SVGGElement;
  vertical: SVGElement;
}
interface CapMarks {
  /** a 側・b 側の極板の ± */
  a: Mark[];
  b: Mark[];
  charge(n: number): number;
}

function markEl(x: number, y: number, k: number): Mark {
  const arm = ARM * k;
  const vertical = s('line', { x1: x, y1: y - arm, x2: x, y2: y + arm });
  const g = s('g', { class: 'charge-mark' }, s('circle', { cx: x, cy: y, r: HALO_R * k }), s('line', { x1: x - arm, y1: y, x2: x + arm, y2: y }), vertical);
  return { g, vertical };
}

/** 再生の間、コンデンサの極板の外側に電荷の ± を並べる層。個数は |Q| に比例(ボードの中の最大で CHARGE_MARKS 個)。scale は字の大きさの倍率(縮めて見せる解説の図は 1 より大きくする)。 */
export function createChargeLayer(svg: SVGSVGElement, scale = 1): ChargeLayer {
  let layer: SVGGElement | null = null;
  let caps: CapMarks[] = [];
  let sim: SimResult | null = null;
  let qMax = 0;
  let lastIndex = -1;

  const insert = (): void => {
    if (!layer) return;
    const above = svg.querySelector('.led-glow-layer');
    if (above) svg.insertBefore(layer, above);
    else svg.append(layer);
  };
  const apply = (n: number): void => {
    if (n === lastIndex) return;
    lastIndex = n;
    for (const cap of caps) {
      const q = cap.charge(n);
      const opacities = chargeMarks(q, qMax);
      const paint = (marks: Mark[], plus: boolean): void =>
        marks.forEach((m, i) => {
          m.g.setAttribute('opacity', opacities[i].toFixed(2));
          m.vertical.setAttribute('visibility', plus ? 'inherit' : 'hidden');
        });
      paint(cap.a, q > 0);
      paint(cap.b, q < 0);
    }
  };
  const stop = (): void => {
    layer?.remove();
    layer = null;
    caps = [];
    sim = null;
    lastIndex = -1;
  };

  return {
    show(board, result, netlist) {
      stop();
      const known = capacitorsOf(netlist);
      qMax = chargeMax(known.values(), result);
      if (qMax <= 0) return;
      const groups: SVGElement[] = [];
      for (const part of board.parts) {
        const cap = known.get(part.id);
        if (!cap) continue;
        // 字は部品の向きに合わせて並べ、字そのものは回さない
        const side = (x: number): Mark[] =>
          ORDER.slice(0, CHARGE_MARKS).map((k) => {
            const [dx, dy] = rotatePx(x, k * PITCH * scale, part.rot);
            return markEl(part.x * CELL + dx, part.y * CELL + dy, scale);
          });
        const marks = { a: side(35 - OFF * scale), b: side(45 + OFF * scale), charge: (n: number) => chargeAt(cap, result, n) };
        caps.push(marks);
        groups.push(s('g', { 'data-part': part.id }, ...[...marks.a, ...marks.b].map((m) => m.g)));
      }
      if (groups.length === 0) return;
      sim = result;
      layer = s('g', { class: 'charge-layer', 'aria-hidden': 'true' }, ...groups);
      insert();
      apply(0);
    },
    setTime(t) {
      if (sim) apply(sampleIndex(sim, t));
    },
    reattach() {
      if (layer && !layer.isConnected) insert();
    },
    stop,
  };
}
