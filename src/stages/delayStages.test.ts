// エフェクターの面(T249): 面 109 エコー・110 くり返すエコー・111 ボス「響き」の想定解の誤差 0 と、通らない・通る盤面の誤差(管理者が本物のシミュレータと判定で確かめた値)。
import { describe, expect, it } from 'vitest';
import { withFixedParts } from '../board/model';
import type { BoardState, PlacedPart, Wire } from '../board/model';
import { evaluateBoard } from './evaluate';
import { getStage as getStageRaw } from './index';
import { legacyLimitStage } from './kitFixture';

// 部品セットになる前の上限で確かめる(T263)
const getStage = (id: number) => legacyLimitStage(getStageRaw(id));
import { labSizeFor, stageExampleFile } from './labExample';
import { validateStage } from './validate';

type Stage = ReturnType<typeof getStage>;
interface Edit { value?: Record<string, number>; drop?: string[]; dropWires?: string[]; parts?: PlacedPart[]; wires?: Wire[] }

const w = (id: string, a: [number, number], b: [number, number]): Wire => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
/** 想定解の部品・配線を、値の差し替え・削除・追加で変えて組む。 */
function variant(st: Stage, o: Edit): BoardState {
  const parts = st.reference.parts.filter((p) => !(o.drop ?? []).includes(p.id)).map((p) => (o.value && p.id in o.value ? { ...p, value: o.value[p.id] } : p));
  const wires = st.reference.wires.filter((x) => !(o.dropWires ?? []).includes(x.id));
  return withFixedParts(st.fixedParts, { parts: [...parts, ...(o.parts ?? [])], wires: [...wires, ...(o.wires ?? [])] }, st.fixedWires);
}
const merge = (...a: Edit[]): Edit => ({
  drop: a.flatMap((x) => x.drop ?? []),
  dropWires: a.flatMap((x) => x.dropWires ?? []),
  value: Object.assign({}, ...a.map((x) => x.value ?? {})),
  parts: a.flatMap((x) => x.parts ?? []),
  wires: a.flatMap((x) => x.wires ?? []),
});
/** 値の違う盤が (誤差, 合否) になる。 */
function cases(st: Stage, list: [number, Edit, boolean][]): void {
  for (const [e, o, ok] of list) {
    const ev = evaluateBoard(st, variant(st, o));
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.error).toBeCloseTo(e, 2);
    expect(ev.judge?.passed).toBe(ok);
  }
}
const common = (st: Stage): void => {
  expect([st.durationS, st.dtS, st.sound]).toEqual([1.2, 4e-5, true]);
  expect(st.fixedParts[0].params).toEqual({ amplitude: 1, hz: 440, wave: 'pluck' });
  expect(validateStage(JSON.parse(JSON.stringify(st)))).toBeTruthy();
};
const solves = (st: Stage): void => {
  const ev = evaluateBoard(st, withFixedParts(st.fixedParts, st.reference, st.fixedWires));
  expect(ev.issues).toEqual([]);
  expect(ev.burned).toEqual([]);
  expect(ev.judge?.error).toBe(0);
  expect(ev.judge?.passed).toBe(true);
};
/** 何も置かない盤(既定の値のまま)は合格しない。 */
const emptyFails = (st: Stage): void => {
  const ev = evaluateBoard(st, withFixedParts(st.fixedParts, { parts: [], wires: [] }, st.fixedWires));
  expect(ev.judge?.passed).toBe(false);
};

describe('面 109 エコー', () => {
  const st = getStage(109);
  it('定義と想定解(誤差 0)', () => {
    common(st);
    expect(st.judge).toEqual({ type: 'envelope', tolerance: 0.03 });
    expect([st.soundScaleV, st.board.cols, st.markers.length]).toEqual([1, 15, 1]);
    expect(st.limits).toEqual({ delay: 1, resistor: 2 });
    expect(st.debut).toEqual({ 'delay:0.3': 1 });
    solves(st);
    emptyFails(st);
  });
  it('通らない: 200・500・100 ms、遅れた音だけ、元の音だけ、遅れた音が半分', () => {
    cases(st, [
      [0.104, { value: { p2: 0.2 } }, false],
      [0.1173, { value: { p2: 0.5 } }, false],
      [0.1165, { value: { p2: 0.1 } }, false],
      [0.1217, { drop: ['p1'], dropWires: ['w2'] }, false],
      [0.1202, { dropWires: ['w5'] }, false],
      [0.0406, { value: { p3: 20000 } }, false],
      [0.0406, { value: { p1: 20000 } }, false],
    ]);
  });
  it('合格: 1 kΩ 2 本・10 kΩ と 11 kΩ', () => {
    cases(st, [
      [0.0001, { value: { p1: 1000, p3: 1000 } }, true],
      [0.0058, { value: { p3: 11000 } }, true],
    ]);
  });
});

