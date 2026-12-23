import { describe, expect, it } from 'vitest';
import { MARKER_NOT_MOVABLE, MARKER_ON_BODY, MARKER_ON_MARKER, MARKER_ON_RAIL, MARKER_OUTSIDE, moveMarker } from '../board/markers';
import { addWire, clearBoard, EMPTY_BOARD, movePart, rotatePart, terminalPositions, validateBoard } from '../board/model';
import type { BoardState, GridPoint } from '../board/model';
import { boardToNetlist } from '../board/netlist';
import { createInitialSave, saveStageBoard } from '../game/progress';
import { parseSave } from '../game/save';
import { markerCheck, moveCheck, rotateCheck } from '../ui/placement';
import { createAppStore, gotoStage, saveBoardNow } from '../ui/state';
import { evaluateBoard } from './evaluate';
import { movableFixedPartIds, movableMarkerLabels, restoreFixtures } from './fixtures';
import { allStages, getStage } from './index';
import { constraintsOf, netlistContextOf, stageMarkers, withStageFixtures } from './types';

// 電源と OUT を動かせる仕組み(T87)

/** 試作で求めた、動かせない電源の面と動かせない OUT の面(37 は OUT1・OUT2 とも)。 */
const FIXED_SOURCE_STAGES = [17, 18, 22, 31, 32, 34, 36, 40, 41, 42, 43, 44, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 86, 87, 88, 89, 90, 91, 96, 99, 101, 103, 106, 107, 108, 111, 112, 114, 115, 116, 117, 118, 119, 120, 121, 125, 126, 127, 130, 131, 132, 133, 134, 135, 138, 140, 141, 149]; // 134〜145 は第 2 弾(T365)で、電源が固定の配線で盤につながる 134・135・138・140・141 が動かせない。 125〜127・130〜133 は電源が固定の配線で盤につながる(T340。122〜124・128・129 は電池・信号源を動かせる)。114〜120 は電源と三角波が固定の配線で分圧・比較器につながる(T308。113 は固定の配線がないので動かせる)。 35 は T266 で電源につく固定の配線を外したので動かせる。112 は信号源が固定の配線でクロックの線・1 段目につながる。111 は信号源に固定の配線がつく(T249)。106〜108 は信号源が固定の配線で増幅につながる(T248)。99・101 は信号源に固定の配線がつき、電池はスイッチと端子を共有するので動かせない。100 は信号源だけ動かせる(T233)。104 は信号源 2 つだけ動かせる(電池はスイッチと端子を共有)。103 はコンデンサ・スイッチ・電池が固定の配線に結ばれ(OUT も固定の配線の端)、動かせるものがない(T234)。40〜43 は故障の面(T104)で盤が固定、44〜47・50〜71 は GND への固定の配線で電源が動かせない
const FIXED_MARKER_STAGES = [8, 9, 10, 18, 19, 20, 24, 33, 34, 35, 36, 37, 40, 41, 42, 43, 50, 51, 52, 53, 54, 55, 56, 57, 58, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 82, 83, 84, 85, 90, 92, 93, 96, 99, 101, 103, 107, 111, 114, 115, 116, 117, 118, 119, 120, 121, 123, 125, 126, 127, 128, 129, 130, 131, 132, 133, 136, 137, 138, 140, 141, 142, 144, 145, 148, 149];

const p = (x: number, y: number): GridPoint => ({ x, y });
const isSource = (type: string): boolean => type === 'battery' || type === 'acSource';
const sorted = (s: Iterable<string>): string[] => [...s].sort();

/** 面 3「電圧を分ける」(id 2)の想定解(固定部品込み)。電池 b1 は (6,8) 縦置き、OUT は (10,6)。 */
const stage2 = () => getStage(2);
const solved2 = (): BoardState => withStageFixtures(stage2(), stage2().reference);

