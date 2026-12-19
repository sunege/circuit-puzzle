// 回路の図の検証(validate.ts から分けた。T344)。
import { terminalPositions } from '../board/model';
import type { BoardState } from '../board/model';
import { stageMarkers } from '../stages/types';
import type { StageDef } from '../stages/types';
import { figureDrawBoard, fixedWireIds, focusArea, inArea } from './figure';
import type { CircuitFigure, FigureCallout } from './types';
import { arr, baseBoard, editFields, fail, idList, num, obj, optTrue, str } from './validate';
import type { Obj, StageOf } from './validate';

function callout(v: unknown, path: string, stage: StageDef, ids: Set<string>): FigureCallout {
  const o = obj(v, path);
  const out: FigureCallout = { text: str(o.text, `${path}.text`) };
  const hasXY = o.x !== undefined || o.y !== undefined;
  const kinds = [o.part !== undefined, o.marker !== undefined, hasXY].filter(Boolean).length;
  if (kinds !== 1) fail(path, 'は part・marker・(x と y)のどれか 1 つだけを持ちます');
  if (o.part !== undefined) {
    out.part = str(o.part, `${path}.part`);
    if (!ids.has(out.part)) fail(`${path}.part`, `の ${out.part} が図のボードにありません`);
  } else if (o.marker !== undefined) {
    out.marker = str(o.marker, `${path}.marker`);
    if (!stageMarkers(stage).some((m) => m.label === out.marker)) fail(`${path}.marker`, `の ${out.marker} がステージ ${stage.id} の印にありません`);
  } else {
    const x = num(o.x, `${path}.x`);
    const y = num(o.y, `${path}.y`);
    for (const [k, n, max] of [['x', x, stage.board.cols], ['y', y, stage.board.rows]] as const) {
      if (!Number.isInteger(n) || n < 0 || n > max) fail(`${path}.${k}`, `はボードの中の整数でなければなりません(0〜${max})`);
    }
    out.x = x;
    out.y = y;
  }
  return out;
}

/** 拡大する範囲(`focus`)。目立たせる部品・吹き出し・外に出すタグは、範囲の中になければならない。 */
function focusField(v: unknown, at: string, path: string, stage: StageDef, ids: Set<string>, out: CircuitFigure): void {
  const focus = idList(v, at, ids);
  if (focus.length === 0) fail(at, 'は 1 つ以上必要です');
  for (const id of focus) if (out.remove?.includes(id)) fail(at, `の ${id} は remove した部品です`);
  const board: BoardState = figureDrawBoard(stage, out);
  const area = focusArea(board, focus);
  const partIn = (id: string): boolean => board.parts.some((p) => p.id === id && terminalPositions(p).every((t) => inArea(area, t)));
  const markerIn = (label: string): boolean => stageMarkers(stage, board).some((m) => m.label === label && !m.rail && inArea(area, m));
  for (const id of out.highlight ?? []) if (!partIn(id)) fail(`${path}.highlight`, `の ${id} が focus の範囲に入っていません`);
  out.callouts?.forEach((c, i) => {
    const ok = c.part !== undefined ? partIn(c.part) : c.marker !== undefined ? markerIn(c.marker) : inArea(area, { x: c.x ?? 0, y: c.y ?? 0 });
    if (!ok) fail(`${path}.callouts[${i}]`, `の「${c.text}」の付け先が focus の範囲に入っていません`);
  });
  for (const label of out.tagOut ?? []) if (!markerIn(label)) fail(`${path}.tagOut`, `の印「${label}」が focus の範囲に入っていません`);
  out.focus = focus;
}

export function circuitFigure(o: Obj, path: string, stageOf: StageOf): CircuitFigure {
  const stage = stageOf(o.stage, `${path}.stage`, 'circuit');
  if (o.show !== 'fixed' && o.show !== 'reference') fail(`${path}.show`, "は 'fixed' か 'reference' でなければなりません");
  const out: CircuitFigure = { kind: 'circuit', stage: stage.id, show: o.show };
  const parts = baseBoard(stage, o.show).parts;
  const ids = new Set(parts.map((p) => p.id));
  editFields(o, path, stage, parts, ids, out);
  if (o.highlight !== undefined) {
    out.highlight = idList(o.highlight, `${path}.highlight`, ids);
    for (const id of out.highlight) if (out.remove?.includes(id)) fail(`${path}.highlight`, `の ${id} は remove した部品です`);
  }
  if (o.removeWires !== undefined) {
    const wireIds = new Set(baseBoard(stage, o.show).wires.map((w) => w.id));
    out.removeWires = idList(o.removeWires, `${path}.removeWires`, wireIds);
    // 評価(evaluateBoard)は固定の配線を足し直すので、固定の配線を外した図には数値を重ねられない
    const fixed = fixedWireIds(stage);
    if ((o.readings || o.currents || o.potential || o.flow) && out.removeWires.some((id) => fixed.has(id))) {
      fail(`${path}.removeWires`, 'に固定の配線があるときは、readings・currents・potential・flow と一緒には使えません');
    }
  }
  if (o.hideValue !== undefined) {
    out.hideValue = idList(o.hideValue, `${path}.hideValue`, ids);
    for (const id of out.hideValue) if (out.remove?.includes(id)) fail(`${path}.hideValue`, `の ${id} は remove した部品です`);
  }
  if (o.callouts !== undefined) {
    const list = arr(o.callouts, `${path}.callouts`);
    if (list.length < 1 || list.length > 3) fail(`${path}.callouts`, 'は 1〜3 個でなければなりません');
    out.callouts = list.map((c, i) => callout(c, `${path}.callouts[${i}]`, stage, ids));
  }
  if (o.tagOut !== undefined) {
    const list = arr(o.tagOut, `${path}.tagOut`);
    if (list.length < 1 || list.length > 2) fail(`${path}.tagOut`, 'は 1〜2 個でなければなりません');
    out.tagOut = list.map((v, i) => {
      const label = str(v, `${path}.tagOut[${i}]`);
      if (!stage.markers.some((m) => m.label === label)) fail(`${path}.tagOut[${i}]`, `の印「${label}」がステージ ${stage.id} にありません`);
      return label;
    });
  }
  if (o.focus !== undefined) focusField(o.focus, `${path}.focus`, path, stage, ids, out);
  for (const k of ['readings', 'currents', 'potential', 'flow'] as const) {
    const t = optTrue(o[k], `${path}.${k}`);
    if (t) out[k] = t;
  }
  if (o.hideReading !== undefined) {
    if (!out.readings) fail(`${path}.hideReading`, 'は readings と一緒に使います');
    out.hideReading = arr(o.hideReading, `${path}.hideReading`).map((v, i) => {
      const label = str(v, `${path}.hideReading[${i}]`);
      if (!stage.probes.some((p) => p.label === label)) fail(`${path}.hideReading[${i}]`, `の ${label} がステージ ${stage.id} の測定点にありません`);
      return label;
    });
  }
  if (o.atS !== undefined) {
    const a = num(o.atS, `${path}.atS`);
    if (!(a >= 0 && a <= stage.durationS)) fail(`${path}.atS`, `は 0 以上 ${stage.durationS} 以下でなければなりません(${a})`);
    if (!(out.readings || out.currents || out.potential || out.flow)) fail(`${path}.atS`, 'は readings・currents・potential・flow と一緒に使います');
    out.atS = a;
  }
  return out;
}
