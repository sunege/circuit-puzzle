import type { Marker } from '../../board/model';
import { CELL } from './geometry';
import { markerTagRect } from './labels';

// OUT のタグを押したかの判定(T88)。純粋。タグのドラッグは OUT の移動、点のドラッグは今までどおり配線。

/** タグの当たり判定を、画面でこの高さ(px)まで上へ広げる(小さく表示しているときもつまめるように)。 */
const TAG_TAP_SCREEN_PX = 32;
/** 点のまわりの、配線を引き始めるために空けておく半径(画面 px。ワールド座標で 9 px 以上)。 */
const POINT_CORE_SCREEN_PX = 12;

/**
 * ワールド座標 (wx, wy) が、動かせる OUT(`movable` に入るラベル)のタグの上ならそのラベル。そうでなければ null。
 * タグの長方形を上と左右へ少し広げて判定し、点のまわり(配線を引き始める所)と点より下は含めない。
 * 押した位置が 2 つのタグに入るときは、`markers` の後のもの(上に描かれたもの)。
 */
export function hitMarkerTag(markers: readonly Marker[], movable: ReadonlySet<string>, wx: number, wy: number, scale: number): string | null {
  const core = Math.max(9, POINT_CORE_SCREEN_PX / scale);
  let found: string | null = null;
  for (const m of markers) {
    if (m.rail || !movable.has(m.label)) continue;
    const px = m.x * CELL;
    const py = m.y * CELL;
    if (Math.hypot(wx - px, wy - py) <= core) continue;
    const t = markerTagRect(m, markers);
    const padY = Math.max(2, (TAG_TAP_SCREEN_PX / scale - (t.y1 - t.y0)) / 2);
    const padX = Math.max(2, 4 / scale);
    if (wx >= t.x0 - padX && wx <= t.x1 + padX && wy >= t.y0 - padY && wy <= t.y1 + 2) found = m.label;
  }
  return found;
}
