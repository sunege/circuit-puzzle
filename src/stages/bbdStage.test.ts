// 面 id 112(ステージ 132)「遅延を組む」(バケツリレー): 想定解の誤差 0 と、通らない・通る盤面の誤差(管理者が本物のシミュレータと判定で確かめた値)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, Wire } from '../board/model';
import { EMPTY_BOARD } from '../board/model';
import { applyClear, canPlay, createInitialSave } from '../game/progress';
import { evaluateBoard } from './evaluate';
import { getStage as getStageRaw } from './index';
import { legacyLimitStage } from './kitFixture';

// 部品セットになる前の上限で確かめる(T263)
const getStage = (id: number) => legacyLimitStage(getStageRaw(id));
import { validateStage } from './validate';
import { WORLDS, displayNo, nextStageId } from './worlds';

const st = getStage(112);
const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
interface Edit { drop?: string[]; dropWires?: string[]; wires?: Wire[]; value?: Record<string, number> }

/** 想定解の部品・配線を、削除・値の差し替え・配線の追加で変えて組む。 */
function variant(o: Edit): BoardState {
  const parts = st.reference.parts.filter((p) => !(o.drop ?? []).includes(p.id)).map((p) => (o.value && p.id in o.value ? { ...p, value: o.value[p.id] } : p));
  const wires = st.reference.wires.filter((x) => !(o.dropWires ?? []).includes(x.id));
  return withFixedParts(st.fixedParts, { parts, wires: [...wires, ...(o.wires ?? [])] }, st.fixedWires);
}
function check(o: Edit, error: number, passed: boolean): void {
  const ev = evaluateBoard(st, variant(o));
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.error).toBeCloseTo(error, 2);
  expect(ev.judge?.passed).toBe(passed);
}
const ids = (...n: number[]): string[] => n.map((i) => `w${i}`);
/** ゲート(gx, gy)へ、クロックの線 y = clockY から縦に引く配線。 */
const gateWire = (id: string, gx: number, clockY: number, gy: number): Wire => w(id, [gx, clockY], [gx, gy]);
const rows2Wires = ids(5, 6, 7, 8, 9, 10, 11, 12, 16, 17, 18, 19, 20, 21, 22);
const outWire = (id: string, from: [number, number]): Edit['wires'] => [w(`${id}a`, from, [24, from[1]]), w(`${id}b`, [24, from[1]], [24, 12])];

