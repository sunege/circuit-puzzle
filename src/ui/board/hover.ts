import type { GridPoint } from '../../board/model';
import { movableMarkerLabels } from '../../stages/fixtures';
import { stageMarkers } from '../../stages/types';
import { pickTarget } from '../hit';
import type { InteractionCtx } from './context';
import { CELL } from './geometry';
import { hitMarkerTag } from './markerHit';
import { pickableFixedIds } from './repair';
import { pressOnSelection } from './selectionDrag';
import { s } from './svg';

// マウスのホバー(T34): 接続点・部品の本体・配線の上でカーソルを変え、接続点は少し大きな輪で示す。
// タッチでは何もしない。

export interface Hover {
  /** マウスが動いた(ボタンを押していないとき)。world は盤のワールド座標。 */
  move(world: { x: number; y: number }, testerOn: boolean): void;
  /** ホバーを消す(盤の外に出た・押した)。 */
  clear(): void;
  /** 描き直しのあとに輪を付け直す(svg の中身は毎回作り直される)。 */
  draw(): void;
}

const CLASSES = ['hover-pointer', 'hover-grab'] as const;
type CursorClass = (typeof CLASSES)[number] | null;

export function createHover(ctx: InteractionCtx): Hover {
  const { svg, stage, viewport } = ctx.opts;
  let key = '';
  let point: GridPoint | null = null;
  let ring: SVGElement | null = null;

  const setCursor = (c: CursorClass): void => {
    for (const x of CLASSES) svg.classList.toggle(x, x === c);
  };

  const draw = (): void => {
    ring?.remove();
    ring = point ? s('circle', { cx: point.x * CELL, cy: point.y * CELL, r: 8, class: 'hover-point' }) : null;
    if (ring) svg.append(ring);
  };

  const set = (nextKey: string, cursor: CursorClass, p: GridPoint | null): void => {
    if (nextKey === key) return;
    key = nextKey;
    point = p;
    setCursor(cursor);
    draw();
  };

  return {
    move(world, testerOn) {
      // トレイで品物を選んでいる間は「置く」操作なので、ホバーの印は出さない
      if (ctx.armed || ctx.tool || ctx.probeArmed) {
        set('', null, null);
        return;
      }
      const markers = stageMarkers(stage, ctx.present());
      const scale = viewport.getView().scale;
      // 動かせる OUT のタグはつかめる(T88)
      const tag = testerOn ? null : hitMarkerTag(markers, movableMarkerLabels(stage), world.x, world.y, scale);
      if (tag) return set(`tag${tag}`, 'hover-grab', null);
      const hit = pickTarget(ctx.present(), markers, world.x, world.y, scale, { selectedId: ctx.selected, armed: false, movable: pickableFixedIds(stage) });
      const locked = stage.fault !== undefined; // 故障の面は線を引けず部品も動かせない(T104)
      if (!testerOn && !locked && pressOnSelection(ctx.present(), ctx.multi, hit, world, scale)) set(`sel${hit.kind}`, 'hover-grab', null); // 範囲で選んだものはつかんで動かす(T211)
      else if (hit.kind === 'point' && locked && !testerOn) set('', null, null);
      else if (hit.kind === 'point') set(`p${hit.point.x},${hit.point.y}`, 'hover-pointer', hit.point);
      else if (hit.kind === 'part') set(`part${hit.id}`, testerOn || locked ? 'hover-pointer' : 'hover-grab', null);
      else if (hit.kind === 'wire') {
        const b = hit.branch;
        set(b ? `w${hit.id}:${b.x},${b.y}` : `w${hit.id}`, 'hover-pointer', b);
      } else set('', null, null);
    },
    clear() {
      set('', null, null);
    },
    draw,
  };
}
