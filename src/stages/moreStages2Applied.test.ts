// 面 id 140〜145(ステージ 94・100・102・113・128・139)(T366): 想定解と、通らない・通る組み方。
// 誤差は管理者が本物の evaluateBoard で確かめた値(docs/spec/3.72-more-stages-2.md の「誤差」)。
import { describe, expect, it } from 'vitest';
import { evaluateBoard } from './evaluate';
import { getStage } from './index';
import { check, errorOf, expectReference, variant, wave } from './moreStagesFixture';

describe('面 id 140(ステージ 94)ショートしても壊れない', () => {
  const st = getStage(140);
  it('想定解', () => expectReference(st));
  it('OUT は 0.5 秒(ショート中)に約 0.69 V、0.2・0.9 秒に約 4.0 V', () => {
    const out = wave(evaluateBoard(st, variant(st)), '16,3');
    const dt = st.dtS ?? 1e-3;
    expect(out[Math.round(0.5 / dt)]).toBeCloseTo(0.69, 1);
    expect(out[Math.round(0.2 / dt)]).toBeCloseTo(4.0, 1);
    expect(out[Math.round(0.9 / dt)]).toBeCloseTo(4.0, 1);
  });
  it('通らない組み方', () => {
    check(st, { drop: ['p2'] }, 0.2661, false); // 見張りの NPN なし(10 Ω だけ)
    check(st, { drop: ['p2'], set: { p1: { value: 22 } } }, 0.1456, false); // 22 Ω だけ
    check(st, { drop: ['p2'], set: { p1: { value: 47 } } }, 0.2357, false); // 47 Ω だけ
    check(st, { set: { p1: { value: 22 } } }, 0.1226, false);
    check(st, { drop: ['p1'], w: ['10,3 12,3'] }, 0.626, false); // E と OUT を直結(10 Ω が焼ける)
  });
});

describe('面 id 141(ステージ 100)スピーカーを両側から押す', () => {
  const st = getStage(141);
  it('想定解', () => expectReference(st));
  it('トランジスタなしは波形では合格でもオペアンプが焼けて不合格', () => {
    const ev = evaluateBoard(st, variant(st, { drop: ['p4', 'p5'], w: ['18,8 20,8'] }));
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.error).toBeCloseTo(0, 2);
    // 波は合うが、焼けたら不合格(measure.ts が判定の合格と焼けなしの両方を見る)
    expect(ev.judge?.passed).toBe(true);
    expect(ev.burned.length).toBeGreaterThan(0);
  });
});

describe('面 id 142(ステージ 102)スイッチで鳴らす', () => {
  const st = getStage(142);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    check(st, { drop: ['p5'] }, 0.1862, false); // コンデンサなし
    check(st, { set: { p5: { value: 1e-6 } } }, 0.1411, false);
    check(st, { set: { p5: { value: 1e-4 } } }, 0.5678, false);
    check(st, { set: { p4: { value: 0.01 } } }, 0.2624, false);
  });
  it('コイルを配線にするとショート', () => {
    const ev = evaluateBoard(st, variant(st, { drop: ['p4'], w: ['15,7 17,7'] }));
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.error).toBeCloseTo(1.5691, 2);
    expect(ev.judge?.passed).toBe(false);
    expect(ev.sim?.short).not.toBeNull();
  });
  it('トランジスタなしはオペアンプが焼けて不合格', () => {
    const ev = evaluateBoard(st, variant(st, { drop: ['p2', 'p3'], w: ['11,7 13,7'] }));
    expect(ev.issues).toEqual([]);
    expect(ev.judge?.error).toBeCloseTo(0.0665, 2);
    expect(ev.burned.length).toBeGreaterThan(0);
    expect(ev.judge?.passed).not.toBe(true);
  });
});

describe('面 id 143(ステージ 113)三角の角を丸くする', () => {
  const st = getStage(143);
  it('想定解', () => expectReference(st));
  it('ダイオード 1 個だけは誤差 0.0795〜0.0800', () => {
    for (const id of ['p3', 'p4']) {
      const e = errorOf(st, { drop: [id] });
      expect(e).toBeGreaterThan(0.0794);
      expect(e).toBeLessThan(0.0801);
    }
  });
  it('通らない組み方', () => {
    check(st, { drop: ['p3'], w: ['7,6 7,8'] }, 0.1153, false); // ダイオードを配線に
    check(st, { drop: ['p2'], w: ['8,3 8,5'] }, 0.1127, false); // 枝の抵抗を配線に
  });
  it('2 本とも 4.7 kΩ・2 本とも 22 kΩ でも合格(比が同じ)', () => {
    for (const value of [4700, 22000]) {
      const ev = check(st, { set: { p1: { value }, p2: { value } } }, 0, true);
      expect(ev.judge?.error ?? 1).toBeLessThan(1e-3);
    }
  });
});

describe('面 id 144(ステージ 128)1 オクターブ上', () => {
  const st = getStage(144);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    check(st, { drop: ['p8'] }, 0.5259, false); // トーンの C なし
    check(st, { set: { p8: { value: 1e-7 } } }, 0.4078, false);
  });
});

describe('面 id 145(ステージ 139)コイルなしでマイナスを作る', () => {
  const st = getStage(145);
  it('想定解', () => expectReference(st));
  it('通らない組み方', () => {
    check(st, { set: { p1: { value: 1e-6 } } }, 0.6001, false);
    check(st, { set: { p1: { value: 1e-4 } } }, 0.1075, false);
    check(st, { set: { p4: { value: 1e-6 } } }, 0.2598, false);
    check(st, { set: { p4: { value: 1e-5 } } }, 0.1747, false);
    check(st, { set: { p1: { value: 1e-4 }, p4: { value: 1e-5 } } }, 0.1751, false); // 2 つを入れかえ
    check(st, { drop: ['p3'] }, 0.922, false); // 出力側のダイオードなし
  });
});
