import { describe, expect, it } from 'vitest';
import { addPart } from '../board/model';
import type { BoardState } from '../board/model';
import { createInitialSave, fitBoardToInventory, placeableItemCount } from '../game/progress';
import { trayItems, trayTypes } from '../ui/placement';
import { customStageFromLab, customStageId } from './custom';
import type { CustomStageInput } from './custom';
import { evaluateBoard } from './evaluate';
import { LAB_SAMPLES } from './labSamples';
import { isInventoryFree } from './types';
import type { StageDef } from './types';

// 見本の「分圧」: 9 V(p1)→ 10 kΩ(p2)→ OUT1 → 20 kΩ(p3)→ GND
const divider = LAB_SAMPLES.find((s) => s.title === '分圧')!.file;

const input = (over: Partial<CustomStageInput> = {}): CustomStageInput => ({
  settings: divider.settings,
  board: divider.board,
  removed: ['p3'],
  mode: 'blank',
  title: '分圧を作ろう',
  goal: 'OUT1 を目標と同じにしよう',
  tolerance: 0.05,
  sameTypeUnlimited: false,
  hints: [],
  ...over,
});

const make = (over: Partial<CustomStageInput> = {}): StageDef => {
  const r = customStageFromLab(input(over));
  if ('error' in r) throw new Error(r.error);
  return r.stage;
};

const errorOf = (over: Partial<CustomStageInput>): string => {
  const r = customStageFromLab(input(over));
  return 'error' in r ? r.error : '';
};

describe('customStageFromLab(T108)', () => {
  it('熱雑音の設定でも、自作の問題の面には熱雑音がない(T139)', () => {
    expect(make({ settings: { ...divider.settings, noise: true } }).thermalNoise).toBeUndefined();
  });

  it('blank: 残す部品が固定、外した部品と配線すべてが想定解、limits は外した種類の数', () => {
    const s = make();
    expect(s.id).toBe(0);
    expect(s.custom).toBe(true);
    expect(isInventoryFree(s)).toBe(true);
    expect(s.fixedParts.map((p) => [p.id, p.type, p.value, p.fixed])).toEqual([
      ['f1', 'battery', 9, true],
      ['f2', 'resistor', 10000, true],
    ]);
    expect(s.reference.parts).toEqual([{ id: 'p1', type: 'resistor', x: 6, y: 7, rot: 90, value: 20000 }]);
    expect(s.reference.wires.map((w) => w.id)).toEqual(divider.board.wires.map((_, i) => `w${i + 1}`));
    expect(s.fixedWires).toBeUndefined();
    expect(s.slots).toBeUndefined();
    expect(s.limits).toEqual({ resistor: 1 });
    expect(s.judge).toEqual({ type: 'waveform', tolerance: 0.05 });
    expect(s.circuitName).toBe('分圧を作ろう');
    expect(s.durationS).toBe(1);
    expect(s.dtS).toBeCloseTo(1e-4, 12);
    // 測定点は残っている OUT1 だけ
    expect(s.markers).toEqual([{ label: 'OUT1', x: 12, y: 3 }]);
    expect(s.probes).toEqual([{ kind: 'voltage', marker: 'OUT1', label: 'OUT1' }]);
    expect(s.hints.length).toBe(1);
  });

  it('blank: 想定解は合格し、空の盤は不合格', () => {
    const s = make();
    expect(evaluateBoard(s, s.reference).judge?.passed).toBe(true);
    expect(evaluateBoard(s, { parts: [], wires: [] }).judge?.passed).toBe(false);
  });

  it('fill: 配線はすべて固定、外した部品の場所が置き場所の印、想定解は部品だけ', () => {
    const s = make({ mode: 'fill' });
    expect(s.fixedWires?.length).toBe(divider.board.wires.length);
    expect(s.fixedWires?.every((w, i) => w.id === `fw${i + 1}` && w.fixed === true)).toBe(true);
    expect(s.slots).toEqual([{ type: 'resistor', x: 6, y: 7, rot: 90 }]);
    expect(s.reference.parts.length).toBe(1);
    expect(s.reference.wires).toEqual([]);
    expect(evaluateBoard(s, s.reference).judge?.passed).toBe(true);
    expect(evaluateBoard(s, { parts: [], wires: [] }).judge?.passed).toBe(false);
  });

  it('同じ種類は何個でも: limits が 99。fromS・ヒントも入る', () => {
    const s = make({ removed: ['p2', 'p3'], sameTypeUnlimited: true, fromS: 0.5, tolerance: 0.1, hints: [' 半分より上 ', '', '20 kΩ'] });
    expect(s.limits).toEqual({ resistor: 99 });
    expect(s.judge).toEqual({ type: 'waveform', tolerance: 0.1, fromS: 0.5 });
    expect(s.hints).toEqual(['半分より上', '20 kΩ']);
    expect(s.fixedParts.length).toBe(1);
  });

  it('観測時間が短い(刻み 1e-6)ときも作れる(dtS は実験室と同じ規則)', () => {
    const rc = LAB_SAMPLES.find((x) => x.title === 'RC ローパス')!.file;
    const cap = rc.board.parts.find((p) => p.type === 'capacitor')!;
    const s = make({ settings: rc.settings, board: rc.board, removed: [cap.id] });
    expect(s.dtS).toBeCloseTo(1e-6, 15);
    expect(s.allowedValues?.capacitor).toContain(1e-7);
    expect(s.limits).toEqual({ capacitor: 1 });
  });

  it('何も外さない・題が空・誤差が候補にない・ヒントが 4 つは error', () => {
    expect(errorOf({ removed: [] })).toMatch(/1 つ以上/);
    expect(errorOf({ removed: ['nope'] })).toMatch(/1 つ以上/);
    expect(errorOf({ removed: [], mode: 'fill' })).toMatch(/1 つ以上/);
    expect(errorOf({ title: '  ' })).toMatch(/題/);
    expect(errorOf({ tolerance: 0.2 })).toMatch(/誤差/);
    expect(errorOf({ hints: ['a', 'b', 'c', 'd'] })).toMatch(/3 つまで/);
  });

  it('電池だけを外すと error。電池を他の部品と一緒に外すのはよい', () => {
    expect(errorOf({ removed: ['p1'] })).toBe('電池・信号源だけを外すことはできません');
    expect(errorOf({ removed: ['p1'], mode: 'fill' })).toBe('電池・信号源だけを外すことはできません');
    const s = make({ removed: ['p1', 'p3'] });
    expect(s.limits).toEqual({ battery: 1, resistor: 1 });
  });

  it('外しても目標が 0 V のまま(空でも合格)は error', () => {
    // OUT1 を GND に直結し、電池 → 10 kΩ は OUT1 につながない
    let board: BoardState = { parts: [], wires: [], markerOff: ['OUT2', 'OUT3'] };
    board = addPart(board, { type: 'battery', x: 2, y: 8, rot: 90, value: 9 });
    board = addPart(board, { type: 'resistor', x: 6, y: 3, rot: 90, value: 10000 });
    board = {
      ...board,
      wires: [
        { id: 'w1', from: { x: 2, y: 10 }, to: { x: 2, y: 12 } },
        { id: 'w2', from: { x: 2, y: 8 }, to: { x: 2, y: 3 } },
        { id: 'w3', from: { x: 2, y: 3 }, to: { x: 6, y: 3 } },
        { id: 'w4', from: { x: 12, y: 3 }, to: { x: 12, y: 12 } },
      ],
    };
    expect(errorOf({ board, removed: [board.parts[1].id] })).toBe('部品を置かなくても目標と同じになります');
  });

  it('想定解がショートなら error', () => {
    // 電池の + を GND に直結する
    const board: BoardState = { ...divider.board, wires: [...divider.board.wires, { id: 'w99', from: { x: 2, y: 3 }, to: { x: 0, y: 3 } }, { id: 'w98', from: { x: 0, y: 3 }, to: { x: 0, y: 12 } }] };
    expect(errorOf({ board })).toMatch(/ショート/);
  });

  it('遊ぶときの id は 1000 から', () => {
    expect(customStageId(0)).toBe(1000);
    expect(customStageId(3)).toBe(1003);
  });
});

