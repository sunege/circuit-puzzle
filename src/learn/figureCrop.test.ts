// 回路の一部を拡大する図(focus)の切り取りと検証(T344)。
import { describe, expect, it } from 'vitest';
import type { BoardState, Marker } from '../board/model';
import { getStage } from '../stages';
import { stageMarkers } from '../stages/types';
import { cropBoard, cropSegment, figureBoard, figureCrop, figureDrawBoard, focusArea } from './figure';
import type { CircuitFigure } from './types';
import { figure } from './validate';

const rail: Marker[] = Array.from({ length: 13 }, (_, x) => ({ label: 'GND', x, y: 12, rail: true }));
// p1 は範囲の中、p2 は端子が 1 つだけ中、p3 は外。w1 は右の端を越え、w2 は全部外、w3 は範囲の左の端で終わる
const board: BoardState = {
  parts: [
    { id: 'p1', type: 'resistor', x: 4, y: 4, rot: 0, value: 1000 },
    { id: 'p2', type: 'resistor', x: 4, y: 5, rot: 90, value: 1000 },
    { id: 'p3', type: 'resistor', x: 10, y: 9, rot: 0, value: 1000 },
  ],
  wires: [
    { id: 'w1', from: { x: 6, y: 4 }, to: { x: 10, y: 4 } },
    { id: 'w2', from: { x: 10, y: 7 }, to: { x: 10, y: 9 } },
    { id: 'w3', from: { x: 3, y: 4 }, to: { x: 1, y: 4 } },
    { id: 'w4', from: { x: 4, y: 4 }, to: { x: 4, y: 5 } },
    { id: 'w5', from: { x: 3, y: 4 }, to: { x: 4, y: 4 } },
  ],
};
const markers: Marker[] = [{ label: 'OUT', x: 7, y: 4 }, { label: 'X', x: 10, y: 4 }, ...rail];
const area = focusArea(board, ['p1']);
const crop = cropBoard(board, markers, area);

describe('cropBoard', () => {
  it('範囲は端子を囲む長方形 + 1 マス', () => {
    expect(area).toEqual({ x0: 3, y0: 3, x1: 7, y1: 5 });
    expect(() => focusArea(board, ['zz'])).toThrow('zz');
  });

  it('端子が全部入る部品だけを残す', () => {
    expect(crop.board.parts.map((p) => p.id)).toEqual(['p1']);
  });

  it('配線を範囲の端で切り、外の配線は落とす', () => {
    expect(crop.board.wires).toEqual([
      { id: 'w1', from: { x: 6, y: 4 }, to: { x: 7, y: 4 } },
      { id: 'w4', from: { x: 4, y: 4 }, to: { x: 4, y: 5 } },
      { id: 'w5', from: { x: 3, y: 4 }, to: { x: 4, y: 4 } },
    ]);
    expect(board.wires[0]!.to).toEqual({ x: 10, y: 4 }); // 元の盤は変えない
  });

  it('続きのある所: 切った配線・端で終わる配線・描かない部品', () => {
    expect(crop.cuts).toEqual([
      { x: 7, y: 4, dx: 1, dy: 0 },
      { x: 3, y: 4, dx: -1, dy: 0 },
      { x: 4, y: 5, dx: 0, dy: 1 },
    ]);
    // 回路全体ではつながっている点は「浮いている」としない
    expect(crop.joined).toContainEqual({ x: 3, y: 4 });
    expect(crop.joined).toContainEqual({ x: 4, y: 5 });
  });

  it('全体でも浮いている端は、浮いたまま', () => {
    const loose: BoardState = { parts: [board.parts[0]!], wires: [{ id: 'w1', from: { x: 4, y: 4 }, to: { x: 4, y: 3 } }] };
    expect(cropBoard(loose, rail, area).joined).toEqual([]);
  });

  it('端でただ交差するだけの配線を、つながったことにしない', () => {
    // 縦の w1 と横の w2 は (7, 4) で交差するだけ。範囲の右の端が x = 7 なので、w2 はそこで切れる
    const cross: BoardState = {
      parts: [board.parts[0]!],
      wires: [
        { id: 'w1', from: { x: 7, y: 1 }, to: { x: 7, y: 9 } },
        { id: 'w2', from: { x: 6, y: 4 }, to: { x: 10, y: 4 } },
        { id: 'w3', from: { x: 7, y: 5 }, to: { x: 10, y: 5 } },
      ],
    };
    const c = cropBoard(cross, rail, area);
    expect(c.junctions).toEqual([{ x: 7, y: 5 }]); // w3 は本当につながっている
    expect(c.passing).toContainEqual({ x: 7, y: 4 });
    expect(c.passing).not.toContainEqual({ x: 7, y: 5 });
  });

  it('範囲の外の印と GND のレールは描かない', () => {
    expect(crop.markers.map((m) => m.label)).toEqual(['OUT']);
    const low = cropBoard(board, markers, { x0: 3, y0: 3, x1: 7, y1: 12 });
    expect(low.markers.filter((m) => m.rail).map((m) => m.x)).toEqual([3, 4, 5, 6, 7]);
    expect(low.board.parts.map((p) => p.id)).toEqual(['p1', 'p2']);
  });

  it('電流の区間も同じ範囲で切る', () => {
    const seg = { wireId: 'w1', from: { x: 6, y: 4 }, to: { x: 10, y: 4 }, amps: 0.002 };
    expect(cropSegment(crop, seg)).toEqual({ ...seg, to: { x: 7, y: 4 } });
    expect(cropSegment(crop, { ...seg, from: { x: 7, y: 4 } })).toBeNull();
    const lead = { wireId: 'lead:p1:a', from: { x: 4, y: 4 }, to: { x: 4.4, y: 4 }, amps: 0.002 };
    expect(cropSegment(crop, lead)).toBe(lead);
    expect(cropSegment(crop, { ...lead, wireId: 'lead:p2:a' })).toBeNull();
  });
});