describe('動かせる固定部品と OUT(fixtures.ts)', () => {
  it('146 面の結果が試作と一致する', () => {
    expect(allStages()).toHaveLength(146);
    for (const stage of allStages()) {
      const sources = stage.fixedParts.filter((f) => isSource(f.type)).map((f) => f.id);
      // 面 82・83 は、マイク v1 だけ GND への固定の配線で動かせず、電池 b1・b2 は動かせる(T195)
      const want = [82, 83].includes(stage.id) ? ['b1', 'b2'] : stage.id === 84 || stage.id === 35 ? ['v1'] : stage.id === 100 ? ['f1'] : stage.id === 104 ? ['f1', 'f2'] : stage.id === 137 ? ['v1'] : stage.id === 142 ? ['v1', 'v2'] : FIXED_SOURCE_STAGES.includes(stage.id) ? [] : sources;
      expect(sorted(movableFixedPartIds(stage)), `面 id ${stage.id} の電源`).toEqual(sorted(want));
      const labels = stage.markers.map((m) => m.label);
      // 135 は A・B が固定の配線の端で、OUT だけ動かせる(T365)。137・142 は電池だけが固定の配線で盤につながり、信号源は動かせる
      const wantM = stage.id === 135 ? ['OUT'] : FIXED_MARKER_STAGES.includes(stage.id) ? [] : labels;
      expect(sorted(movableMarkerLabels(stage)), `面 id ${stage.id} の OUT`).toEqual(sorted(wantM));
    }
    // 名指しの確認
    expect(sorted(movableFixedPartIds(getStage(22)))).toEqual([]);
    expect(getStage(22).fixedParts.filter((f) => isSource(f.type))).toHaveLength(2);
    expect(sorted(movableFixedPartIds(getStage(27)))).toEqual(['v1', 'v2']);
    expect(sorted(movableMarkerLabels(getStage(30)))).toEqual(['OUT1', 'OUT2']);
    expect(sorted(movableMarkerLabels(getStage(37)))).toEqual([]);
  });

  it('ステージごとにメモ化する', () => {
    expect(movableFixedPartIds(stage2())).toBe(movableFixedPartIds(stage2()));
    expect(movableMarkerLabels(stage2())).toBe(movableMarkerLabels(stage2()));
  });
});

describe('固定部品を動かす・回す(model.ts・placement.ts)', () => {
  it('allowFixed がなければ今までどおり動かさない', () => {
    const board = solved2();
    expect(movePart(board, 'b1', 5, 8)).toBe(board);
    expect(rotatePart(board, 'b1')).toBe(board);
  });

  it('固定の電池を動かしても、端子に付いていた配線は元の場所に残る(T203)', () => {
    const before = solved2();
    const next = movePart(before, 'b1', 5, 8, { allowFixed: true });
    const b1 = next.parts.find((q) => q.id === 'b1');
    expect(b1).toMatchObject({ x: 5, y: 8, rot: 90, fixed: true });
    expect(next.wires).toEqual(before.wires);
  });

  it('固定の電池を回しても、配線は元の場所に残る(T203)', () => {
    const before = solved2();
    const next = rotatePart(before, 'b1', undefined, { allowFixed: true });
    const b1 = next.parts.find((q) => q.id === 'b1');
    if (!b1) throw new Error('b1 がない');
    expect(b1.rot).toBe(180);
    expect(next.wires).toEqual(before.wires);
  });

  it('moveCheck / rotateCheck: movable に入った固定部品だけ動かせる', () => {
    const stage = stage2();
    const movable = movableFixedPartIds(stage);
    const board = solved2();
    expect(moveCheck(board, stage, 'b1', 5, 8).ok).toBe(false);
    const moved = moveCheck(board, stage, 'b1', 5, 8, movable);
    expect(moved.ok && moved.board.parts.find((q) => q.id === 'b1')?.x).toBe(5);
    expect(rotateCheck(board, stage, 'b1').ok).toBe(false);
    expect(rotateCheck(board, stage, 'b1', movable).ok).toBe(true);
    // 重なりは今までと同じ検査(抵抗 p2 の本体 (10,5) に電池の端子を重ねる)
    expect(moveCheck(board, stage, 'b1', 10, 5, movable)).toEqual({ ok: false, reason: 'ほかの部品と重なります' });
  });

  it('動かせない固定部品は movable を渡しても拒む', () => {
    for (const id of [17, 22, 31]) {
      const stage = getStage(id);
      const board = withStageFixtures(stage, EMPTY_BOARD);
      const movable = movableFixedPartIds(stage);
      for (const f of stage.fixedParts) {
        expect(moveCheck(board, stage, f.id, f.x - 1, f.y, movable).ok, `面 id ${id} の ${f.id}`).toBe(false);
        expect(rotateCheck(board, stage, f.id, movable).ok).toBe(false);
      }
    }
  });
});

