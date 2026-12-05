import { describe, expect, it } from 'vitest';
import { evaluateBoard } from '../stages/evaluate';
import { allStages, getStage } from '../stages/index';
import { stageMarkers } from '../stages/types';
import type { StageDef } from '../stages/types';
import { simulate } from '../sim/transient';
import { terminalPositions } from './model';
import { withStageFixtures } from '../stages/types';
import type { BoardState, Marker } from './model';
import { boardToNetlist } from './netlist';
import { opampGroundReturns, partTerminalCurrents, sampleIndex, wireFlows } from './wireFlow';

const solution = (stage: StageDef): BoardState => withStageFixtures(stage, stage.reference);
const key = (p: { x: number; y: number }): string => `${p.x},${p.y}`;

describe('wireFlows', () => {
  it('30 面の想定解で、各点の電流の出入りが釣り合う(全ステップの 10 か所)', () => {
    for (const stage of allStages()) {
      const board = solution(stage);
      const ev = evaluateBoard(stage, board);
      if (!ev.sim || !ev.pointNodes) throw new Error(`面 ${stage.id}`);
      const last = ev.sim.times.length - 1;
      for (let i = 0; i < 10; i++) {
        const n = Math.round((last * i) / 9);
        const flows = wireFlows(board, stageMarkers(stage), ev.sim, ev.pointNodes, n);
        const net = new Map<string, number>(); // 点から区間へ出る電流 − 端子から入る電流
        const add = (k: string, a: number): void => void net.set(k, (net.get(k) ?? 0) + a);
        for (const f of flows) {
          add(key(f.from), f.amps);
          add(key(f.to), -f.amps);
        }
        for (const part of board.parts) {
          const amps = partTerminalCurrents(part, ev.sim, n);
          for (const [j, t] of terminalPositions(part).entries()) add(key(t), amps[j]);
        }
        // 端子から入る電流は net から引く(上で足した)ので、オペアンプの GND 側の分も同じ向きで引く
        for (const g of opampGroundReturns(board, stageMarkers(stage), ev.sim, n)) add(key(g), -g.amps);
        for (const [k, v] of net) {
          expect(Math.abs(v), `面 ${stage.id} n=${n} 点 ${k}`).toBeLessThanOrEqual(1e-9);
        }
      }
    }
  }, 30000);

  it('面 2 の想定解: 電池の + から出る配線が 0.3 mA で電池から離れる向き', () => {
    const stage = getStage(2);
    const board = solution(stage);
    const ev = evaluateBoard(stage, board);
    if (!ev.sim || !ev.pointNodes) throw new Error('評価できません');
    const n = ev.sim.times.length - 1;
    const bat = board.parts.find((p) => p.type === 'battery');
    if (!bat) throw new Error('電池がありません');
    const pos = terminalPositions(bat).find((t) => t.name === 'pos');
    if (!pos) throw new Error('pos がありません');
    const flows = wireFlows(board, stageMarkers(stage), ev.sim, ev.pointNodes, n);
    const out = flows.filter((f) => f.wireId !== 'rail' && (key(f.from) === key(pos) || key(f.to) === key(pos)));
    expect(out.length).toBeGreaterThan(0);
    for (const f of out) {
      const away = key(f.from) === key(pos) ? f.amps : -f.amps; // 電池から離れる向きを正にする
      expect(Math.abs(away - 3e-4)).toBeLessThanOrEqual(3e-6);
    }
  });

  it('面 1 の想定解(負荷なし)は全区間 |I| < 1e-9 A', () => {
    const stage = getStage(1);
    const board = solution(stage);
    const ev = evaluateBoard(stage, board);
    if (!ev.sim || !ev.pointNodes) throw new Error('評価できません');
    const flows = wireFlows(board, stageMarkers(stage), ev.sim, ev.pointNodes, ev.sim.times.length - 1);
    expect(flows.length).toBeGreaterThan(0);
    for (const f of flows) expect(Math.abs(f.amps)).toBeLessThan(1e-9);
  });

  it('輪(同じ 2 点を 2 本の配線で結ぶ)では半分ずつ流れる', () => {
    const board: BoardState = {
      parts: [
        { id: 'b', type: 'battery', x: 0, y: 0, rot: 0, value: 9 },
        { id: 'r', type: 'resistor', x: 0, y: 2, rot: 0, value: 1000 },
      ],
      wires: [
        { id: 'w1', from: { x: 0, y: 0 }, to: { x: 0, y: 2 } },
        { id: 'w2', from: { x: 0, y: 0 }, to: { x: 0, y: 2 } },
        { id: 'w3', from: { x: 2, y: 2 }, to: { x: 2, y: 0 } },
      ],
    };
    const markers: Marker[] = [{ label: 'GND', x: 2, y: 0 }];
    const { netlist, pointNodes } = boardToNetlist(board, { markers, probes: [] });
    const sim = simulate(netlist, { duration: 0.01 });
    const n = sim.times.length - 1;
    const flows = wireFlows(board, markers, sim, pointNodes, n);
    const total = 9 / 1000.1;
    const f1 = flows.find((f) => f.wireId === 'w1');
    const f2 = flows.find((f) => f.wireId === 'w2');
    const f3 = flows.find((f) => f.wireId === 'w3');
    if (!f1 || !f2 || !f3) throw new Error('区間がありません');
    // w1・w2 は電池の + (0,0) → 抵抗の a (0,2) の向きに半分ずつ、w3 は抵抗の b → 電池の − に全部
    expect(f1.amps).toBeCloseTo(total / 2, 9);
    expect(f2.amps).toBeCloseTo(total / 2, 9);
    expect(f3.amps).toBeCloseTo(total, 9);
  });

  it('sampleIndex は時刻に最も近いステップ', () => {
    const times = Float64Array.from({ length: 11 }, (_, i) => i * 0.1);
    expect(sampleIndex({ times }, 0.34)).toBe(3);
    expect(sampleIndex({ times }, 0.36)).toBe(4);
    expect(sampleIndex({ times }, -1)).toBe(0);
    expect(sampleIndex({ times }, 99)).toBe(10);
  });
});

