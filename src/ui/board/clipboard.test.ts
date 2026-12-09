import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, addPart, addWire, setPartTiming } from '../../board/model';
import type { BoardState } from '../../board/model';
import { createInitialSave } from '../../game/progress';
import { LAB_STAGE } from '../../stages/lab';
import { copiedText, copySelection, pasteClip, pasteClipAt } from './clipboard';

// 自由な面(上限は FREE_LIMITS)。盤は 16 x 10
const free = { board: { cols: 16, rows: 10 } };
const limited = { board: { cols: 16, rows: 10 }, limits: { resistor: 3, capacitor: 1 } };

// p1: 抵抗 2.2 kΩ(2,3)-(4,3)、p2: 可変抵抗、w1: p1 の右端から延びる配線、p3: 固定
function source(): BoardState {
  let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 2, y: 3, value: 2200, rot: 0 });
  b = addPart(b, { type: 'capacitor', x: 6, y: 3, value: 1e-6, rot: 90 });
  b = addWire(b, { x: 4, y: 3 }, { x: 4, y: 6 });
  b = addPart(b, { type: 'resistor', x: 10, y: 8, value: 100, fixed: true });
  return b;
}
const all = { parts: ['p1', 'p2', 'p3'], wires: ['w1'] };

describe('copySelection', () => {
  it('固定部品を除き、値・向きを写す。id は持たない', () => {
    const clip = copySelection(source(), all);
    expect(clip?.parts).toHaveLength(2);
    expect(clip?.parts[0]).toEqual({ type: 'resistor', x: 2, y: 3, rot: 0, value: 2200 });
    expect(clip?.parts[1]).toMatchObject({ type: 'capacitor', rot: 90, value: 1e-6 });
    expect(clip?.wires).toEqual([{ from: { x: 4, y: 3 }, to: { x: 4, y: 6 } }]);
    expect(copiedText(clip!)).toBe('コピーしました(部品 2 個・配線 1 本)');
  });
  it('調整とタイミングも写す', () => {
    let b = addPart(EMPTY_BOARD, { type: 'pot', x: 2, y: 2, value: 10000, setting: 0.25 });
    b = addPart(b, { type: 'switch', x: 8, y: 2 });
    b = setPartTiming(b, 'p2', { start: 1, flips: [1.5] });
    const clip = copySelection(b, { parts: ['p1', 'p2'], wires: [] });
    expect(clip?.parts[0]?.setting).toBe(0.25);
    expect(clip?.parts[1]?.timing).toEqual({ start: 1, flips: [1.5] });
  });
  it('固定だけなら null', () => {
    expect(copySelection(source(), { parts: ['p3'], wires: [] })).toBeNull();
  });
});

describe('pasteClip', () => {
  const clip = copySelection(source(), { parts: ['p1', 'p2'], wires: ['w1'] })!;

  it('(2, 2) ずらした位置に置け、新しい id で、貼ったものが選ばれる', () => {
    const board = source();
    const r = pasteClip(board, free, clip);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const ids = r.board.parts.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(r.board.parts).toHaveLength(board.parts.length + 2);
    expect(r.selection.parts).toHaveLength(2);
    const pasted = r.board.parts.find((p) => p.id === r.selection.parts[0]);
    expect(pasted).toMatchObject({ type: 'resistor', x: 4, y: 5, value: 2200 });
    const wire = r.board.wires.find((w) => w.id === r.selection.wires[0]);
    expect(wire).toMatchObject({ from: { x: 6, y: 5 }, to: { x: 6, y: 8 } });
  });

  it('塞がっていると、(2, 2) ずらした所のまわりの近い空きに置く(左上へは行かない)', () => {
    // (2,2) ずらした先(4,5)に別の部品を置いて塞ぐ
    const blocked = addPart(source(), { type: 'resistor', x: 4, y: 5, value: 100 });
    const r = pasteClip(blocked, free, clip);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const pasted = r.board.parts.find((p) => p.id === r.selection.parts[0]);
    expect(pasted).toBeDefined();
    expect(pasted).not.toMatchObject({ x: 4, y: 5 });
    expect(Math.abs(pasted!.x - 4) + Math.abs(pasted!.y - 5)).toBeLessThanOrEqual(3);
    expect(r.bounds.min).toEqual({ x: pasted!.x, y: pasted!.y }); // 抵抗の左端が外接の左上
  });

  it('基準を渡すと、その位置から (2, 2) ずらした所に置く。基準なしはコピー元が基準', () => {
    const r = pasteClip(EMPTY_BOARD, free, clip, undefined, { x: 5, y: 1 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const pasted = r.board.parts.find((p) => p.id === r.selection.parts[0]);
    expect(pasted).toMatchObject({ x: 7, y: 3 }); // 基準 (5,1) + (2,2) = (7,3) に、写したものの左上が来る
    const plain = pasteClip(EMPTY_BOARD, free, clip);
    expect(plain.ok && plain.bounds.min).toEqual({ x: 4, y: 5 }); // 基準なし: コピー元の左上 (2,3) + (2,2)
  });

  it('部品セットの面 3「電圧を分ける」と同じ流れ: 続けて貼ると (3,3)・(5,5)・(7,7) と階段状に並ぶ', () => {
    const stage = { board: { cols: 16, rows: 11 } };
    // 電池は (6,8)〜(6,10) の縦置き(固定)。抵抗 10 kΩ を (1,1) に置いてコピー
    let b = addPart(EMPTY_BOARD, { type: 'battery', x: 6, y: 10, value: 5, rot: 270, fixed: true });
    b = addPart(b, { type: 'resistor', x: 1, y: 1, value: 10000 });
    const one = copySelection(b, { parts: ['p2'], wires: [] })!;
    let anchor: { x: number; y: number } | undefined;
    const placedAt: { x: number; y: number }[] = [];
    for (let i = 0; i < 3; i++) {
      const r = pasteClip(b, stage, one, undefined, anchor);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      const p = r.board.parts.find((q) => q.id === r.selection.parts[0])!;
      placedAt.push({ x: p.x, y: p.y });
      anchor = r.bounds.min; // 貼るたびに基準を更新
      b = r.board;
    }
    expect(placedAt).toEqual([
      { x: 3, y: 3 },
      { x: 5, y: 5 },
      { x: 7, y: 7 },
    ]);
  });

  it('どこにも置けなければ「置ける場所がありません」', () => {
    const r = pasteClip(source(), { board: { cols: 4, rows: 3 } }, clip);
    expect(r).toEqual({ ok: false, reason: '置ける場所がありません' });
  });

  it('上限を超えると全体を断る(一部だけは貼らない)', () => {
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 100 });
    b = addPart(b, { type: 'resistor', x: 6, y: 1, value: 100 });
    b = addPart(b, { type: 'resistor', x: 11, y: 1, value: 100 });
    const r = pasteClip(b, limited, clip);
    expect(r).toEqual({ ok: false, reason: '抵抗がステージの上限(3 個)を超えます' });
  });

  it('その面で置けない種類が入っていると断る', () => {
    const r = pasteClip(EMPTY_BOARD, { board: { cols: 16, rows: 10 }, limits: { resistor: 3 } }, clip);
    expect(r).toEqual({ ok: false, reason: 'このステージでは使えない部品が入っています(コンデンサ)' });
  });

  it('allowedValues にない値は断る', () => {
    const stage = { board: { cols: 16, rows: 10 }, limits: { resistor: 3, capacitor: 1 }, allowedValues: { resistor: [1000] } };
    const r = pasteClip(EMPTY_BOARD, stage, clip, createInitialSave());
    expect(r).toMatchObject({ ok: false, reason: 'このステージでは使えない部品が入っています(抵抗)' });
  });

  it('在庫にない値は断る(在庫を見る面)', () => {
    const save = createInitialSave();
    const stage = { board: { cols: 16, rows: 10 }, limits: { resistor: 3, capacitor: 1 } };
    const r = pasteClip(EMPTY_BOARD, stage, clip, save);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason).toMatch(/^まだ在庫にない値が入っています\(/);
  });

  it('実験室では在庫を見ずに貼れ、2 回貼っても id が重ならない', () => {
    const save = createInitialSave();
    const r1 = pasteClip(EMPTY_BOARD, LAB_STAGE, clip, save);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    const r2 = pasteClip(r1.board, LAB_STAGE, clip, save);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    const ids = [...r2.board.parts.map((p) => p.id), ...r2.board.wires.map((w) => w.id)];
    expect(new Set(ids).size).toBe(ids.length);
    expect(r2.board.parts).toHaveLength(4);
  });
});

