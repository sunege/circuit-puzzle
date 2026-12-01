// T121: AND・OR・NOT・NOR(論理ゲートのまとまり)。
import { describe, expect, it } from 'vitest';
import { applyClear, createInitialSave, debutStageOf, isPurchasable, labUnlockedTypes } from '../game/progress';
import { simulate } from '../sim/transient';
import type { ElementSpec, SimResult } from '../sim/types';
import { getStage } from '../stages';
import { CATALOG, FAMILY_MEMBER_LABELS, PART_FAMILIES, PART_FAMILY_LABELS, familyOf } from './catalog';
import { GATE_OPS, isGateType } from './gates';
import { setPartType, terminalPositions } from './model';
import type { BoardState } from './model';
import { boardToNetlist } from './netlist';
import type { NetlistContext } from './netlist';

const square = (id: string, pos: number, hz: number): ElementSpec => ({
  kind: 'acSource',
  id,
  pos,
  neg: 0,
  amplitude: 2.5,
  offset: 2.5,
  hz,
  wave: 'square',
});
const TIMES = [0.25, 0.75, 1.25, 1.75];
const at = (r: SimResult, t: number): number => r.times.reduce((b, x, n) => (Math.abs(x - t) < Math.abs(r.times[b] - t) ? n : b), 0);

function levels(op: 'and' | 'or' | 'not' | 'nor'): number[] {
  const inputs = op === 'not' ? [1] : [1, 2];
  const r = simulate(
    { nodeCount: 4, elements: [square('A', 1, 0.5), square('B', 2, 1), { kind: 'gate', id: 'G', op, inputs, out: 3 }] },
    { duration: 2 },
  );
  return TIMES.map((t) => r.voltages[3][at(r, t)]);
}
const expectLevels = (actual: number[], expected: number[]): void =>
  actual.forEach((v, i) => expect(Math.abs(v - expected[i])).toBeLessThanOrEqual(0.01));

describe('AND・OR・NOT・NOR のシミュレーション', () => {
  it('AND', () => expectLevels(levels('and'), [5, 0, 0, 0]));
  it('OR', () => expectLevels(levels('or'), [5, 5, 5, 0]));
  it('NOR', () => expectLevels(levels('nor'), [0, 0, 0, 5]));
  it('NOT(入力 A)', () => expectLevels(levels('not'), [0, 0, 5, 5]));

  it('NOT 3 個の輪は収束しない', () => {
    const g = (id: string, i: number, o: number): ElementSpec => ({ kind: 'gate', id, op: 'not', inputs: [i], out: o });
    const r = simulate({ nodeCount: 4, elements: [g('a', 1, 2), g('b', 2, 3), g('c', 3, 1)] }, { duration: 0.05 });
    expect(r.warnings.some((w) => w.startsWith('devices did not converge'))).toBe(true);
  });
});

describe('論理ゲートのまとまり', () => {
  const members = PART_FAMILIES.gate;
  it('6 種類・名前・同じ本体', () => {
    expect(members).toHaveLength(6);
    expect(PART_FAMILY_LABELS.gate).toBe('論理ゲート');
    const body = (t: (typeof members)[number]): string[] => CATALOG[t].body.map((p) => `${p.dx},${p.dy}`).sort();
    for (const t of members) {
      expect(familyOf(t)).toBe('gate');
      expect(isGateType(t)).toBe(true);
      expect(FAMILY_MEMBER_LABELS[t]).toBe(CATALOG[t].label);
      expect(body(t)).toEqual(body(members[0]));
      expect(GATE_OPS[t as keyof typeof GATE_OPS]).toBeTruthy();
    }
  });

  it('NAND を NOT に替えると端子 a が (0,0)・入力 1 本になる', () => {
    const board: BoardState = { parts: [{ id: 'g', type: 'gateNand', x: 3, y: 5, rot: 0 }], wires: [] };
    const next = setPartType(board, 'g', 'gateNot');
    expect(next.parts[0].type).toBe('gateNot');
    const terms = terminalPositions(next.parts[0]);
    expect(terms.map((t) => t.name)).toEqual(['a', 'y']);
    expect(terms[0]).toMatchObject({ x: 3, y: 5 });
    const gate = boardToNetlist(next, { markers: [{ x: 0, y: 0, label: 'GND' }], probes: [] } as NetlistContext).netlist.elements.find((e) => e.kind === 'gate');
    expect(gate && gate.kind === 'gate' && gate.op).toBe('not');
    expect(gate && gate.kind === 'gate' && gate.inputs).toHaveLength(1);
  });
});

describe('開放', () => {
  it('面 68 のクリアで買え、トレイに出る。面 68 の limits では使えない', () => {
    const s0 = createInitialSave();
    expect(isPurchasable(s0, 'gateAnd')).toBe(false);
    expect(labUnlockedTypes(s0)).not.toContain('gateAnd');
    const s1 = applyClear(s0, 68, { clear: true, precision: false, cost: false }, { parts: [], wires: [] }).save;
    expect(debutStageOf('gateNor')).toBe(68);
    for (const t of ['gateAnd', 'gateOr', 'gateNot', 'gateNor'] as const) {
      expect(isPurchasable(s1, t)).toBe(true);
      expect(labUnlockedTypes(s1)).toContain(t);
    }
    const lim = getStage(68).limits as Record<string, number> | undefined;
    expect(lim?.gateAnd ?? 0).toBe(0);
  });
});

describe('NOT の注釈の配置(端子 2 つの三角形)', () => {
  it('layoutAnnotations が落ちない', async () => {
    const { layoutAnnotations, boardRect } = await import('../ui/board/labels');
    const board: BoardState = { parts: [{ id: 'g', type: 'gateNot', x: 3, y: 5, rot: 0, fixed: true }], wires: [] };
    expect(() => layoutAnnotations(board, [], boardRect(12, 10))).not.toThrow();
  });
});
