import { describe, expect, it } from 'vitest';
import { labInitialBoard, LAB_STAGE } from './lab';
import { sweepBlocker, sweepNetlist, sweepSources } from './labSweep';

describe('sweepNetlist', () => {
  it('offset を残して正弦波・指定の hz にし、extra を消す', () => {
    const base = labInitialBoard();
    const board = { ...base, parts: base.parts.map((p) => (p.type === 'acSource' ? { ...p, params: { amplitude: 1, hz: 5, wave: 'square' as const, offset: 2.5, extra: { amplitude: 1, hz: 500 } } } : p)) };
    const id = sweepSources(board)[0].id;
    const { netlist } = sweepNetlist(LAB_STAGE, board, id, 159);
    const ac = netlist.elements.find((e) => e.kind === 'acSource');
    expect(ac).toMatchObject({ kind: 'acSource', amplitude: 1, hz: 159, wave: 'sine', offset: 2.5 });
    expect(ac && 'extra' in ac ? ac.extra : undefined).toBeUndefined();
  });
  it('信号源がなければブロック理由が出る', () => {
    expect(sweepBlocker(LAB_STAGE, { parts: [], wires: [], markerOff: ['OUT3'] }, undefined)).not.toBeNull();
  });
});
