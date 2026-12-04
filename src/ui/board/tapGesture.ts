import { stageMarkers } from '../../stages/types';
import type { GridPoint } from '../../board/model';
import { isDoubleTap } from '../hit';
import { snapPlacement } from '../placement';
import { connectedWires } from '../wiring';
import { BOX_HIDDEN } from './blackBoxMark';
import type { InteractionCtx } from './context';
import { tapFixedPart } from './fixedTap';
import type { ProbeEdit } from './probeEdit';
import type { Selection } from './selection';
import type { TesterMode } from './testerMode';

/** 押した位置にあったもの(押して動かさずに離したときの処理に要る分)。 */
export interface PressTarget {
  partId: string | null;
  wireId: string | null;
  point: GridPoint | null;
  pin: GridPoint | null;
  tag: string | null;
}

/**
 * 盤を押して動かさずに離した(タップ)ときの処理: ピン・測定点・品物の配置・固定部品のカード・選択・ダブルタップ。
 * ダブルタップの検出用に直前のタップを覚える。
 */
export function createTapHandler(ctx: InteractionCtx, selection: Selection, tester: TesterMode, probes: ProbeEdit): (g: PressTarget, w: { x: number; y: number }, timeStamp: number) => void {
  const { stage, viewport } = ctx.opts;
  const placing = (): boolean => ctx.armed !== null || ctx.probeArmed;
  let lastTap: { id: string; time: number } | null = null;

  return (g, w, timeStamp) => {
    if (g.pin) {
      tester.toggle(g.pin);
    } else if (tester.isOn() && !placing()) {
      // テスター中は選択しない(操作パネルはテスターをオフにすると使える)。ブラックボックスの中は読めない(T106)
      if (tester.hiddenAt(w)) {
        selection.flash(BOX_HIDDEN);
      } else {
        // ピンを立てられない空き地のタップでテスターをオフにして編集に戻る。ピンは残す(T214)
        tester.setOn(false);
        ctx.opts.onToolChange();
      }
    } else if (ctx.probeArmed) {
      probes.place(w); // 実験室の測定点を足す(T90)
    } else if (ctx.armed) {
      const at = snapPlacement(w.x, w.y);
      selection.place(ctx.armed, at.x, at.y);
    } else if (g.tag && stage.lab) {
      probes.select(g.tag); // 実験室の測定点のタグのタップ(T90)
    } else if (!g.partId && !g.wireId && !g.point && tapFixedPart(ctx, w, viewport.getView().scale)) {
      // 固定部品のタップは部品カードを開く(T62)。選択はしない
    } else {
      ctx.selected = g.partId;
      ctx.selectedWire = g.wireId;
      ctx.selectedMarker = null;
      ctx.multi = null;
      if (g.wireId && isDoubleTap(lastTap, g.wireId, timeStamp)) {
        // 配線のダブルタップ: つながった配線をまとめて選ぶ
        lastTap = null;
        const ids = connectedWires(ctx.present(), stageMarkers(stage, ctx.present()), g.wireId);
        ctx.selectedWire = null;
        ctx.multi = ids.length > 0 ? { parts: [], wires: ids } : null;
      } else if (g.wireId) {
        lastTap = { id: g.wireId, time: timeStamp };
      } else if (g.partId) {
        // 部品の本体のダブルタップ(300 ms 以内)で回す
        if (isDoubleTap(lastTap, g.partId, timeStamp)) {
          lastTap = null;
          selection.rotateSelected();
        } else {
          lastTap = { id: g.partId, time: timeStamp };
        }
      } else {
        lastTap = null;
      }
    }
  };
}
