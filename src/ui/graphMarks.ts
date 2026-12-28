import type { BoardState } from '../board/model';
import { partSwitchEvents } from '../board/netlist';
import type { Burn } from '../stages/burn';
import { KIND_NAME } from '../stages/burn';
import { s } from './board/svg';
import { isTimingLocked } from '../stages/types';
import type { StageDef } from '../stages/types';

export interface SwitchMark {
  t: number;
  label: string;
}

/**
 * グラフに縦線を引くスイッチの時刻。時刻が決まっている面は stage.switchEvents から、
 * 決められる面(T70)は board のスイッチ・切替スイッチの timing から作る(t = 0 の最初の状態は線にしない)。
 * 部品が 2 つ以上ならラベルは S1・S2…(board.parts の並び順)で区別する。
 */
export function switchMarks(stage: StageDef, board?: BoardState): SwitchMark[] {
  const marks: SwitchMark[] = [];
  if (!isTimingLocked(stage)) {
    const parts = (board?.parts ?? []).filter((p) => p.type === 'switch' || p.type === 'spdt');
    parts.forEach((part, i) => {
      const name = parts.length > 1 ? `S${i + 1}` : part.type === 'switch' ? 'スイッチ' : '切替';
      for (const e of partSwitchEvents(part, {})) {
        if (e.t <= 0) continue;
        const what = 'closed' in e ? (e.closed ? '閉' : '開') : e.to === 'b' ? '→ 下' : '→ 上';
        marks.push({ t: e.t, label: `${name} ${what}` });
      }
    });
    return marks.sort((a, b) => a.t - b.t);
  }
  for (const e of stage.switchEvents?.switch ?? []) marks.push({ t: e.t, label: e.closed ? 'スイッチ ON' : 'スイッチ OFF' });
  for (const e of stage.switchEvents?.spdt ?? []) marks.push({ t: e.t, label: '切替' });
  return marks.sort((a, b) => a.t - b.t);
}

export interface BurnMark {
  t: number;
  label: string;
}

/** グラフに引く焼けた印。いちばん早い atS の 1 本だけ(T136)。焼けた部品がなければ null。 */
export function burnMark(burned: readonly Burn[]): BurnMark | null {
  let first: Burn | null = null;
  for (const b of burned) if (!first || b.atS < first.atS) first = b;
  return first ? { t: first.atS, label: `焼けた(${KIND_NAME[first.kind]})` } : null;
}

const LABEL_EM = 10; // ラベルの 1 文字の幅の見積もり(px)

/** ラベルの x の範囲(右端に近いときは線の左側に出す)。 */
function labelSpan(x: number, label: string, x1: number): [number, number] {
  const w = label.length * LABEL_EM;
  return x > x1 - 60 ? [x - 3 - w, x - 3] : [x + 3, x + 3 + w];
}

/** 焼けた印の縦線とラベル(スイッチの印と同じ描き方)。スイッチのラベルと重なるときは 1 段上げる。見えている区間の外なら描かない。textUp はラベルを枠の下端から上げる量(省略は自動)。 */
export function appendBurnMark(
  svg: SVGSVGElement,
  mark: BurnMark,
  g: { xAt: (t: number) => number; x0: number; x1: number; y0: number; y1: number; switches: readonly SwitchMark[]; textUp?: number },
): void {
  const x = g.xAt(mark.t);
  if (x < g.x0 || x > g.x1) return;
  const [a, b] = labelSpan(x, mark.label, g.x1);
  const overlaps = g.switches.some((m) => {
    const sx = g.xAt(m.t);
    if (sx < g.x0 || sx > g.x1) return false;
    const [c, d] = labelSpan(sx, m.label, g.x1);
    return a < d && c < b;
  });
  const nearRight = x > g.x1 - 60;
  const attrs = { 'data-t': mark.t };
  svg.append(
    s('line', { class: 'g-burn-mark', ...attrs, x1: x, x2: x, y1: g.y1, y2: g.y0 }),
    s('text', { class: 'g-burn-mark g-burn-text', ...attrs, x: nearRight ? x - 3 : x + 3, y: g.y0 - (g.textUp ?? (overlaps ? 16 : 4)), 'text-anchor': nearRight ? 'end' : 'start' }, mark.label),
  );
}

/** 再生の時刻 t が届いていない焼けた印を隠す。 */
export function showBurnMarksAt(svg: Element, t: number): void {
  svg.querySelectorAll('.g-burn-mark[data-t]').forEach((e) => {
    e.toggleAttribute('hidden', t < Number(e.getAttribute('data-t')));
  });
}
