import { describe, expect, it } from 'vitest';
import { addPart, EMPTY_BOARD } from '../board/model';
import type { BoardState } from '../board/model';
import {
  BLACK_KEY_W,
  LOW_MAX,
  LOW_MIN,
  NOTICE_NO_TAP,
  NOTICE_SLOW,
  createUnderrunMeter,
  holdToggle,
  keyLabel,
  keyLayout,
  keyToOctave,
  keyToOffset,
  knobsOf,
  liveNotice,
  scopePoints,
  shiftLow,
  whiteCount,
} from './livePanelModel';

describe('keyLayout', () => {
  it('C4〜C5 の 13 鍵は白鍵 8・黒鍵 5', () => {
    const cells = keyLayout(60, 13);
    expect(cells).toHaveLength(13);
    expect(cells.filter((c) => !c.black)).toHaveLength(8);
    expect(cells.filter((c) => c.black).map((c) => c.midi)).toEqual([61, 63, 66, 68, 70]);
    expect(whiteCount(cells)).toBe(8);
  });
  it('白鍵の x は等間隔で、黒鍵は白鍵の境目をまたぐ', () => {
    const cells = keyLayout(60, 13);
    const whites = cells.filter((c) => !c.black);
    expect(whites.map((c) => c.x)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(whites.every((c) => c.w === 1)).toBe(true);
    const cs = cells.find((c) => c.midi === 61);
    expect(cs?.x).toBeCloseTo(1 - BLACK_KEY_W / 2, 9);
    expect(cs?.w).toBeCloseTo(BLACK_KEY_W, 9);
  });
  it('C3〜C5 の 25 鍵は白鍵 15・黒鍵 10', () => {
    const cells = keyLayout(48, 25);
    expect(cells.filter((c) => !c.black)).toHaveLength(15);
    expect(cells.filter((c) => c.black)).toHaveLength(10);
  });
  it('ドだけ音名が付く', () => {
    expect(keyLabel(60)).toBe('C4');
    expect(keyLabel(48)).toBe('C3');
    expect(keyLabel(62)).toBe('');
  });
});

describe('パソコンのキー', () => {
  it('keyToOffset', () => {
    expect(keyToOffset('KeyA')).toBe(0);
    expect(keyToOffset('KeyW')).toBe(1);
    expect(keyToOffset('KeyK')).toBe(12);
    expect(keyToOffset('KeyQ')).toBeNull();
    expect(keyToOffset('KeyZ')).toBeNull();
  });
  it('Z・X はオクターブ', () => {
    expect(keyToOctave('KeyZ')).toBe(-1);
    expect(keyToOctave('KeyX')).toBe(1);
    expect(keyToOctave('KeyA')).toBeNull();
  });
});

describe('shiftLow', () => {
  it('C2〜C5 の範囲で止まる', () => {
    expect(shiftLow(60, -1)).toBe(48);
    expect(shiftLow(60, 1)).toBe(72);
    expect(shiftLow(72, 1)).toBe(LOW_MAX);
    expect(shiftLow(36, -1)).toBe(LOW_MIN);
    expect(shiftLow(48, -1)).toBe(36);
  });
});

describe('knobsOf', () => {
  it('可変抵抗・可変コンデンサを上から下・左から右の順に並べる。鍵盤・抵抗は入らない', () => {
    let b: BoardState = EMPTY_BOARD;
    b = addPart(b, { type: 'pot', x: 8, y: 6, value: 10000 });
    b = addPart(b, { type: 'resistor', x: 2, y: 2 });
    b = addPart(b, { type: 'keyboard', x: 2, y: 8 });
    b = addPart(b, { type: 'varcap', x: 2, y: 6, value: 1e-6, setting: 0.25 });
    b = addPart(b, { type: 'pot', x: 4, y: 2, value: 1000 });
    const knobs = knobsOf(b);
    expect(knobs.map((k) => k.type)).toEqual(['pot', 'varcap', 'pot']);
    expect(knobs.map((k) => k.label)).toEqual(['つまみ 1(1 kΩ)', 'つまみ 2(1 µF)', 'つまみ 3(10 kΩ)']);
    expect(knobs[1]?.setting).toBe(0.25);
    expect(knobs[0]?.setting).toBe(0.5);
  });
  it('つまみがなければ空', () => {
    expect(knobsOf(EMPTY_BOARD)).toEqual([]);
  });
});

describe('liveNotice', () => {
  it('音にする所がなければ置く案内', () => {
    expect(liveNotice({ tap: 'noTap', slow: false })).toBe(NOTICE_NO_TAP);
    expect(liveNotice({ tap: 'noTap', slow: true })).toBe(NOTICE_NO_TAP);
  });
  it('追いつかないとき', () => {
    expect(liveNotice({ tap: 'ok', slow: true })).toBe(NOTICE_SLOW);
    expect(liveNotice({ tap: 'ok', slow: false })).toBeNull();
  });
  it('盤に誤りがあるとき', () => {
    expect(liveNotice({ tap: 'invalid', slow: false })).toContain('誤り');
  });
});

describe('createUnderrunMeter', () => {
  it('直近 1 秒の途切れた回数を数える。3 回/秒で「追いつかない」', () => {
    const m = createUnderrunMeter();
    expect(m.push(0, 0)).toBe(0);
    expect(m.push(1, 100)).toBe(1);
    expect(m.push(3, 500)).toBe(3);
    expect(m.push(3, 1150)).toBe(2); // 100 ms の分が 1 秒より前になる
    expect(m.push(3, 2000)).toBe(0);
  });
  it('累計が減ったら(作り直し)数え直す', () => {
    const m = createUnderrunMeter();
    m.push(5, 0);
    expect(m.push(1, 100)).toBe(1);
  });
});

describe('scopePoints', () => {
  it('±1 を上下の端近くに、空は中央の線', () => {
    const pts = scopePoints([0, 1, -1], 100, 48).split(' ');
    expect(pts).toEqual(['0.0,24.0', '50.0,2.0', '100.0,46.0']);
    expect(scopePoints([], 100, 48)).toBe('0,24 100,24');
  });
});

describe('holdToggle', () => {
  it('なにも押さえていなければ押さえる・同じ鍵は離す・違う鍵へは移る', () => {
    expect(holdToggle(null, 60)).toBe(60);
    expect(holdToggle(60, 60)).toBeNull();
    expect(holdToggle(60, 64)).toBe(64);
  });
});