describe('partTerminalCurrents: PNP(T100)', () => {
  it('記録(流れ込む向き、PNP では負)から、エミッタへ入りベース・コレクタから出る電流にする', () => {
    const part = { id: 'Q', type: 'pnp', x: 2, y: 2, rot: 0 } as const;
    const sim = {
      times: new Float64Array([0]),
      voltages: [],
      currents: { 'Q:c': new Float64Array([-0.01]), 'Q:b': new Float64Array([-0.0001]) },
      short: null,
      spark: null,
      warnings: [],
    };
    // 並びは terminalPositions と同じ: base・emitter・collector
    expect(terminalPositions(part).map((t) => t.name)).toEqual(['base', 'emitter', 'collector']);
    const [base, emitter, collector] = partTerminalCurrents(part, sim, 0);
    expect(base).toBeCloseTo(-0.0001, 10);
    expect(collector).toBeCloseTo(-0.01, 10);
    expect(emitter).toBeCloseTo(0.0101, 10);
  });
});

describe('partTerminalCurrents: FET(T101)', () => {
  it('記録 <id>:d(ドレインへ流れ込む向き)から、ゲート 0・ソースは逆向きにする', () => {
    const sim = {
      times: new Float64Array([0]),
      voltages: [],
      currents: { 'M:d': new Float64Array([-0.005]) },
      short: null,
      spark: null,
      warnings: [],
    };
    const p = { id: 'M', type: 'pmos', x: 2, y: 2, rot: 0 } as const;
    // P はソースが上: gate・source・drain
    expect(terminalPositions(p).map((t) => t.name)).toEqual(['gate', 'source', 'drain']);
    const [gate, source, drain] = partTerminalCurrents(p, sim, 0);
    expect(gate).toBe(0);
    expect(source).toBeCloseTo(0.005, 10);
    expect(drain).toBeCloseTo(-0.005, 10);
    const n = { id: 'M', type: 'nmos', x: 2, y: 2, rot: 0 } as const;
    expect(terminalPositions(n).map((t) => t.name)).toEqual(['gate', 'drain', 'source']);
  });
});
