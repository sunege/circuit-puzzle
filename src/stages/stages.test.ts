import { describe, expect, it } from 'vitest';
import { openTerminals, placementConflict } from '../board/layout';
import { addPart, removePart, removeWire, setPartValue } from '../board/model';
import type { BoardState } from '../board/model';
import { allStages, getStage } from './index';
import { kitTypeTotal } from './kit';
import { withoutKit } from './kitFixture';
import { evaluateBoard } from './evaluate';
import { getTarget } from './target';
import { validateStage } from './validate';
import { stageMarkers, withStageFixtures } from './types';
import type { StageDef } from './types';
import stage02 from './data/stage02.json';
import stage03 from './data/stage03.json';
import stage08 from './data/stage08.json';

const solution = (stage: StageDef): BoardState => withStageFixtures(stage, stage.reference);
const close = (a: number, b: number, rel = 0.01): boolean => Math.abs(a - b) <= rel * Math.abs(b);
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('想定解のつながり(T69)', () => {
  it('全面の想定解(固定部品込み)に、つながっていない端子がない', () => {
    for (const stage of allStages()) {
      const open = openTerminals(solution(stage), stageMarkers(stage));
      // 面 80 は、使わない信号源 v1 の + をわざとどこにもつながない(スピーカーの面 T195)
      // 面 93・96 は、可変抵抗の片側 b を使わない(片側と真ん中の足で足す抵抗を作る。T228・T229)
      const rest = stage.id === 80 ? open.filter((o) => o.partId !== 'v1') : stage.id === 93 ? open.filter((o) => o.partId !== 'p1') : stage.id === 96 ? open.filter((o) => o.partId !== 'p2') : open;
      expect(rest, `ステージ ${stage.id}`).toEqual([]);
    }
  });
});

describe('想定解の重なり', () => {
  it('全面の想定解(固定部品込み)は、部品どうし・配線との重なりがない', () => {
    for (const stage of allStages()) {
      const board = solution(stage);
      for (const part of board.parts) {
        expect(placementConflict(board, part, part.id, stage.ground.y), `ステージ ${stage.id} の ${part.id}`).toBeNull();
      }
    }
  });
});