describe('自作の問題は手持ちを使わない(T108)', () => {
  const s = make();
  const save = { ...createInitialSave(), inventory: {} };

  it('手持ち 0 の抵抗を上限 1 まで置ける。2 個目は上限で置けない', () => {
    expect(placeableItemCount(save, s, { parts: [], wires: [] }, 'resistor:20000')).toBe(1);
    expect(placeableItemCount(save, s, { parts: [], wires: [] }, 'resistor:47')).toBe(1);
    const one = addPart({ parts: [], wires: [] }, { type: 'resistor', x: 6, y: 7, rot: 90, value: 20000 });
    expect(placeableItemCount(save, s, one, 'resistor:20000')).toBe(0);
    expect(placeableItemCount(save, s, one, 'resistor:1000')).toBe(0);
    expect(placeableItemCount(save, s, { parts: [], wires: [] }, 'capacitor:0.000001')).toBe(0); // limits にない種類
  });

  it('トレイは limits が 1 以上の種類で、値は候補のすべて', () => {
    expect(trayTypes(s, save)).toEqual(['resistor']);
    expect(trayItems(save, s, 'resistor').length).toBeGreaterThan(10);
  });

  it('fitBoardToInventory は手持ちを見ず、上限だけで外す', () => {
    let b = addPart({ parts: [], wires: [] }, { type: 'resistor', x: 6, y: 7, rot: 90, value: 20000 });
    expect(fitBoardToInventory(save, s, b)).toBe(b);
    b = addPart(b, { type: 'resistor', x: 9, y: 7, rot: 90, value: 20000 });
    expect(fitBoardToInventory(save, s, b).parts.length).toBe(1);
  });
});
