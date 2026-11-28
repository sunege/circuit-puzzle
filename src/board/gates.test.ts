// 論理ゲートの部品(T116): 盤に置いた NAND・XOR がネットリスト・判定・配線ごとの電流・電位・輪の警告で扱えること。
import { describe, expect, it } from 'vitest';
import { evaluateBoard } from '../stages/evaluate';
import { netlistContextOf, stageMarkers, withPlayerFixtures } from '../stages/types';
import type { StageDef } from '../stages/types';
import { validateStage } from '../stages/validate';
import { CATALOG } from './catalog';
import { GATE_RING_WARNING, gateRingWarning, isGateType } from './gates';
import { terminalPositions } from './model';
import type { BoardState } from './model';
import { boardToNetlist } from './netlist';
import { definedNodes } from './potential';
import { opampGroundReturns, partTerminalCurrents, wireFlows } from './wireFlow';

const w = (id: string, a: [number, number], b: [number, number]) => ({ id, from: { x: a[0], y: a[1] }, to: { x: b[0], y: b[1] } });
const src = (id: string, x: number, hz: number) => ({
  id,
  type: 'acSource',
  x,
  y: 10,
  rot: 90,
  fixed: true,
  params: { amplitude: 2.5, offset: 2.5, hz, wave: 'square' },
});
const AT = [0.25, 0.75, 1.25, 1.75];
const IN: (0 | 1)[][] = [[1, 1], [1, 0], [0, 1], [0, 0]];

/** ゲート 1 個: a (3,4)・b (3,6)・y (6,5)。A (2,10) → a、B (4,10) → b、y → OUT (9,5) → 1 kΩ → GND */
const gateBoard = (type: 'gateNand' | 'gateXor') => ({
  parts: [
    { id: 'g1', type, x: 3, y: 5, rot: 0 },
    { id: 'r1', type: 'resistor', x: 9, y: 8, rot: 90, value: 1000 },
  ],
  wires: [
    w('w1', [2, 10], [2, 4]),
    w('w2', [2, 4], [3, 4]),
    w('w3', [3, 6], [3, 8]),
    w('w4', [3, 8], [4, 8]),
    w('w5', [4, 8], [4, 10]),
    w('w6', [6, 5], [9, 5]),
    w('w7', [9, 5], [9, 8]),
    w('w8', [9, 10], [9, 12]),
  ],
});

function rawStage(type: 'gateNand' | 'gateXor', out: (0 | 1)[]): Record<string, unknown> {
  return {
    id: 993,
    title: '試しのゲート',
    goal: 'ゲートの部品をつなぐ',
    durationS: 2,
    board: { cols: 13, rows: 13 },
    judge: { type: 'logic', inputs: ['A', 'B'], rows: AT.map((atS, i) => ({ atS, in: IN[i], out: [out[i]] })) },
    markers: [
      { label: 'A', x: 2, y: 10 },
      { label: 'B', x: 4, y: 10 },
      { label: 'OUT', x: 9, y: 5 },
    ],
    ground: { y: 12 },
    fixedParts: [src('a1', 2, 0.5), src('b1', 4, 1)],
    probes: [{ kind: 'voltage', marker: 'OUT', label: 'OUT' }],
    limits: { [type]: 1, resistor: 1 },
    hints: ['ゲートの入力に A と B をつなぎます。'],
    circuitName: 'ゲート',
    reference: gateBoard(type),
  };
}

const played = (s: StageDef, b: unknown): BoardState => withPlayerFixtures(s, b as BoardState);

