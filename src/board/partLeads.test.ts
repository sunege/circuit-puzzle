import { describe, expect, it } from 'vitest';
import { evaluateBoard } from '../stages/evaluate';
import { getLessonStage } from '../learn/stages';
import { withStageFixtures } from '../stages/types';
import { CATALOG } from './catalog';
import type { PartType, PlacedPart } from './model';
import { PART_LEADS, partLeadFlows } from './partLeads';
import { partTerminalCurrents } from './wireFlow';
import type { SimResult } from '../sim/types';

const emptySim = { times: [0], voltages: [], currents: {} } as unknown as SimResult;
const part = (type: PartType, rot: 0 | 90 | 180 | 270 = 0, id = 'p1'): PlacedPart => ({ id, type, x: 2, y: 3, rot, value: 1 });

describe('PART_LEADS', () => {
  const types = Object.keys(CATALOG) as PartType[];
  it('すべての種類・端子があり、最初の点は端子の位置', () => {
    for (const type of types) {
      expect(PART_LEADS[type], type).toBeDefined();
      for (const t of CATALOG[type].terminals) {
        const lead = PART_LEADS[type][t.name];
        expect(lead, `${type}.${t.name}`).toBeDefined();
        expect(lead[0]).toEqual([t.dx * 40, t.dy * 40]);
      }
      expect(Object.keys(PART_LEADS[type]).length).toBe(CATALOG[type].terminals.length);
    }
  });
});

describe('partLeadFlows', () => {
  it('コンデンサの a・b の区間(マス単位)', () => {
    const f = partLeadFlows(part('capacitor', 0, 'c1'), emptySim, 0);
    const a = f.find((s) => s.wireId === 'lead:c1:a')!;
    const b = f.find((s) => s.wireId === 'lead:c1:b')!;
    expect(a.from).toEqual({ x: 2, y: 3 });
    expect(a.to.x).toBeCloseTo(2.875);
    expect(a.to.y).toBeCloseTo(3);
    expect(b.from).toEqual({ x: 4, y: 3 });
    expect(b.to.x).toBeCloseTo(3.125);
  });
  it('rot 90 なら縦に伸びる', () => {
    const a = partLeadFlows(part('capacitor', 90, 'c1'), emptySim, 0).find((s) => s.wireId === 'lead:c1:a')!;
    expect(a.from).toEqual({ x: 2, y: 3 });
    expect(a.to.x).toBeCloseTo(2);
    expect(a.to.y).toBeCloseTo(3.875);
  });
  it('NMOS の drain は 3 区間で同じ amps', () => {
    const f = partLeadFlows(part('nmos', 0, 'm1'), emptySim, 0).filter((s) => s.wireId === 'lead:m1:drain');
    expect(f).toHaveLength(3);
    expect(new Set(f.map((s) => s.amps)).size).toBe(1);
  });
  it('面 822 の想定解で、ダイオードの anode は +、cathode は −(partTerminalCurrents と一致)', () => {
    const stage = getLessonStage(822);
    const board = withStageFixtures(stage, stage.reference);
    const ev = evaluateBoard(stage, board);
    if (!ev.sim) throw new Error('sim がありません');
    const n = ev.sim.times.length - 1;
    const d = board.parts.find((p) => p.type === 'diode')!;
    const f = partLeadFlows(d, ev.sim, n);
    const names = CATALOG.diode.terminals.map((t) => t.name);
    const cur = partTerminalCurrents(d, ev.sim, n);
    const anode = f.find((s) => s.wireId === `lead:${d.id}:anode`)!;
    const cathode = f.find((s) => s.wireId === `lead:${d.id}:cathode`)!;
    expect(anode.amps).toBeGreaterThan(4e-3);
    expect(cathode.amps).toBeLessThan(-4e-3);
    expect(anode.amps).toBe(cur[names.indexOf('anode')]);
    expect(cathode.amps).toBe(cur[names.indexOf('cathode')]);
  });
});