describe('OUT を動かす(markerMoves)', () => {
  it('moveMarker: 配線は動かさず(T273)、元の位置に戻すとキーが消える', () => {
    const home = p(10, 6);
    const base = addWire(solved2(), p(10, 6), p(12, 6));
    const moved = moveMarker(base, 'OUT', p(11, 6), home);
    expect(moved.markerMoves).toEqual({ OUT: p(11, 6) });
    expect(moved.wires[moved.wires.length - 1].from).toEqual(home);
    expect(moveMarker(moved, 'OUT', p(11, 6), home)).toBe(moved);
    const back = moveMarker(moved, 'OUT', home, home);
    expect(back.markerMoves).toBeUndefined();
    expect('markerMoves' in back).toBe(false);
    expect(back.wires[back.wires.length - 1].from).toEqual(home);
  });

  it('stageMarkers / netlistContextOf は動かした位置で返す(レールは変えない)。board がなければ今と同じ', () => {
    const stage = stage2();
    const moved = moveMarker(solved2(), 'OUT', p(11, 6), p(10, 6));
    const ms = stageMarkers(stage, moved);
    expect(ms.find((m) => m.label === 'OUT')).toMatchObject({ x: 11, y: 6 });
    expect(ms.filter((m) => m.rail)).toEqual(stageMarkers(stage).filter((m) => m.rail));
    expect(stageMarkers(stage, moved)).toBe(ms);
    expect(stageMarkers(stage, solved2())).toBe(stageMarkers(stage));
    expect(netlistContextOf(stage, moved).markers).toBe(ms);
    expect(stageMarkers(stage).find((m) => m.label === 'OUT')).toMatchObject({ x: 10, y: 6 });
  });

  it('markerCheck: 置けない理由', () => {
    const stage = stage2();
    const board = solved2();
    expect(markerCheck(board, stage, 'OUT', p(13, 6))).toEqual({ ok: false, reason: MARKER_OUTSIDE });
    expect(markerCheck(board, stage, 'OUT', p(11, 12))).toEqual({ ok: false, reason: MARKER_ON_RAIL });
    expect(markerCheck(board, stage, 'OUT', p(10, 5))).toEqual({ ok: false, reason: MARKER_ON_BODY });
    expect(markerCheck(board, stage, 'GND', p(1, 1))).toEqual({ ok: false, reason: MARKER_NOT_MOVABLE });
    const s8 = getStage(8);
    const m8 = s8.markers[0];
    expect(markerCheck(withStageFixtures(s8, EMPTY_BOARD), s8, m8.label, p(1, 1))).toEqual({ ok: false, reason: MARKER_NOT_MOVABLE });
    const s30 = getStage(30);
    const out2 = s30.markers.find((m) => m.label === 'OUT2');
    if (!out2) throw new Error('OUT2 がない');
    expect(markerCheck(EMPTY_BOARD, s30, 'OUT1', p(out2.x, out2.y))).toEqual({ ok: false, reason: MARKER_ON_MARKER });
    const ok = markerCheck(board, stage, 'OUT', p(11, 6));
    expect(ok.ok && ok.board.markerMoves).toEqual({ OUT: p(11, 6) });
  });

  it('validateBoard: 動かせないラベル・置けない位置の markerMoves を弾く', () => {
    const stage = stage2();
    const good: BoardState = { ...solved2(), markerMoves: { OUT: p(11, 6) } };
    expect(validateBoard(good, constraintsOf(stage))).toEqual([]);
    expect(validateBoard({ ...solved2(), markerMoves: { OUT: p(10, 5) } }, constraintsOf(stage))).toHaveLength(1);
    expect(validateBoard({ ...solved2(), markerMoves: { OUT9: p(1, 1) } }, constraintsOf(stage))).toHaveLength(1);
    const { markers: _drop, ...noMarkers } = constraintsOf(stage);
    expect(validateBoard(good, noMarkers)).toHaveLength(1);
  });

  it('動かした OUT の点を測る: 面 3 の想定解から OUT を 1 マス右へ動かし、つなぎ直しても合格', () => {
    const stage = stage2();
    const moved = addWire(moveMarker(stage.reference, 'OUT', p(11, 6), p(10, 6)), p(10, 6), p(11, 6));
    const full = withStageFixtures(stage, moved);
    expect(full.markerMoves).toEqual({ OUT: p(11, 6) });
    const { markerNodes, pointNodes } = boardToNetlist(full, netlistContextOf(stage, full));
    expect(markerNodes.OUT).toBe(pointNodes['11,6']);
    expect(pointNodes['11,6']).toBe(pointNodes['10,6']);
    const ev = evaluateBoard(stage, moved);
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.passed).toBe(true);
    // つなぎ直さなければ OUT は浮く(測る点が動いた)
    expect(evaluateBoard(stage, moveMarker(stage.reference, 'OUT', p(11, 6), p(10, 6))).judge?.passed).toBe(false);
  });

  it('全消去しても動かした固定部品と OUT は残る', () => {
    const moved = moveMarker(movePart(solved2(), 'b1', 5, 8, { allowFixed: true }), 'OUT', p(11, 6), p(10, 6));
    const cleared = clearBoard(moved);
    expect(cleared.markerMoves).toEqual({ OUT: p(11, 6) });
    expect(cleared.parts.find((q) => q.id === 'b1')?.x).toBe(5);
  });
});

