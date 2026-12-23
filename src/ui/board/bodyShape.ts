import type { PlacedPart } from '../../board/model';
import { CELL, rotatePx } from './geometry';

// 2 端子でない大きい部品の「本体」の当たり判定(端子・リード線を除く)。DOM には触れない。
// 形は symbols.ts の記号に合わせる(rot 0 の局所座標。部品の原点からの px)。

type Body =
  | { kind: 'rect'; x0: number; y0: number; x1: number; y1: number }
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'tri'; pts: [number, number][] };

const rect = (x0: number, y0: number, x1: number, y1: number): Body => ({ kind: 'rect', x0, y0, x1, y1 });

/** 本体の形。大きい部品(isBigShaped)の種類だけ。端子とリード線(端子から本体までの線)は含めない。 */
function bodyOf(type: PlacedPart['type']): Body | null {
  switch (type) {
    case 'npn':
    case 'pnp':
      return { kind: 'circle', cx: 52, cy: 0, r: 24 };
    case 'nmos':
    case 'pmos':
      return { kind: 'circle', cx: 50, cy: 0, r: 26 };
    case 'spdt':
      return rect(10, -40, 56, 40); // 接点の点 (60, ±40) と端子の手前まで
    case 'pot':
      return rect(14, -30, 66, 12); // 抵抗の記号と矢印。中点の端子 w (40, -40) は含めない
    case 'opamp':
      return { kind: 'tri', pts: [[20, -56], [20, 56], [106, 0]] };
    case 'transformer':
      return rect(38, -40, 82, 40);
    case 'srLatch':
    case 'dLatch':
    case 'dFlipFlop':
      return rect(24, -56, 96, 56);
    case 'multiplier':
    case 'keyboard':
    case 'tracer':
    case 'pen':
      return rect(24, -48, 96, 48);
    case 'delay':
      return rect(24, -36, 96, 36);
    case 'gateNot':
      return rect(24, -24, 106, 24);
    case 'gateAnd':
      return rect(24, -44, 106, 44);
    case 'gateNand':
      return rect(24, -44, 111, 44);
    case 'gateOr':
      return rect(22, -44, 108, 44);
    case 'gateNor':
      return rect(22, -44, 110, 44);
    case 'gateXor':
      return rect(11, -44, 108, 44);
    default:
      return null;
  }
}

function inTriangle(p: [number, number], t: [number, number][]): boolean {
  const side = (a: [number, number], b: [number, number]): number => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const s = [side(t[0], t[1]), side(t[1], t[2]), side(t[2], t[0])];
  return s.every((v) => v >= 0) || s.every((v) => v <= 0);
}

function centerOf(body: Body): [number, number] {
  if (body.kind === 'rect') return [(body.x0 + body.x1) / 2, (body.y0 + body.y1) / 2];
  if (body.kind === 'circle') return [body.cx, body.cy];
  return [body.pts.reduce((a, p) => a + p[0], 0) / 3, body.pts.reduce((a, p) => a + p[1], 0) / 3];
}

/**
 * ワールド座標 (wx, wy) が、その部品の本体の上か。本体の中心までの距離(ワールド px)を返す(外なら null)。
 * minHalf は、拡大率が小さいときにも画面上で指が当たるよう、本体の中心の周りに加える四角の半幅(ワールド px)。
 * 形を持たない種類は null。
 */
export function bodyDistance(part: Pick<PlacedPart, 'type' | 'x' | 'y' | 'rot'>, wx: number, wy: number, minHalf: number): number | null {
  const body = bodyOf(part.type);
  if (!body) return null;
  const [lx, ly] = rotatePx(wx - part.x * CELL, wy - part.y * CELL, (360 - part.rot) % 360); // 回す前の局所座標へ戻す
  const [cx, cy] = centerOf(body);
  let inside = Math.abs(lx - cx) <= minHalf && Math.abs(ly - cy) <= minHalf;
  if (!inside) {
    if (body.kind === 'rect') inside = lx >= body.x0 && lx <= body.x1 && ly >= body.y0 && ly <= body.y1;
    else if (body.kind === 'circle') inside = Math.hypot(lx - body.cx, ly - body.cy) <= body.r;
    else inside = inTriangle([lx, ly], body.pts);
  }
  return inside ? Math.hypot(lx - cx, ly - cy) : null;
}
