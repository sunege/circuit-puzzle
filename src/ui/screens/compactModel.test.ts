import { describe, expect, it } from 'vitest';
import { BAND_PX, PLAY_ROW_PX, bandGraphSize, nextGraphBig, playGraphPx } from './compactModel';
import type { GraphSizeEvent } from './compactModel';

const run = (events: GraphSizeEvent[], start = false): boolean => events.reduce((big, e) => nextGraphBig(big, e), start);

describe('nextGraphBig', () => {
  it('全画面で大きくなり、✕ で帯に戻る', () => {
    expect(run(['open'])).toBe(true);
    expect(run(['open', 'open'])).toBe(true);
    expect(run(['open', 'close'])).toBe(false);
  });

  it('▴ と ▾ で入れ替わる', () => {
    expect(run(['toggle'])).toBe(true);
    expect(run(['toggle', 'toggle'])).toBe(false);
    expect(run(['open', 'toggle'])).toBe(false);
  });

  it('盤の編集・トレイで帯に戻り、帯のときは帯のまま', () => {
    for (const e of ['edit', 'tray'] as const) {
      expect(run(['toggle', e])).toBe(false);
      expect(run([e])).toBe(false);
    }
  });

  it('全画面の間は帯に戻さない', () => {
    for (const e of ['toggle', 'close', 'edit', 'tray', 'open'] as const) expect(nextGraphBig(true, e, true)).toBe(true);
  });
});

describe('playGraphPx', () => {
  it('再生の行とグラフの高さの和が、編集中の帯とトレイの和と同じ(盤の大きさが変わらない)', () => {
    for (const tray of [74, 86, 122]) expect(playGraphPx(tray, false) + PLAY_ROW_PX).toBe(BAND_PX + tray);
  });

  it('トレイがなくても帯より低くしない', () => {
    expect(playGraphPx(0, false)).toBe(BAND_PX);
    expect(playGraphPx(0, true)).toBe(BAND_PX);
  });

  it('論理の面はチャートのぶん高い', () => {
    expect(playGraphPx(74, true)).toBe(110);
  });
});

describe('bandGraphSize', () => {
  it('描き直した枠の中が帯に収まる(凡例が 1 行でも 2 行でも)', () => {
    for (const [top, below] of [[24, 18], [38, 18], [52, 30]] as const) {
      const { height, shift } = bandGraphSize(64, 110, top, 110 - below);
      expect(top - shift).toBe(3); // 枠の上端は帯の上から 3 px
      expect(height - below - shift).toBe(61); // 下端は帯の下から 3 px
    }
  });

  it('描き直したあとの寸法を入れても変わらない(行き来しない)', () => {
    const a = bandGraphSize(64, 190, 38, 172);
    expect(bandGraphSize(64, a.height, 38, a.height - 18)).toEqual(a);
  });
});
