import { describe, expect, it } from 'vitest';
import { getLesson } from '../learn/chapters';
import { figureBoard } from '../learn/figure';
import { getLessonStage } from '../learn/stages';
import type { CircuitFigure } from '../learn/types';
import { stageMarkers, withStageFixtures } from '../stages/types';
import { contentBounds } from './board/geometry';
import { boardRect } from './board/labels';
import type { Rect } from './board/labels';
import { anchorPin, bodyRect, figureFont, figureViewBox, grow, leaderCrosses, markRects, placeNotes, toEdges } from './learnCircuitPlace';
import type { FigureNote } from './learnCircuitPlace';

const overlap = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

function setup(lessonId: string, title: string) {
  const c = getLesson(lessonId).cards.find((x) => x.title === title);
  const fig = c && 'figure' in c ? (c.figure as CircuitFigure) : null;
  if (!fig) throw new Error('no figure');
  const stage = getLessonStage(fig.stage);
  const board = withStageFixtures(stage, figureBoard(stage, fig));
  const markers = stageMarkers(stage, board);
  const content = contentBounds(board, markers, stage.board.cols, stage.board.rows, 0.6, 4);
  return { stage, board, markers, content, fig };
}

describe('placeNotes', () => {
  it('吹き出しと札が重ならず、部品にも重ならない(1-3 抵抗を求める + 札)', () => {
    const { stage, board, markers, content } = setup('c1-ohm', '抵抗を求める');
    const font = figureFont(content);
    const notes: FigureNote[] = [
      { kind: 'reading', text: '電流 10.0 mA', pin: anchorPin(board, markers, { part: 'a1' })! },
      { kind: 'callout', text: '? Ω', pin: anchorPin(board, markers, { x: 10, y: 7 })! },
      { kind: 'callout', text: '10 mA にしたい', pin: anchorPin(board, markers, { part: 'a1' })! },
    ];
    const { placed, rest } = placeNotes(board, markers, notes, grow(toEdges(content), 150, 16), boardRect(stage.board.cols, stage.board.rows), font);
    expect(rest).toEqual([]);
    // 吹き出しが先
    expect(placed.map((n) => n.kind)).toEqual(['callout', 'callout', 'reading']);
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) expect(overlap(placed[i].rect, placed[j].rect), `${placed[i].text} / ${placed[j].text}`).toBe(false);
      for (const p of board.parts) expect(overlap(placed[i].rect, bodyRect(p)), `${placed[i].text} / ${p.id}`).toBe(false);
    }
    // 吹き出しはいつも引き出し線(部品の真ん中から)
    expect(placed[1].leader).not.toBeNull();
  });

  it('混んだ図(6-5 マルチバイブレータ)でも、「右のベースへ」は rest に落ちず図の中に置く(T164)', () => {
    const { stage, board, markers, content } = setup('c6-astable', '2 個で互いに');
    const font = figureFont(content);
    const notes: FigureNote[] = [{ kind: 'callout', text: '右のベースへ', pin: anchorPin(board, markers, { part: 'p7' })! }];
    const { placed, rest } = placeNotes(board, markers, notes, grow(toEdges(content), 150, 16), boardRect(stage.board.cols, stage.board.rows), font);
    expect(rest).toEqual([]);
    expect(placed).toHaveLength(1);
  });
  it('置けないものは rest に残す', () => {
    const { stage, board, markers, content } = setup('c1-ohm', '抵抗を求める');
    const tiny = { x0: content.x, y0: content.y, x1: content.x + 1, y1: content.y + 1 };
    const notes: FigureNote[] = [{ kind: 'callout', text: '? Ω', pin: { x: 400, y: 280 } }];
    const { placed, rest } = placeNotes(board, markers, notes, tiny, boardRect(stage.board.cols, stage.board.rows), 16);
    expect(placed).toEqual([]);
    expect(rest.map((n) => n.text)).toEqual(['? Ω']);
  });
});

describe('図の小道具', () => {
  it('figureViewBox は札の分だけ広げる', () => {
    const v = figureViewBox({ x: 0, y: 0, w: 100, h: 100 }, [{ x0: 90, y0: -20, x1: 150, y1: 10 }], 5);
    expect(v).toEqual({ x: 0, y: -25, w: 155, h: 125 });
  });
  it('figureFont は表示範囲が大きいほど大きい(16〜22)', () => {
    expect(figureFont({ w: 300, h: 300 })).toBe(16);
    expect(figureFont({ w: 300, h: 450 })).toBe(19);
    expect(figureFont({ w: 2000, h: 2000 })).toBe(22);
  });
  it('markRects は GND の記号と OUT の印(拡大したもの)を含み、図の範囲に入れると端で切れない', () => {
    const { markers, content } = setup('c5-pi', 'π 型');
    const rects = markRects(markers, 20);
    const view = figureViewBox(content, rects, 0);
    for (const r of rects) {
      expect(r.x0).toBeGreaterThanOrEqual(view.x - 1e-6);
      expect(r.x1).toBeLessThanOrEqual(view.x + view.w + 1e-6);
    }
    expect(rects.length).toBe(markers.filter((m) => !m.rail && m.label !== 'GND').length + 1);
  });
  it('leaderCrosses', () => {
    const { board } = setup('c1-tester', '切れていると?');
    // 電池の左の配線(x = 6)をまたいで左へ
    expect(leaderCrosses(board, { x: 400, y: 200 }, { x0: 100, y0: 190, x1: 200, y1: 210 })).toBe(true);
    expect(leaderCrosses(board, { x: 400, y: 200 }, { x0: 300, y0: 190, x1: 380, y1: 210 })).toBe(false);
    // 値の文字(texts)にかかる引き出し線も横切るとみなす
    expect(leaderCrosses(board, { x: 400, y: 200 }, { x0: 300, y0: 190, x1: 380, y1: 210 }, [{ x0: 385, y0: 195, x1: 395, y1: 205 }])).toBe(true);
  });
});
