import { describe, expect, it } from 'vitest';
import { getStage } from '../../stages';
import { evaluateBoard } from '../../stages/evaluate';
import { withFixedParts } from '../../board/model';
import type { BoardState } from '../../board/model';
import type { BoardInteraction } from '../board/interaction';
import { scopeTraces } from '../graphScope';
import { NO_SCOPE_PINS } from '../scopeModel';
import type { ScopePins } from '../scopeModel';
import { createScopeTool } from './scopeTool';

const stage = getStage(7);
const board0 = withFixedParts(stage.fixedParts, stage.reference);
const out = stage.markers.find((m) => m.label === 'OUT') ?? { x: 0, y: 0 };
const win = { t0: 0, t1: stage.durationS };

function setup(measured = false) {
  let present: BoardState = board0;
  let pins: ScopePins = NO_SCOPE_PINS;
  let evals = 0;
  const tool = createScopeTool({
    refresh: () => {},
    measured: () => measured,
    setStatus: () => {},
    evaluate: (b) => (evals++, evaluateBoard(stage, b)),
    present: () => present,
  });
  tool.attach({ scopePins: () => pins, isScope: () => true } as unknown as BoardInteraction);
  return {
    tool,
    pin: (p: ScopePins) => ((pins = p), tool.changed()),
    change: () => (present = { ...present }),
    evals: () => evals,
  };
}

describe('出力の前のオシロ(scopeTool)', () => {
  it('ピンを立てると線の列ができ、盤を変えると薄くなって再評価はしない', () => {
    const s = setup();
    expect(s.tool.early()).toEqual([]);
    s.pin({ ch: [out, null], order: [0] });
    const lines = s.tool.early();
    expect(lines).toHaveLength(1);
    expect(lines[0].faded).toBe(false);
    expect(scopeTraces(lines, win, 200)).toHaveLength(1);
    const k = s.tool.key();
    s.change();
    expect(s.tool.early()[0].faded).toBe(true);
    expect(s.tool.key()).not.toBe(k);
    expect(s.evals()).toBe(1);
    s.pin({ ch: [out, out], order: [0, 1] }); // 次にピンを立てると評価し直して濃く戻る
    expect(s.tool.early().every((l) => !l.faded)).toBe(true);
    expect(s.evals()).toBe(2);
  });

  it('出力済みなら評価しない', () => {
    const s = setup(true);
    s.pin({ ch: [out, null], order: [0] });
    expect(s.evals()).toBe(0);
    expect(s.tool.early()).toEqual([]);
  });
});