describe('図の focus', () => {
  const stage = getStage(58);
  const parse = (over: Record<string, unknown>): CircuitFigure => figure({ kind: 'circuit', stage: 58, show: 'reference', ...over }, 'f', () => stage) as CircuitFigure;

  it('計算の盤は回路全体のまま、focus がなければ切り取らない', () => {
    const fig = parse({ focus: ['p4', 'p5'] });
    expect(figureBoard(stage, fig)).toEqual(figureBoard(stage, parse({})));
    expect(figureCrop(stage, parse({}), figureDrawBoard(stage, parse({})))).toBeNull();
    const c = figureCrop(stage, fig, figureDrawBoard(stage, fig))!;
    expect(c.board.parts.length).toBeLessThan(figureBoard(stage, fig).parts.length);
    expect(c.markers.every((m) => stageMarkers(stage).includes(m))).toBe(true);
  });

  it('highlight・callouts・tagOut が範囲の外ならエラー', () => {
    const focus = ['p4', 'p5'];
    expect(() => parse({ focus, highlight: ['p4'], callouts: [{ part: 'p5', text: '負荷' }] })).not.toThrow();
    expect(() => parse({ focus, highlight: ['p15'] })).toThrow('p15 が focus の範囲に入っていません');
    expect(() => parse({ focus, callouts: [{ part: 'p15', text: '出力' }] })).toThrow('focus の範囲に入っていません');
    expect(() => parse({ focus, callouts: [{ marker: 'OUT', text: '出力' }] })).toThrow('focus の範囲に入っていません');
    expect(() => parse({ focus, callouts: [{ x: 0, y: 0, text: '点' }] })).toThrow('focus の範囲に入っていません');
    expect(() => parse({ focus, tagOut: ['OUT'] })).toThrow('focus の範囲に入っていません');
  });

  it('focus は 1 つ以上・盤にある・外していない部品', () => {
    expect(() => parse({ focus: [] })).toThrow('1 つ以上');
    expect(() => parse({ focus: ['zz'] })).toThrow('図のボードにありません');
    expect(() => parse({ focus: ['p4'], remove: ['p4'] })).toThrow('remove した部品');
  });
});