describe('面 110 くり返すエコー', () => {
  const st = getStage(110);
  it('定義と想定解(誤差 0)', () => {
    common(st);
    expect(st.judge).toEqual({ type: 'envelope', tolerance: 0.012, precision: 0.004 });
    expect([st.soundScaleV, st.board.cols, st.markers.length]).toEqual([1, 17, 1]);
    expect(st.limits).toEqual({ delay: 1, resistor: 2 });
    expect(st.debut).toBeUndefined();
    solves(st);
    emptyFails(st);
  });
  it('通らない: 戻す量 0.6・0.4・0.33・0.67、300・100 ms、109 の形の 200 ms', () => {
    const s109 = getStage(109).reference;
    cases(st, [
      [0.0185, { value: { p2: 6800 } }, false],
      [0.0193, { value: { p2: 15000 } }, false],
      [0.0323, { value: { p2: 20000 } }, false],
      [0.0324, { value: { p1: 20000 } }, false],
      [0.0547, { value: { p3: 0.3 } }, false],
      [0.0473, { value: { p3: 0.1 } }, false],
      [
        0.0501,
        {
          drop: ['p1', 'p2', 'p3'],
          dropWires: ['w1', 'w2', 'w3', 'w4', 'w5'],
          parts: s109.parts.map((p) => (p.type === 'delay' ? { ...p, value: 0.2 } : p)),
          wires: s109.wires.map((x) => (x.id === 'w3' ? w('w3', [7, 7], [14, 7]) : x)),
        },
        false,
      ],
    ]);
  });
  it('合格: 戻す量 0.55(8.2 kΩ)・1 kΩ 2 本・9.1 kΩ・11 kΩ', () => {
    cases(st, [
      [0.0096, { value: { p2: 8200 } }, true],
      [0, { value: { p1: 1000, p2: 1000 } }, true],
      [0.0046, { value: { p2: 9100 } }, true],
      [0.0046, { value: { p2: 11000 } }, true],
    ]);
  });
});

/** 面 111 の想定解: 櫛 k(0〜3)の部品 p(5k+1〜5k+5)(R 4.7k・遅延・コンデンサ・R 2k・R 10k)と配線 w(6k+3〜6k+8)。w1 = 信号源の縦線、w2 = GND の縦線。 */
const comb = (k: number): Edit => ({ drop: [1, 2, 3, 4, 5].map((i) => `p${5 * k + i}`), dropWires: [1, 2, 3, 4, 5, 6].map((i) => `w${2 + 6 * k + i}`) });
const each = (idx: number, v: number): Record<string, number> => Object.fromEntries([0, 1, 2, 3].map((k) => [`p${5 * k + idx}`, v]));

describe('面 111 ボス: 響き', () => {
  const st = getStage(111);
  it('定義と想定解(誤差 0)', () => {
    common(st);
    expect(st.judge).toEqual({ type: 'envelope', tolerance: 0.02 });
    expect([st.soundScaleV, st.board.cols, st.board.rows, st.ground.y]).toEqual([0.5, 27, 19, 18]);
    expect(st.markers.map((m) => m.label)).toEqual(['OUT1', 'OUT2']);
    expect(st.limits).toBeUndefined();
    expect(st.fixedParts.filter((p) => p.type === 'delay').map((p) => p.value)).toEqual([0.005, 0.002]);
    expect(st.reference.parts.filter((p) => p.type === 'delay').map((p) => p.value)).toEqual([0.02, 0.03, 0.04, 0.05]);
    solves(st);
    emptyFails(st);
  });
  it('実験室の回路例として開ける(27×19 のまま・同じ波形)', () => {
    expect(labSizeFor(st)).toEqual({ cols: 27, rows: 19 });
    const file = stageExampleFile(st);
    expect(file.board.parts.length).toBe(st.fixedParts.length + st.reference.parts.length);
    expect(file.board.wires.length).toBe((st.fixedWires ?? []).length + st.reference.wires.length);
  });
  it('通らない: 櫛が足りない・同じ長さ・コンデンサ・戻す量・長さ違い・櫛なし', () => {
    cases(st, [
      [0.0456, comb(2), false],
      [0.085, comb(3), false],
      [0.3852, merge(comb(0), comb(1), comb(2)), false],
      [0.3852, { value: { p2: 0.05, p7: 0.05, p12: 0.05 } }, false],
      [0.0953, merge(...[0, 1, 2, 3].map((k) => ({ drop: [`p${5 * k + 3}`], dropWires: [`w${6 * k + 6}`] }))), false],
      [0.0302, { value: each(3, 1.5e-7) }, false],
      [0.0541, { value: each(3, 2.2e-7) }, false],
      [0.0439, { value: each(4, 4700) }, false],
      [0.0294, { value: each(4, 1200) }, false],
      [0.0613, { value: each(1, 2000) }, false],
      [0.239, { value: { p2: 0.1, p7: 0.2, p12: 0.3, p17: 0.5 } }, false],
      // 櫛をつながない(IN は何もつながらず、OUT1 は元の音だけ)。チケットの 0.2881 でなく、本物の判定では 0.1206
      [0.1206, merge(comb(0), comb(1), comb(2), comb(3), { dropWires: ['w1', 'w2'] }), false],
    ]);
  }, 30000);
  it('合格: 長さの並びを入れかえる・戻す側 1.8 kΩ・出力を 4.7 kΩ ずつ', () => {
    cases(st, [
      [0, { value: { p2: 0.05, p7: 0.04, p12: 0.03, p17: 0.02 } }, true],
      [0.0065, { value: each(4, 1800) }, true],
      [0, { value: each(5, 4700) }, true],
    ]);
  });
});