describe('pasteClipAt(右クリックで近くに貼る)', () => {
  // 外接は x 2〜6・y 3〜6(配線を含む)。中心は (4, round(4.5)=5)
  const clip = copySelection(source(), { parts: ['p1', 'p2'], wires: ['w1'] })!;
  const resistorAt = (r: ReturnType<typeof pasteClipAt>): { x: number; y: number } | undefined => {
    if (!r.ok) return undefined;
    return r.board.parts.find((p) => p.id === r.selection.parts[0]);
  };

  it('空いていれば、外接の中心が at に来る', () => {
    const r = pasteClipAt(EMPTY_BOARD, free, clip, { x: 8, y: 5 });
    expect(r.ok).toBe(true);
    // 中心(4, 5)→(8, 5): ずれは (+4, 0)。抵抗の左端 (2,3) → (6,3)
    expect(resistorAt(r)).toMatchObject({ x: 6, y: 3 });
    if (r.ok) expect(r.selection.parts).toHaveLength(2);
  });

  it('at がふさがっていれば、2 マス以内の近い所に置く', () => {
    const blocked = addPart(EMPTY_BOARD, { type: 'resistor', x: 6, y: 3, value: 100 });
    const r = pasteClipAt(blocked, free, clip, { x: 8, y: 5 });
    expect(r.ok).toBe(true);
    const p = resistorAt(r);
    expect(p).toBeDefined();
    expect(Math.abs(p!.x - 6)).toBeLessThanOrEqual(2);
    expect(Math.abs(p!.y - 3)).toBeLessThanOrEqual(2);
    expect(p).not.toMatchObject({ x: 6, y: 3 });
  });

  it('近くが全部ふさがっていれば断る。遠くに空きがあっても置かない', () => {
    // at の周り(ずれ ±2 の範囲)を、小さな抵抗でびっしり埋める
    let b = EMPTY_BOARD;
    for (let y = 1; y <= 9; y += 2) for (let x = 3; x <= 13; x += 2) b = addPart(b, { type: 'resistor', x, y, value: 100 });
    const r = pasteClipAt(b, { board: { cols: 40, rows: 10 } }, clip, { x: 8, y: 5 });
    expect(r).toEqual({ ok: false, reason: 'ここには貼り付けられません' });
  });

  it('面の上限を超えるときは pasteProblem の理由が先に返る', () => {
    let b = addPart(EMPTY_BOARD, { type: 'resistor', x: 1, y: 1, value: 100 });
    b = addPart(b, { type: 'resistor', x: 6, y: 1, value: 100 });
    b = addPart(b, { type: 'resistor', x: 11, y: 1, value: 100 });
    const r = pasteClipAt(b, limited, clip, { x: 8, y: 7 });
    expect(r).toEqual({ ok: false, reason: '抵抗がステージの上限(3 個)を超えます' });
  });
});