describe('ステージ定義の検証', () => {
  it('146 面すべて validateStage を通り、id 順に 1〜47・50〜58・60〜149 を返す', () => {
    expect(allStages().map((s) => s.id)).toEqual([...Array.from({ length: 47 }, (_, i) => i + 1), 50, 51, 52, 53, 54, 55, 56, 57, 58, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149]);
  });

  it('coach は面 1 だけ。省略か true だけ受け付ける', () => {
    expect(getStage(1).coach).toBe(true);
    expect(allStages().filter((s) => s.coach).map((s) => s.id)).toEqual([1]);
    expect(validateStage(clone(stage02)).coach).toBeUndefined();
    expect(() => validateStage({ ...clone(stage02), coach: false })).toThrow(/coach/);
  });

  it('存在しない面は例外', () => {
    expect(() => getStage(150)).toThrow();
  });

  it('ground がない・盤の外・markers に GND がある定義は拒否する', () => {
    const noGround = clone(stage02) as Record<string, unknown>;
    delete noGround.ground;
    expect(() => validateStage(noGround)).toThrow(/ground/);
    const outside = clone(stage02);
    outside.ground.y = 13;
    expect(() => validateStage(outside)).toThrow(/ground/);
    const gndMarker = clone(stage02);
    gndMarker.markers.push({ label: 'GND', x: 0, y: 0 });
    expect(() => validateStage(gndMarker)).toThrow(/GND/);
  });

  it('hints は 1〜3 個の空でない文字列で、空の配列・空文字・4 個以上は拒否する', () => {
    for (const stage of allStages()) {
      expect(stage.hints.length, `ステージ ${stage.id}`).toBeGreaterThanOrEqual(1);
      expect(stage.hints.length, `ステージ ${stage.id}`).toBeLessThanOrEqual(3);
    }
    expect(getStage(1).hints).toHaveLength(2);
    expect(getStage(6).hints).toHaveLength(3);
    const empty = clone(stage02);
    empty.hints = [];
    expect(() => validateStage(empty)).toThrow(/hints/);
    const blank = clone(stage02);
    blank.hints = ['方針', ''];
    expect(() => validateStage(blank)).toThrow(/hints\[1\]/);
    const many = clone(stage02);
    many.hints = ['a', 'b', 'c', 'd'];
    expect(() => validateStage(many)).toThrow(/hints/);
    const old = clone(stage02) as Record<string, unknown>;
    delete old.hints;
    old.hint = '旧形式';
    expect(() => validateStage(old)).toThrow(/hints/);
  });

  it('レールの上の OUT・本体がレールに乗る固定部品は拒否する', () => {
    const onRail = clone(stage02);
    onRail.markers[0].y = 12;
    expect(() => validateStage(onRail)).toThrow(/レール/);
    const fixedOnRail = clone(stage03);
    fixedOnRail.fixedParts[0].rot = 0;
    fixedOnRail.fixedParts[0].x = 3;
    fixedOnRail.fixedParts[0].y = 12;
    expect(() => validateStage(fixedOnRail)).toThrow(/レール/);
  });

  it('全面の GND レールは最下段で、OUT は右端から 2〜3 列目(13 列なら x = 10 か 11)・レールから 4 マス以上・OUT どうしは 3 マス以上離れている', () => {
    for (const stage of allStages()) {
      expect(stage.ground.y).toBe(stage.board.rows - 1);
      // 測定点と OUT が対象。論理の面の入力の名前の印(A・B。T114)と、回路の途中の点の印(REF・SW。T308)は外す
      const probed = new Set(stage.probes.flatMap((p) => (p.kind === 'voltage' ? [p.marker] : [])));
      const outs = stage.markers.filter((k) => probed.has(k.label) || k.label.startsWith('OUT'));
      for (const m of outs) {
        expect(stage.ground.y - m.y, `ステージ ${stage.id} の ${m.label}`).toBeGreaterThanOrEqual(4);
        // 面 96 は、オペアンプを 180 度回して出力を左に向ける(− から GND への配線が入力の鎖と交わらないため。T229)
        if (stage.id !== 96) expect([stage.board.cols - 3, stage.board.cols - 2], `ステージ ${stage.id} の ${m.label}`).toContain(m.x);
      }
      for (const a of outs) {
        for (const b of outs) {
          if (a !== b) expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it('盤面の外のマーカーは拒否する', () => {
    const bad = clone(stage02);
    bad.markers[0].x = 13;
    expect(() => validateStage(bad)).toThrow(/ボードの外/);
  });

  it('固定の信号源の params を検証する(T43)', () => {
    const withParams = (params: unknown): unknown => {
      const raw = clone(stage08) as unknown as { fixedParts: { type: string; params?: unknown }[] };
      const src = raw.fixedParts.find((p) => p.type === 'acSource');
      if (!src) throw new Error('ステージ 8 に信号源がありません');
      src.params = params;
      return raw;
    };
    const square = validateStage(withParams({ amplitude: 2.5, hz: 10, wave: 'square', offset: 2.5, extra: { amplitude: 1, hz: 200 } }));
    expect(square.fixedParts.find((p) => p.type === 'acSource')?.params).toEqual({
      amplitude: 2.5,
      hz: 10,
      wave: 'square',
      offset: 2.5,
      extra: { amplitude: 1, hz: 200 },
    });
    expect(() => validateStage(withParams({ amplitude: 5, hz: 0 }))).toThrow(/params\.hz/);
    expect(() => validateStage(withParams({ amplitude: 5, hz: 10, wave: 'sawtooth' }))).toThrow(/params\.wave/);
    expect(() => validateStage(withParams({ amplitude: 5, hz: 10, offset: null }))).toThrow(/params\.offset/);
    expect(() => validateStage(withParams({ amplitude: 5, hz: 10, extra: { amplitude: 1 } }))).toThrow(/params\.extra\.hz/);
  });

  it('存在しないマーカーや電流計でないものを指すプローブは拒否する', () => {
    const noMarker = clone(stage02);
    noMarker.probes[0].marker = 'NOPE';
    expect(() => validateStage(noMarker)).toThrow(/NOPE/);
    const noAmmeter = clone(stage03);
    noAmmeter.probes[0].fixedPartId = 'zzz';
    expect(() => validateStage(noAmmeter)).toThrow(/電流計/);
  });

  it('fixed: true のない固定部品は拒否する', () => {
    const bad = clone(stage03);
    delete (bad.fixedParts[0] as { fixed?: boolean }).fixed;
    expect(() => validateStage(bad)).toThrow(/fixed/);
  });

  it('想定解に固定部品が入っていたら拒否する', () => {
    const bad = clone(stage03);
    bad.reference.parts.push({ ...bad.fixedParts[0], value: 1 });
    expect(() => validateStage(bad)).toThrow(/固定部品/);
  });

  it('想定解が上限・許される値を破ると拒否する', () => {
    const tooMany = clone(stage02) as Record<string, unknown>;
    delete tooMany.kit;
    tooMany.limits = { resistor: 1 };
    expect(() => validateStage(tooMany)).toThrow(/想定解/);
    const badValue = clone(stage02) as Record<string, unknown>;
    delete badValue.kit;
    badValue.limits = { resistor: 2 };
    badValue.allowedValues = { resistor: [1000] };
    expect(() => validateStage(badValue)).toThrow(/想定解/);
    const smallKit = clone(stage02) as Record<string, unknown>;
    smallKit.kit = { resistor: { count: 1, values: [20000] } };
    expect(() => validateStage(smallKit)).toThrow(/想定解/);
  });

  it('判定の fromS は 0 以上 durationS 未満(T49)', () => {
    const ok = clone(stage02) as Record<string, unknown>;
    ok.judge = { type: 'waveform', tolerance: 0.05, fromS: 0.5 };
    expect(validateStage(ok).judge).toEqual({ type: 'waveform', tolerance: 0.05, fromS: 0.5 });
    for (const fromS of [-0.1, 1, 2]) {
      const bad = clone(stage02) as Record<string, unknown>;
      bad.judge = { type: 'waveform', tolerance: 0.05, fromS };
      expect(() => validateStage(bad)).toThrow(/fromS/);
    }
  });

  it('oscillation の面は想定解が判定区間で発振していなければ拒否する(T49)', () => {
    const bad = clone(stage02) as Record<string, unknown>;
    bad.judge = { type: 'oscillation', fromS: 0.2, tolerance: 0.05 };
    expect(() => validateStage(bad)).toThrow(/発振していません/);
    // 面 8(10 Hz の半波整流、0.3 s)は発振として読める。判定区間が 2 周期未満なら拒否
    const osc = clone(stage08) as Record<string, unknown>;
    osc.judge = { type: 'oscillation', fromS: 0.05, tolerance: 0.05 };
    const stage = validateStage(osc);
    const goal = getTarget(stage).oscillation?.[0];
    expect(Math.abs((goal?.hz ?? 0) - 10) / 10).toBeLessThan(0.01);
    const short = clone(stage08) as Record<string, unknown>;
    short.judge = { type: 'oscillation', fromS: 0.105, tolerance: 0.05 };
    expect(() => validateStage(short)).toThrow(/2 周期/);
    const noFrom = clone(stage02) as Record<string, unknown>;
    noFrom.judge = { type: 'oscillation', tolerance: 0.05 };
    expect(() => validateStage(noFrom)).toThrow(/judge\.fromS/);
  });

  it('型が違う値は理由つきで拒否する', () => {
    expect(() => validateStage(null)).toThrow();
    const bad = clone(stage02) as Record<string, unknown>;
    bad.durationS = 'x';
    expect(() => validateStage(bad)).toThrow(/durationS/);
  });
});

describe('目標波形の仕様値', () => {
  const last = (a: Float64Array): number => a[a.length - 1];

  it('面 1: 1.5 V', () => {
    const s = getTarget(getStage(1)).samples[0];
    expect(s).toHaveLength(200);
    expect(s.every((v) => close(v, 1.5))).toBe(true);
  });

  it('面 2: 3.0 V', () => {
    expect(getTarget(getStage(2)).samples[0].every((v) => close(v, 3.0))).toBe(true);
  });

  it('面 3: 10.0 mA', () => {
    expect(getTarget(getStage(3)).samples[0].every((v) => close(v, 0.01))).toBe(true);
  });

  it('面 4: OUT1 = 6.0 V、OUT2 = 4.5 V', () => {
    const [out1, out2] = getTarget(getStage(4)).samples;
    expect(out1.every((v) => close(v, 6.0))).toBe(true);
    expect(out2.every((v) => close(v, 4.5))).toBe(true);
  });

  it('面 5: t < 1 s で 0.01 V 未満、t > 1 s で 3.0 V', () => {
    const s = getTarget(getStage(5)).samples[0];
    for (let i = 0; i < s.length; i++) {
      const t = (i * 3) / (s.length - 1);
      if (t < 0.99) expect(Math.abs(s[i])).toBeLessThan(0.01);
      else if (t > 1.01) expect(close(s[i], 3.0)).toBe(true);
    }
    expect(close(last(s), 3.0)).toBe(true);
  });

  it('参照コスト: 面 1 = 10、面 2 = 10、面 3 = 10、面 4 = 20、面 5 = 30(面 2〜7 の電池は固定部品で数えない)', () => {
    expect([1, 2, 3, 4, 5].map((id) => getTarget(getStage(id)).referenceCost)).toEqual([10, 10, 10, 20, 30]);
  });

  it('同じステージの getTarget は同じオブジェクトを返す(メモ化)', () => {
    expect(getTarget(getStage(2))).toBe(getTarget(getStage(2)));
  });
});

describe('想定解の評価', () => {
  for (const id of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    it(`面 ${id}: 想定解は issues なし・passed・星 3 つ`, () => {
      const stage = getStage(id);
      const ev = evaluateBoard(stage, solution(stage));
      expect(ev.issues).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      expect(ev.judge?.short).toBe(false);
      expect(ev.judge?.stars).toEqual({ clear: true, precision: true, cost: true });
    });
  }

  it('固定部品を省いた盤面でも評価できる(面 3)', () => {
    const stage = getStage(3);
    const ev = evaluateBoard(stage, stage.reference);
    expect(ev.judge?.passed).toBe(true);
  });
});

describe('抜け道と上限', () => {
  it('面 2〜7: 電池は電圧つきの固定部品(面 2〜5 は 9 V、面 6・7 は 5 V)で、値を変えられない', () => {
    for (const id of [2, 3, 4, 5, 6, 7]) {
      const stage = getStage(id);
      const battery = stage.fixedParts.filter((p) => p.type === 'battery');
      expect(battery, `ステージ ${id}`).toHaveLength(1);
      expect(battery[0].value, `ステージ ${id}`).toBe(id <= 5 ? 9 : 5);
      expect(stage.kit && kitTypeTotal(stage.kit, 'battery'), `ステージ ${id}`).toBe(0);
      expect(stage.reference.parts.some((p) => p.type === 'battery'), `ステージ ${id}`).toBe(false);
      const board = solution(stage);
      expect(setPartValue(board, battery[0].id, 3)).toBe(board);
    }
    // 面 1 だけは手持ちの電池から選ぶ
    expect(getStage(1).fixedParts).toEqual([]);
    expect(kitTypeTotal(getStage(1).kit ?? {}, 'battery')).toBe(2); // 1.5 V と 9 V のどちらか
  });

  it('面 2〜7: 電池をもう 1 つ置くと上限超えで issues が出る', () => {
    for (const id of [2, 3, 4, 5, 6, 7]) {
      const stage = getStage(id);
      const ev = evaluateBoard(stage, addPart(solution(stage), { type: 'battery', x: 1, y: 1, value: 3 }));
      expect(ev.issues.some((m) => m.includes('電池')), `ステージ ${id}`).toBe(true);
      expect(ev.judge, `ステージ ${id}`).toBeNull();
      expect(ev.sim, `ステージ ${id}`).toBeNull();
    }
  });

  it('面 3: 910 Ω の抵抗は issues が出る', () => {
    const stage = getStage(3);
    const board = setPartValue(setPartValue(solution(stage), 'p2', 910), 'p3', 910);
    expect(evaluateBoard(stage, board).issues.length).toBeGreaterThan(0);
  });

  it('面 3: 1.8 kΩ を 1 本だけ(5 mA)は passed でない', () => {
    const stage = getStage(3);
    const board = removeWire(removePart(solution(stage), 'p3'), 'w2'); // w2 は p3 の上の端子へ渡す配線
    const ev = evaluateBoard(stage, board);
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(false);
    expect(ev.judge?.stars.clear).toBe(false);
  });

  it('面 5: スイッチを使わず直結すると passed でない', () => {
    const stage = getStage(5);
    const board = removePart(solution(stage), 'p2');
    const direct: BoardState = { ...board, wires: [...board.wires, { id: 'w9', from: { x: 10, y: 3 }, to: { x: 10, y: 5 } }] };
    const ev = evaluateBoard(stage, direct);
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(false);
  });

  it('面 2: 抵抗 3 本は上限超えで issues が出る', () => {
    const stage = getStage(2);
    const board = addPart(solution(stage), { type: 'resistor', x: 1, y: 1, value: 1000 });
    const ev = evaluateBoard(stage, board);
    expect(ev.issues.some((m) => m.includes('抵抗'))).toBe(true);
    expect(ev.judge).toBeNull();
  });

  it('面 2: 電池と抵抗だけで何もつながない盤面は passed でない', () => {
    const stage = getStage(2);
    const ev = evaluateBoard(stage, { parts: [], wires: [] });
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(false);
  });
});

describe('GND レール', () => {
  it('stageMarkers は markers にレールの各点(rail: true)を足し、ステージごとに同じ配列を返す', () => {
    const stage = getStage(2);
    const ms = stageMarkers(stage);
    expect(ms.slice(0, stage.markers.length)).toEqual(stage.markers);
    const rail = ms.filter((m) => m.rail);
    expect(rail.map((m) => m.x)).toEqual([...Array(stage.board.cols).keys()]);
    expect(rail.every((m) => m.label === 'GND' && m.y === stage.ground.y)).toBe(true);
    expect(stageMarkers(stage)).toBe(ms);
  });

  it('面 2: 電池の − をレールのどの点につないでも、同じ結果になる', () => {
    const stage = getStage(2);
    const base = solution(stage);
    const finals: number[] = [];
    for (let x = 0; x < stage.board.cols; x++) {
      // 電池の − (6,10) からレールの (x,12) へ(斜めの線。途中の格子点には何もない)
      const board = { ...removeWire(base, 'w3'), wires: [...removeWire(base, 'w3').wires, { id: 'w9', from: { x: 6, y: 10 }, to: { x, y: 12 } }] };
      const ev = evaluateBoard(stage, board);
      expect(ev.issues, `x = ${x}`).toEqual([]);
      expect(ev.judge?.passed, `x = ${x}`).toBe(true);
      const v = ev.sim?.voltages[ev.probes[0].kind === 'voltage' ? ev.probes[0].node : 0] ?? new Float64Array();
      finals.push(v[v.length - 1]);
    }
    for (const f of finals) expect(f).toBeCloseTo(finals[0], 9);
    expect(finals[0]).toBeCloseTo(3, 2);
  });

  it('レールの点はすべて節点 0(テスター用の pointNodes にも入る)', () => {
    const stage = getStage(2);
    const ev = evaluateBoard(stage, solution(stage));
    for (let x = 0; x < stage.board.cols; x++) expect(ev.pointNodes?.[`${x},12`]).toBe(0);
  });

  it('レールにつながっていない電池の − では passed でない', () => {
    const stage = getStage(2);
    notPassedBoard(stage, removeWire(solution(stage), 'w3'));
  });
});

function notPassedBoard(stage: StageDef, board: BoardState): void {
  const ev = evaluateBoard(stage, board);
  expect(ev.issues).toEqual([]);
  expect(ev.judge?.passed).toBe(false);
}

/** 目標波形の t 秒の値(200 点を線形補間) */
function targetAt(stage: StageDef, t: number): number {
  const s = getTarget(stage).samples[0];
  const pos = (t / stage.durationS) * (s.length - 1);
  const i = Math.min(Math.floor(pos), s.length - 2);
  return s[i] + (s[i + 1] - s[i]) * (pos - i);
}

describe('面 6〜10 の仕様値', () => {
  it('ゲート 1: 面 6 は t = 1.5 s で 5(1 − e⁻¹) ≈ 3.161 V、t = 0.4 s で 0.01 V 未満', () => {
    const stage = getStage(6);
    expect(close(targetAt(stage, 1.5), 5 * (1 - Math.exp(-1)), 0.01)).toBe(true);
    expect(Math.abs(targetAt(stage, 0.4))).toBeLessThan(0.01);
  });

  it('面 7: t = 2.0 s で 4.323 V、t = 3.0 s で 1.590 V', () => {
    const stage = getStage(7);
    expect(close(targetAt(stage, 2.0), 5 * (1 - Math.exp(-2)), 0.01)).toBe(true);
    expect(close(targetAt(stage, 3.0), 5 * (1 - Math.exp(-2)) * Math.exp(-1), 0.01)).toBe(true);
  });

  it('面 8: 最大が 4.257 V(±0.03 V)', () => {
    const s = getTarget(getStage(8)).samples[0];
    expect(Math.abs(Math.max(...s) - 4.257)).toBeLessThanOrEqual(0.03);
  });

  it('面 9: 目標の average が 3.7〜4.0 V、想定解の ripple が 0.4 V 以下', () => {
    const stage = getStage(9);
    const avg = getTarget(stage).average ?? NaN;
    expect(avg).toBeGreaterThanOrEqual(3.7);
    expect(avg).toBeLessThanOrEqual(4.0);
    expect(evaluateBoard(stage, solution(stage)).judge?.ripple ?? Infinity).toBeLessThanOrEqual(0.4);
  });

  it('面 10: 目標の average が 4.4〜4.7 V、想定解の ripple が 0.15 V 以下', () => {
    const stage = getStage(10);
    const avg = getTarget(stage).average ?? NaN;
    expect(avg).toBeGreaterThanOrEqual(4.4);
    expect(avg).toBeLessThanOrEqual(4.7);
    expect(evaluateBoard(stage, solution(stage)).judge?.ripple ?? Infinity).toBeLessThanOrEqual(0.15);
  });
});

describe('面 6〜10 の抜け道', () => {
  const notPassed = (stage: StageDef, board: BoardState): void => {
    const ev = evaluateBoard(stage, board);
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(false);
  };

  it('面 6: スイッチなしの直結は passed でない', () => {
    const stage = getStage(6);
    const board = removePart(solution(stage), 'p2');
    notPassed(stage, { ...board, wires: [...board.wires, { id: 'w9', from: { x: 10, y: 3 }, to: { x: 10, y: 5 } }] });
  });

  it('面 7: 抵抗を 4.7 kΩ にすると passed でない', () => {
    const stage = getStage(7);
    notPassed(stage, setPartValue(solution(stage), 'p3', 4700));
  });

  it('面 8: ダイオードの代わりに配線すると passed でない', () => {
    const stage = getStage(8);
    const board = removePart(solution(stage), 'p1');
    notPassed(stage, { ...board, wires: [...board.wires, { id: 'w9', from: { x: 6, y: 8 }, to: { x: 8, y: 8 } }] });
  });

  it('面 9: 680 µF では passed でない', () => {
    const stage = withoutKit(getStage(9)); // 部品セットにない値を置けるよう、部品セットを外す
    notPassed(stage, setPartValue(solution(stage), 'p2', 0.00068));
  });

  it('面 10: 330 µF を外すと passed でない', () => {
    const stage = getStage(10);
    notPassed(stage, removePart(solution(stage), 'p6'));
  });

  it('面 10: ダイオード 1 本の半波整流 + 1000 µF と 330 µF は passed でない', () => {
    const stage = getStage(10);
    let board = solution(stage);
    for (const id of ['p1', 'p3', 'p4']) board = removePart(board, id);
    // p2(ac 正側 → OUT)だけ残し、ac の負側をレールにつなぐ。正の半周期だけ通る半波整流
    board = { ...board, wires: [...board.wires, { id: 'w11', from: { x: 4, y: 10 }, to: { x: 4, y: 12 } }] };
    notPassed(stage, board);
  });

  it('面 8: 電池を置くと issues が出る', () => {
    const stage = getStage(8);
    const ev = evaluateBoard(stage, addPart(solution(stage), { type: 'battery', x: 1, y: 1, value: 5 }));
    expect(ev.issues.length).toBeGreaterThan(0);
    expect(ev.judge).toBeNull();
  });
});
