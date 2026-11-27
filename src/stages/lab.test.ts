import { describe, expect, it } from 'vitest';
import { evaluateBoard } from './evaluate';
import { allStages, getStage } from './index';
import { LAB_DEFAULT_SOURCE, LAB_STAGE, LAB_STAGE_ID, labInitialBoard } from './lab';
import { isFreeStage } from './types';
import { validateStage } from './validate';
import type { BoardState } from '../board/model';
import { applyClear, canPlayLab, createInitialSave, saveLabBoard } from '../game/progress';
import { parseSave } from '../game/save';

describe('実験室の定義(T72)', () => {
  it('validateStage を通り、自由な面で lab が付く', () => {
    expect(validateStage({ ...JSON.parse(JSON.stringify(LAB_STAGE)) }).id).toBe(LAB_STAGE_ID);
    expect(LAB_STAGE.lab).toBe(true);
    expect(isFreeStage(LAB_STAGE)).toBe(true);
    expect(LAB_STAGE.board).toEqual({ cols: 15, rows: 13 });
  });

  it('allStages() に入らず、getStage では返る', () => {
    expect(allStages().some((s) => s.id === LAB_STAGE_ID)).toBe(false);
    expect(getStage(LAB_STAGE_ID)).toBe(LAB_STAGE);
  });

  it('固定部品はなく、初めの盤面(電池 9 V と信号源)はふつうの部品で評価できる(T89)', () => {
    expect(LAB_STAGE.fixedParts).toEqual([]);
    const board = labInitialBoard();
    expect(board.parts.map((p) => [p.type, p.fixed])).toEqual([['battery', undefined], ['acSource', undefined]]);
    expect(board.parts[1].params).toEqual(LAB_DEFAULT_SOURCE);
    expect(evaluateBoard(LAB_STAGE, board).issues).toEqual([]);
  });
});

describe('実験室の進行とセーブ(T72)', () => {
  it('canPlayLab は面 10 をクリアしてから', () => {
    const none = createInitialSave();
    expect(canPlayLab(none)).toBe(false);
    const board: BoardState = { parts: [], wires: [] };
    const cleared = applyClear(none, 10, { clear: true, precision: false, cost: false }, board).save;
    expect(canPlayLab(cleared)).toBe(true);
  });

  const labBoard: BoardState = {
    parts: [...labInitialBoard().parts, { id: 'p3', type: 'resistor', x: 5, y: 3, rot: 0, value: 1000 }],
    wires: [],
  };

  it('lab 付きのセーブが往復する(盤面は stages に入らない)', () => {
    let save = saveLabBoard(createInitialSave(), labBoard);
    save = JSON.parse(JSON.stringify(save));
    const back = parseSave(save);
    expect(back?.lab?.board?.parts.map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
    expect(back?.lab?.source).toBeUndefined(); // source は書かない(T89)
    expect(back?.stages).toEqual({});
  });

  it('不正な lab はその項目だけ捨てる', () => {
    const base = JSON.parse(JSON.stringify(createInitialSave()));
    const badSource = parseSave({ ...base, lab: { board: labBoard, source: { amplitude: 'x', hz: 1 } } });
    expect(badSource?.lab?.board).toBeDefined();
    expect(badSource?.lab?.source).toBeUndefined();
    const badBoard = parseSave({ ...base, lab: { board: { parts: 3 }, source: LAB_DEFAULT_SOURCE } });
    expect(badBoard?.lab?.board).toBeUndefined();
    expect(badBoard?.lab?.source).toEqual(LAB_DEFAULT_SOURCE);
    expect(parseSave({ ...base, lab: 5 })?.lab).toBeUndefined();
    expect(parseSave({ ...base, lab: { board: 1, source: 2 } })?.lab).toBeUndefined();
  });
});