describe('面 id 112(ステージ 132)遅延を組む(バケツリレー)', () => {
  it('定義: 固定の信号源 3 つ・1 段目・制限・題・盤', () => {
    expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
    expect([st.title, st.circuitName]).toEqual(['遅延を組む', 'バケツリレー遅延(BBD のしくみ)']);
    expect([st.durationS, st.dtS, st.sound]).toEqual([0.2, 1e-5, undefined]);
    expect(st.judge).toEqual({ type: 'waveform', tolerance: 0.05 });
    expect(st.fixedParts.map((p) => [p.id, p.type])).toEqual([['sig', 'acSource'], ['phi1', 'acSource'], ['phi2', 'acSource'], ['q1', 'nmos'], ['c1', 'capacitor'], ['u1', 'opamp']]);
    expect(st.fixedParts[0].params).toEqual({ amplitude: 3, hz: 20 });
    expect(st.fixedParts[1].params).toEqual({ amplitude: 9, hz: 200, wave: 'square' });
    expect(st.fixedParts[2].params).toEqual({ amplitude: -9, hz: 200, wave: 'square' }); // φ2 は φ1 の逆(振れ幅を負にして上下逆)
    expect(st.limits).toEqual({ nmos: 3, capacitor: 3, opamp: 3 });
    expect([st.board.cols, st.board.rows, st.markers]).toEqual([27, 17, [{ label: 'OUT', x: 24, y: 12 }]]);
  });

  it('想定解(4 段・0.1 µF)は誤差 0 で合格し、ショート・焼けなし・警告なし', () => {
    const ev = evaluateBoard(st, withFixedParts(st.fixedParts, st.reference, st.fixedWires));
    expect(ev.issues).toEqual([]);
    expect(ev.burned).toEqual([]);
    expect(ev.judge?.error).toBe(0);
    expect(ev.judge?.passed).toBe(true);
  });

  it('不合格: 2 段だけ(0.2122)・3 段(0.1489)・1 段目の出力をそのまま OUT(0.2946)', () => {
    check({ drop: ['q3', 'c3', 'u3', 'q4', 'c4', 'u4'], dropWires: [...rows2Wires, ...ids(23)], wires: outWire('o', [22, 5]) }, 0.2122, false);
    check({ drop: ['q4', 'c4', 'u4'], dropWires: [...ids(9, 10, 11, 12, 20, 21, 22, 23)], wires: [w('o', [15, 13], [24, 13]), w('o2', [24, 13], [24, 12])] }, 0.1489, false);
    check({ drop: ['q2', 'c2', 'u2', 'q3', 'c3', 'u3', 'q4', 'c4', 'u4'], dropWires: st.reference.wires.map((e) => e.id).filter((id) => id !== 'w23'), wires: outWire('o', [15, 3]) }, 0.2946, false);
  });

  it('不合格: 2〜4 段のバッファなし(0.2697)', () => {
    check({
      drop: ['u2', 'u3', 'u4'],
      dropWires: ids(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 23),
      wires: [w('a', [18, 6], [22, 6]), w('b', [11, 14], [14, 14]), w('c', [14, 14], [14, 11]), w('d', [14, 11], [15, 11]), w('e', [18, 14], [24, 14]), w('f', [24, 14], [24, 12])],
    }, 0.2697, false);
  });

  it('不合格: 2〜4 段をすべて φ1(0.2945)・φ1・φ2・φ1 の逆の順(0.1489)', () => {
    check({ dropWires: ids(13), wires: [gateWire('g', 16, 1, 5)] }, 0.2945, false);
    check({ dropWires: ids(13, 16), wires: [gateWire('g', 16, 1, 5), w('h1', [9, 13], [8, 13]), w('h2', [8, 13], [8, 2])] }, 0.1489, false);
  });

  it('不合格: 2〜4 段のコンデンサなし(0.3492)・3 段目のオペアンプの + と − を逆(1.1998)', () => {
    check({ drop: ['c2', 'c3', 'c4'] }, 0.3492, false);
    const swapped = variant({ drop: ['u3'], dropWires: ids(5, 6, 8), wires: [w('s1', [11, 14], [15, 14]), w('s2', [12, 13], [12, 11]), w('s3', [15, 12], [15, 11])] });
    const ev = evaluateBoard(st, { ...swapped, parts: [...swapped.parts, { id: 'u3', type: 'opamp', x: 15, y: 13, rot: 180 }] });
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.error).toBeCloseTo(1.1998, 2);
    expect(ev.judge?.passed).toBe(false);
  });

  it('合格: 4 段目だけバッファなし(OUT に負荷がない)・コンデンサ 1 µF・10 µF(既定の値の部品で正しく組めば通る)', () => {
    check({ drop: ['u4'], dropWires: ids(9, 10, 11, 12, 23), wires: [w('a', [18, 14], [24, 14]), w('b', [24, 14], [24, 12])] }, 0, true);
    check({ value: { c2: 1e-6, c3: 1e-6, c4: 1e-6 } }, 0.0001, true);
    check({ value: { c2: 1e-5, c3: 1e-5, c4: 1e-5 } }, 0.0045, true);
  });

  it('ワールド 14 の並び: 108 と 109 の間に入り、画面の番号は 132(112)・133(109)・135(111)。間に 144 が入る', () => {
    expect(WORLDS[13].stages).toEqual([105, 106, 107, 108, 144, 112, 109, 110, 111]);
    expect([105, 106, 107, 108, 144, 112, 109, 110, 111].map((id) => displayNo(id))).toEqual([127, 128, 129, 130, 131, 132, 133, 134, 135]);
    expect([nextStageId(108), nextStageId(144), nextStageId(112), nextStageId(111)]).toEqual([144, 112, 109, 113]);
  });

  it('id 105〜111 をクリア済みから始めても、112 も 109〜111 も遊べる', () => {
    let save = createInitialSave();
    for (const id of [105, 106, 107, 108, 144, 109, 110, 111]) save = applyClear(save, id, { clear: true, precision: false, cost: false }, EMPTY_BOARD).save;
    for (const id of [112, 109, 110, 111]) expect(canPlay(save, id)).toBe(true);
    // 112 を飛ばしても 144 のクリアで 109 が開く(112 だけ未クリア。144 は 108 と 112 の間にある面)
    const clearOnly = { clear: true, precision: false, cost: false };
    let from144 = createInitialSave();
    for (const id of [107, 108, 144]) from144 = applyClear(from144, id, clearOnly, EMPTY_BOARD).save;
    expect([canPlay(from144, 112), canPlay(from144, 109)]).toEqual([true, true]);
  });
});