describe('論理ゲートの部品', () => {
  it('カタログ: オペアンプと同じ形で値なし', () => {
    for (const type of ['gateNand', 'gateXor'] as const) {
      const def = CATALOG[type];
      expect(isGateType(type)).toBe(true);
      expect(def.terminals).toEqual([
        { name: 'a', dx: 0, dy: -1 },
        { name: 'b', dx: 0, dy: 1 },
        { name: 'y', dx: 3, dy: 0 },
      ]);
      expect(def.body).toEqual(CATALOG.opamp.body);
      expect(def.valueKind).toBeNull();
      expect(def.placeable).toBe(true);
    }
    expect([CATALOG.gateNand.label, CATALOG.gateXor.label]).toEqual(['NAND', 'XOR']);
    expect(isGateType('opamp')).toBe(false);
  });

  it('ネットリストでは kind gate、op は種類から', () => {
    const stage = validateStage(rawStage('gateXor', [0, 1, 1, 0]));
    const board = played(stage, gateBoard('gateXor'));
    const { netlist } = boardToNetlist(board, netlistContextOf(stage, board));
    const g = netlist.elements.find((e) => e.id === 'g1');
    expect(g).toMatchObject({ kind: 'gate', op: 'xor' });
    if (g?.kind !== 'gate') throw new Error('gate ではない');
    expect(g.inputs).toHaveLength(2);
    expect(g.out).not.toBe(0);
  });

  for (const [type, out] of [
    ['gateNand', [0, 1, 1, 1]],
    ['gateXor', [0, 1, 1, 0]],
  ] as const) {
    it(`${type} を置いた論理の面に合格する`, () => {
      const stage = validateStage(rawStage(type, [...out]));
      const ev = evaluateBoard(stage, played(stage, gateBoard(type)));
      expect(ev.issues).toEqual([]);
      expect(ev.sim?.warnings).toEqual([]);
      expect(ev.judge?.passed).toBe(true);
      ev.judge?.logic?.forEach((r, i) => expect(r[0].v).toBeCloseTo((out[i] * 5 * 1000) / 1010, 2));
    });
  }

  it('配線ごとの電流: 入力の端子は 0、出力は GND から戻り、各点で釣り合う。出力の節点は電位が決まる', () => {
    const stage = validateStage(rawStage('gateNand', [0, 1, 1, 1]));
    const board = played(stage, gateBoard('gateNand'));
    const ev = evaluateBoard(stage, board);
    if (!ev.sim || !ev.pointNodes) throw new Error('評価できません');
    const n = ev.sim.times.findIndex((t) => t >= 0.75); // AB = 10 で出力 5 V
    const gate = board.parts.find((p) => p.id === 'g1');
    if (!gate) throw new Error('ゲートがありません');
    const amps = partTerminalCurrents(gate, ev.sim, n);
    expect(amps[0]).toBe(0);
    expect(amps[1]).toBe(0);
    expect(amps[2]).toBeCloseTo(-5 / 1010, 6); // 配線から部品へ入る向き(出ていく)
    const markers = stageMarkers(stage);
    const returns = opampGroundReturns(board, markers, ev.sim, n);
    expect(returns).toHaveLength(1);
    expect(returns[0].amps).toBeCloseTo(-5 / 1010, 6);
    const key = (p: { x: number; y: number }): string => `${p.x},${p.y}`;
    const net = new Map<string, number>();
    const add = (k: string, a: number): void => void net.set(k, (net.get(k) ?? 0) + a);
    for (const f of wireFlows(board, markers, ev.sim, ev.pointNodes, n)) {
      add(key(f.from), f.amps);
      add(key(f.to), -f.amps);
    }
    for (const part of board.parts) {
      const a = partTerminalCurrents(part, ev.sim, n);
      terminalPositions(part).forEach((t, j) => add(key(t), a[j]));
    }
    for (const g of returns) add(key(g), -g.amps);
    for (const [k, v] of net) expect(Math.abs(v), `点 ${k}`).toBeLessThanOrEqual(1e-9);
    const { netlist } = boardToNetlist(board, netlistContextOf(stage, board));
    const outNode = ev.pointNodes['6,5'];
    expect(definedNodes(netlist, 0.75)[outNode]).toBe(true);
  });

  it('出力を両方の入力に戻した NAND(反転 1 個の輪)は警告が出る', () => {
    const stage = validateStage(rawStage('gateNand', [0, 1, 1, 1]));
    const ring = {
      parts: [{ id: 'g1', type: 'gateNand', x: 3, y: 5, rot: 0 }],
      wires: [
        w('w1', [6, 5], [6, 3]),
        w('w2', [6, 3], [3, 3]),
        w('w3', [3, 3], [3, 4]),
        w('w4', [6, 5], [6, 7]),
        w('w5', [6, 7], [3, 7]),
        w('w6', [3, 7], [3, 6]),
      ],
    };
    const board = played(stage, ring);
    const ev = evaluateBoard(stage, board);
    expect(ev.issues).toEqual([]);
    expect(gateRingWarning(board, ev.sim)).toBe(GATE_RING_WARNING);
    // 収束した盤・ゲートのない盤では出さない
    const ok = played(stage, gateBoard('gateNand'));
    expect(gateRingWarning(ok, evaluateBoard(stage, ok).sim)).toBeNull();
    expect(gateRingWarning({ parts: [], wires: [] }, { warnings: ['devices did not converge at t=0'] })).toBeNull();
    expect(gateRingWarning(board, null)).toBeNull();
  });
});
