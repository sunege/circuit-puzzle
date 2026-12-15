import { describe, expect, it } from 'vitest';
import { getLesson } from '../learn/chapters';
import { figureBoard } from '../learn/figure';
import { getLessonStage } from '../learn/stages';
import type { CircuitFigure } from '../learn/types';
import { stageMarkers, withStageFixtures } from '../stages/types';
import { contentBounds } from './board/geometry';
import { boardRect } from './board/labels';
import type { Rect } from './board/labels';
import { anchorPin, bodyRect, compactVisible, figureViewBox, grow, leaderCrosses, markRects, markerScale, placeNotes, preferLayout, scaledLabelRects, scaledMarkerRect, toEdges } from './learnCircuitPlace';
import { figureFont } from './learnFigFont';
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

describe('placeNotes: 印のタグを外に出した札(tagOut)', () => {
  for (const id of [733, 734]) {
    it(`ステージ ${id}: OP 出力の札は、点の右に外れて斜めの引き出し線で、札は部品・ほかの印に重ならない`, () => {
      const fig: CircuitFigure = { kind: 'circuit', stage: id, show: 'reference', tagOut: ['OP 出力'] };
      const stage = getLessonStage(id);
      const board = withStageFixtures(stage, figureBoard(stage, fig));
      const markers = stageMarkers(stage, board);
      const content = contentBounds(board, markers, stage.board.cols, stage.board.rows, 0.6, 4);
      const font = figureFont(content);
      const pin = anchorPin(board, markers, { marker: 'OP 出力' })!;
      const bare = markers.map((m) => (m.label === 'OP 出力' ? { ...m, label: '' } : m));
      const { placed, rest } = placeNotes(board, bare, [{ kind: 'callout', text: 'OP 出力', pin, tag: true }], grow(toEdges(content), 20, 40), boardRect(stage.board.cols, stage.board.rows), font);
      expect(rest).toEqual([]);
      const n = placed[0]!;
      expect(n.rect.x0).toBeGreaterThan(pin.x + 6); // 札が点の真上・真下でなく右にずれる → 引き出し線は斜め
      const gap = Math.max(0, pin.y - n.rect.y1, n.rect.y0 - pin.y);
      expect(n.rect.x0 - pin.x).toBeGreaterThanOrEqual(0.45 * gap - 1e-6); // 鉛直から 24° 以上かたむく
      for (const p of board.parts) expect(overlap(n.rect, bodyRect(p)), p.id).toBe(false);
      for (const m of markers.filter((k) => !k.rail && k.label !== 'OP 出力')) expect(overlap(n.rect, scaledMarkerRect(m, markers, font)), m.label).toBe(false);
    });
  }
});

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
  it('2-4 切替スイッチ: 吹き出し「電池の側」が、OUT の印をよけて動いた「10 kΩ」の文字に重ならない(T180)', () => {
    const { stage, board, markers, content, fig } = setup('c2-discharge', '切替スイッチ');
    expect(fig.stage).toBe(814);
    expect(fig.set).toBeUndefined();
    const bounds = boardRect(stage.board.cols, stage.board.rows);
    const font = figureFont(content);
    const notes: FigureNote[] = (fig.callouts ?? []).map((c) => ({ kind: 'callout', text: c.text, pin: anchorPin(board, markers, c)! }));
    const { placed, rest } = placeNotes(board, markers, notes, grow(toEdges(content), 150, 16), bounds, font);
    expect(rest).toEqual([]);
    const battery = placed.find((n) => n.text === '電池の側')!;
    const texts = scaledLabelRects(board, markers, bounds, font);
    expect(texts.length).toBeGreaterThan(0);
    for (const r of texts) expect(overlap(battery.rect, r)).toBe(false);
    // 値の文字の長方形は、拡大した OUT の印をよけた所(図の dodgeMarkers と同じ)
    for (const r of texts) for (const m of markRects(markers, font)) expect(overlap(r, m)).toBe(false);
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
  it('figureFont はふつうの大きさの図では表示範囲が大きいほど大きい(16〜22)', () => {
    expect(figureFont({ w: 300, h: 300 })).toBe(16);
    expect(figureFont({ w: 300, h: 450 })).toBe(19);
    expect(figureFont({ w: 600, h: 600 })).toBe(22);
  });
  it('compactVisible は横をほとんど広げず、縦は箱の縦横比まで広げる(T180)', () => {
    const v = compactVisible({ x: 0, y: 0, w: 650, h: 300 }, { w: 325, h: 300 });
    expect(v.x0).toBeGreaterThan(-30);
    expect(v.x1).toBeLessThan(680);
    expect(v.y1 - v.y0).toBeCloseTo(600);
    // 縦長の図でも、縦は NOTE_MARGIN_Y だけは広げる
    const tall = compactVisible({ x: 0, y: 0, w: 200, h: 400 }, { w: 325, h: 300 });
    expect(tall.y0).toBeLessThan(0);
  });
  it('preferLayout は図の外の札が少ない方、同じなら文字が小さくて済む方を選ぶ', () => {
    expect(preferLayout({ rest: [1], font: 22 }, { rest: [], font: 30 })).toBe(true);
    expect(preferLayout({ rest: [], font: 30 }, { rest: [], font: 22 })).toBe(true);
    expect(preferLayout({ rest: [], font: 22 }, { rest: [1], font: 16 })).toBe(false);
    expect(preferLayout({ rest: [], font: 22 }, { rest: [], font: 22 })).toBe(false);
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
  it('scaledMarkerRect: タグを外した印(label が空)は点だけの長方形で、タグのある印より小さい', () => {
    const { markers } = setup('c5-pi', 'π 型');
    const m = markers.find((k) => !k.rail && k.label !== 'GND')!;
    const full = scaledMarkerRect(m, markers, 20);
    const bare = scaledMarkerRect({ ...m, label: '' }, markers, 20);
    expect(bare.x1 - bare.x0).toBeLessThan(full.x1 - full.x0);
    expect(bare.x1 - bare.x0).toBeCloseTo(14 * markerScale(20), 6);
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