describe('セーブ(T87)', () => {
  const movedBoard = (): BoardState =>
    moveMarker(movePart(solved2(), 'b1', 5, 8, { allowFixed: true }), 'OUT', p(11, 6), p(10, 6));

  it('動かした固定部品と markerMoves を往復で保つ', () => {
    const save = saveStageBoard(createInitialSave(), 2, movedBoard());
    const back = parseSave(JSON.parse(JSON.stringify(save)));
    const last = back?.stages[2]?.lastBoard;
    expect(last?.markerMoves).toEqual({ OUT: p(11, 6) });
    expect(last?.parts.find((q) => q.id === 'b1')).toMatchObject({ x: 5, y: 8, fixed: true });
  });

  it('markerMoves の形が不正なら項目ごと捨てる(盤面は読む)', () => {
    const save = saveStageBoard(createInitialSave(), 2, solved2());
    const raw = JSON.parse(JSON.stringify(save)) as { stages: Record<string, { lastBoard: Record<string, unknown> }> };
    for (const bad of [{ OUT: { x: 'a', y: 1 } }, [1, 2], { OUT: { x: 1.5, y: 2 } }, 3]) {
      raw.stages['2'].lastBoard.markerMoves = bad;
      const back = parseSave(raw);
      expect(back?.stages[2]?.lastBoard).toBeDefined();
      expect(back?.stages[2]?.lastBoard?.markerMoves).toBeUndefined();
    }
  });

  it('入り直すと動かした位置で復元する(withFixedParts は同じ id を重ねない)', () => {
    const store = createAppStore();
    gotoStage(store, 2);
    saveBoardNow(store, 2, movedBoard());
    gotoStage(store, 2);
    const present = store.getState().play?.history.present;
    expect(present?.parts.filter((q) => q.id === 'b1')).toHaveLength(1);
    expect(present?.parts.find((q) => q.id === 'b1')).toMatchObject({ x: 5, y: 8 });
    expect(present?.markerMoves).toEqual({ OUT: p(11, 6) });
  });

  it('動かせない固定部品・OUT が面の定義と違うセーブは、面の定義に戻す', () => {
    const stage = getStage(22);
    const def = stage.fixedParts.find((f) => f.id === 'b1');
    if (!def) throw new Error('b1 がない');
    const tampered: BoardState = {
      parts: stage.fixedParts.map((f) => (f.id === 'b1' ? { ...f, x: f.x - 2 } : f)),
      wires: [],
      markerMoves: { OUT: p(1, 1) },
    };
    const fixed = restoreFixtures(stage, tampered);
    expect(fixed.parts.find((q) => q.id === 'b1')).toMatchObject({ x: def.x, y: def.y, rot: def.rot });
    expect(fixed.markerMoves).toEqual({ OUT: p(1, 1) }); // 面 id 22 の OUT は動かせる
    const s8 = getStage(8);
    const label = s8.markers[0].label;
    expect(restoreFixtures(s8, { ...withStageFixtures(s8, EMPTY_BOARD), markerMoves: { [label]: p(1, 1) } }).markerMoves).toBeUndefined();
    const ok = withStageFixtures(stage2(), EMPTY_BOARD);
    expect(restoreFixtures(stage2(), ok)).toBe(ok);

    const store = createAppStore();
    gotoStage(store, 22);
    saveBoardNow(store, 22, tampered);
    gotoStage(store, 22);
    expect(store.getState().play?.history.present.parts.find((q) => q.id === 'b1')).toMatchObject({ x: def.x, y: def.y });
  });
});
