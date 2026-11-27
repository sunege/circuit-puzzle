import { describe, expect, it } from 'vitest';
import { validateBoard } from '../board/model';
import type { BoardState } from '../board/model';
import { createInitialSave, saveLabBoard } from '../game/progress';
import { parseSave } from '../game/save';
import { markerAddCheck, markerRemoveCheck } from '../ui/placement';
import { evaluateBoard } from './evaluate';
import { movableMarkerLabels } from './fixtures';
import { getStage } from './index';
import { LAB_STAGE, labInitialBoard, migrateLabBoard } from './lab';
import { netlistContextOf, stageMarkers, constraintsOf } from './types';

const outs = (b: BoardState): string[] => stageMarkers(LAB_STAGE, b).filter((m) => !m.rail).map((m) => m.label);

describe('実験室の測定点(T90)', () => {
  it('LAB_STAGE は OUT1〜OUT3 を持ち、すべて動かせる', () => {
    expect(LAB_STAGE.markers.map((m) => [m.label, m.x, m.y])).toEqual([['OUT1', 12, 3], ['OUT2', 12, 8], ['OUT3', 12, 10]]);
    expect([...movableMarkerLabels(LAB_STAGE)]).toEqual(['OUT1', 'OUT2', 'OUT3']);
  });

  it('初めの盤面は OUT1・OUT2 の 2 つ(markerOff: OUT3)', () => {
    const b = labInitialBoard();
    expect(b.markerOff).toEqual(['OUT3']);
    expect(outs(b)).toEqual(['OUT1', 'OUT2']);
    expect(netlistContextOf(LAB_STAGE, b).probes.map((p) => p.label)).toEqual(['OUT1', 'OUT2']);
    const ev = evaluateBoard(LAB_STAGE, b);
    expect(ev.issues).toEqual([]);
    expect(ev.probes).toHaveLength(2);
    expect(ev.probeLabels).toEqual(['OUT1', 'OUT2']);
  });

  it('markerOff がなければ 3 つ、OUT1 を消すと OUT2・OUT3 の 2 つ', () => {
    const none: BoardState = { parts: [], wires: [] };
    expect(outs(none)).toEqual(['OUT1', 'OUT2', 'OUT3']);
    expect(evaluateBoard(LAB_STAGE, none).probes).toHaveLength(3);
    const r = markerRemoveCheck(none, LAB_STAGE, 'OUT1');
    expect(r.ok && r.board.markerOff).toEqual(['OUT1']);
    if (!r.ok) throw new Error('消せるはず');
    expect(evaluateBoard(LAB_STAGE, r.board).probeLabels).toEqual(['OUT2', 'OUT3']);
  });

  it('最後の 1 つは消せない', () => {
    const one: BoardState = { parts: [], wires: [], markerOff: ['OUT2', 'OUT3'] };
    const r = markerRemoveCheck(one, LAB_STAGE, 'OUT1');
    expect(r).toEqual({ ok: false, reason: '測定点は 1 つ以上必要です' });
    expect(validateBoard(one, constraintsOf(LAB_STAGE))).toEqual([]);
    const all: BoardState = { parts: [], wires: [], markerOff: ['OUT1', 'OUT2', 'OUT3'] };
    expect(validateBoard(all, constraintsOf(LAB_STAGE)).length).toBeGreaterThan(0);
  });

  it('足す: 消えている番号の小さいラベルがその点に出る。3 つあれば足せず、置けない点は理由', () => {
    const b = labInitialBoard();
    const r = markerAddCheck(b, LAB_STAGE, { x: 6, y: 5 });
    if (!r.ok) throw new Error(r.reason);
    expect(r.board.markerOff).toEqual([]);
    expect(r.board.markerMoves).toEqual({ OUT3: { x: 6, y: 5 } });
    expect(outs(r.board)).toEqual(['OUT1', 'OUT2', 'OUT3']);
    expect(stageMarkers(LAB_STAGE, r.board).find((m) => m.label === 'OUT3')).toMatchObject({ x: 6, y: 5 });
    expect(markerAddCheck(r.board, LAB_STAGE, { x: 3, y: 3 })).toMatchObject({ ok: false });
    expect(markerAddCheck(b, LAB_STAGE, { x: 12, y: 3 })).toMatchObject({ ok: false, reason: 'ほかの測定点と重なります' }); // OUT1 の点
    expect(markerAddCheck(b, LAB_STAGE, { x: 3, y: 12 })).toMatchObject({ ok: false }); // GND レール
    expect(markerAddCheck(b, LAB_STAGE, { x: 99, y: 3 })).toMatchObject({ ok: false });
    // 消した OUT1・OUT3 のあとは OUT1 が先に戻る
    const two = markerRemoveCheck(b, LAB_STAGE, 'OUT1');
    if (!two.ok) throw new Error('消せるはず');
    const again = markerAddCheck(two.board, LAB_STAGE, { x: 2, y: 2 });
    expect(again.ok && again.board.markerMoves?.OUT1).toEqual({ x: 2, y: 2 });
  });

  it('OUT3 を足して動かした盤面がセーブで往復する(空の markerOff も残る)', () => {
    const r = markerAddCheck(labInitialBoard(), LAB_STAGE, { x: 6, y: 5 });
    if (!r.ok) throw new Error(r.reason);
    const save = JSON.parse(JSON.stringify(saveLabBoard(createInitialSave(), r.board)));
    const back = parseSave(save)?.lab?.board;
    expect(back?.markerOff).toEqual([]);
    expect(back?.markerMoves).toEqual({ OUT3: { x: 6, y: 5 } });
    expect(migrateLabBoard(back as BoardState)).toBe(back); // 空の markerOff は新しい形
  });

  it('T89 より前の保存(markerOff なし)は移すとき OUT3 を消した形になる。不正な markerOff は捨てる', () => {
    const old: BoardState = { parts: [], wires: [] };
    expect(migrateLabBoard(old).markerOff).toEqual(['OUT3']);
    const base = JSON.parse(JSON.stringify(createInitialSave()));
    const bad = parseSave({ ...base, lab: { board: { parts: [], wires: [], markerOff: [1] } } });
    expect(bad?.lab?.board?.markerOff).toBeUndefined();
  });

  it('validateBoard: ふつうの面の markerOff は弾く。実験室の重複・未知のラベルも弾く', () => {
    const stage = getStage(1);
    expect(validateBoard({ parts: [], wires: [], markerOff: [] }, constraintsOf(stage)).length).toBeGreaterThan(0);
    expect(validateBoard({ parts: [], wires: [], markerOff: ['OUT3', 'OUT3'] }, constraintsOf(LAB_STAGE)).length).toBeGreaterThan(0);
    expect(validateBoard({ parts: [], wires: [], markerOff: ['OUT9'] }, constraintsOf(LAB_STAGE)).length).toBeGreaterThan(0);
  });
});
