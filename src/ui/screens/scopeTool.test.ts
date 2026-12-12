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

function setup() {
  let pins: ScopePins = NO_SCOPE_PINS;
  let evals = 0;
  const tool = createScopeTool({
    refresh: () => {},
    setStatus: () => {},
    evaluate: (b) => (evals++, evaluateBoard(stage, b)),
    present: () => board0,
  });
  tool.attach({ scopePins: () => pins, isScope: () => true } as unknown as BoardInteraction);
  return {
    tool,
    pin: (p: ScopePins) => ((pins = p), tool.changed()),
    evals: () => evals,
  };
}

describe('オシロの線(scopeTool)', () => {
  it('ピンを立てるといまの盤を評価し、いまの回路の評価から濃い線を作る', () => {
    const s = setup();
    const ev = evaluateBoard(stage, board0);
    expect(s.tool.lines(ev, null)).toEqual([]);
    const k = s.tool.key();
    s.pin({ ch: [out, null], order: [0] });
    expect(s.evals()).toBe(1);
    expect(s.tool.key()).not.toBe(k);
    const lines = s.tool.lines(ev, null);
    expect(lines).toHaveLength(1);
    expect(lines[0].faded).toBe(false);
    expect(lines[0].evaluation).toBe(ev);
    expect(scopeTraces(lines, win, 200)).toHaveLength(1);
  });

  it('いまの回路が解けないときは最後の出力の評価を薄く、それもなければ線なし', () => {
    const s = setup();
    s.pin({ ch: [out, null], order: [0] });
    const last = evaluateBoard(stage, board0);
    const broken = { ...last, issues: ['回路が解けない'] };
    const lines = s.tool.lines(broken, last);
    expect(lines).toHaveLength(1);
    expect(lines[0].faded).toBe(true);
    expect(lines[0].evaluation).toBe(last);
    expect(s.tool.lines(null, null)).toEqual([]);
    expect(s.tool.lines(broken, null)).toEqual([]);
  });
});
