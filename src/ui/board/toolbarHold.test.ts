import { describe, expect, it } from 'vitest';
import { hasItemValue } from '../../board/items';
import { setPartValue } from '../../board/model';
import type { BoardState, PlacedPart } from '../../board/model';
import { allStages, getStage } from '../../stages';
import { stageMarkers, withStageFixtures } from '../../stages/types';
import { rotateCheck } from '../placement';
import { contentBounds, partBox } from './geometry';
import type { Rect } from './geometry';
import { createToolbarHold, turningBox } from './toolbarHold';
import { placeToolbar, worldRectToScreen } from './toolbarPlace';
import { fitView } from './viewState';

const stage = getStage(1);
const part: PlacedPart = { id: 'r1', type: 'resistor', x: 4, y: 4, rot: 0, value: 1000 };
const board: BoardState = { parts: [part], wires: [] };
const view = { scale: 1, x: 0, y: 0 };
const area = { w: 860, h: 720 };

const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.w - 0.1 && b.x < a.x + a.w - 0.1 && a.y < b.y + b.h - 0.1 && b.y < a.y + a.h - 0.1;

describe('turningBox', () => {
  it('その場で回した 4 方向の枠をすべて囲む(抵抗は中心から上下左右に同じ広さ)', () => {
    const r = turningBox(board, stage, part);
    expect(r.x).toBeCloseTo(200 - 52);
    expect(r.y).toBeCloseTo(160 - 52);
    expect(r.w).toBeCloseTo(104);
    expect(r.h).toBeCloseTo(104);
  });

  it('盤の上端でずれながら回る部品は、ずれた先の枠も囲む', () => {
    const top: PlacedPart = { ...part, y: 0 };
    const b: BoardState = { parts: [top], wires: [] };
    const turned = rotateCheck(b, stage, 'r1');
    if (!turned.ok) throw new Error(turned.reason);
    const next = partBox(turned.board.parts[0]);
    const r = turningBox(b, stage, top);
    expect(r.y + r.h).toBeGreaterThanOrEqual(next.y + next.h - 0.01);
  });
});

describe('createToolbarHold', () => {
  it('回す・値を変える間は同じ基準を返し、動かす・選び直すと決め直す', () => {
    const hold = createToolbarHold(stage);
    const first = hold.anchorOf(part, board);
    let now = board;
    for (let i = 0; i < 8; i++) {
      const turned = rotateCheck(now, stage, 'r1');
      if (!turned.ok) throw new Error(turned.reason);
      now = setPartValue(turned.board, 'r1', 1000 + i);
      expect(hold.anchorOf(now.parts[0], now)).toBe(first);
    }
    const moved: PlacedPart = { ...now.parts[0], x: now.parts[0].x + 1 };
    expect(hold.anchorOf(moved, { parts: [moved], wires: [] })).not.toBe(first);
    hold.reset();
    expect(hold.anchorOf(part, board)).not.toBe(first);
  });

  it('避ける長方形は、後から知らせが出ても変わらず、盤を動かす・選び直すと測り直す', () => {
    const hold = createToolbarHold(stage);
    const banner = { x: 0, y: 0, w: 100, h: 30 };
    hold.anchorOf(part, board);
    expect(hold.avoidOf(view, area, () => [])).toEqual([]);
    expect(hold.avoidOf({ ...view }, { ...area }, () => [banner])).toEqual([]);
    expect(hold.avoidOf({ ...view, x: 10 }, area, () => [banner])).toEqual([banner]);
    hold.reset();
    hold.anchorOf(part, board);
    expect(hold.avoidOf({ ...view, x: 10 }, area, () => [])).toEqual([]);
  });
});

describe('全部の面の想定解', () => {
  const run = (screen: { w: number; h: number }, width: number, cornerW: number): { moved: string[]; covered: number } => {
    const moved: string[] = [];
    let covered = 0;
    const corner = { x: screen.w - cornerW, y: screen.h - 52, w: cornerW, h: 52 };
    for (const st of allStages()) {
      const b = withStageFixtures(st, st.reference);
      const v = fitView(contentBounds(b, stageMarkers(st, b), st.board.cols, st.board.rows), screen, { bottom: 60 });
      for (const p of b.parts) {
        if (p.fixed || !hasItemValue(p.type)) continue;
        const hold = createToolbarHold(st);
        const size = { w: width, h: 54 };
        const first = hold.anchorOf(p, b);
        const spot = placeToolbar(worldRectToScreen(first, v), size, screen, [corner]);
        let now = b;
        for (let i = 0; i < 5; i++) {
          const q = now.parts.find((x) => x.id === p.id)!;
          if (hold.anchorOf(q, now) !== first) moved.push(`${st.id}:${p.id}`);
          if (spot && overlaps({ x: spot.x, y: spot.y, ...size }, worldRectToScreen(partBox(q), v))) covered++;
          const turned = rotateCheck(now, st, p.id);
          if (!turned.ok) break;
          now = turned.board;
        }
      }
    }
    return { moved, covered };
  };

  it('PC 幅では、回してもツールバーは動かず、どの向きの部品にも重ならない', () => {
    expect(run({ w: 860, h: 720 }, 356, 520)).toEqual({ moved: [], covered: 0 });
  }, 20000);

  it('スマホ幅でも、回してもツールバーは動かない', () => {
    const r = run({ w: 375, h: 310 }, 344, 375);
    expect(r.moved).toEqual([]);
    expect(r.covered).toBe(0);
  }, 20000);
});
