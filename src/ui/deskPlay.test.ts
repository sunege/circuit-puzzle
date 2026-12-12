import { describe, expect, it } from 'vitest';
import {
  BOARD_FLOW_MS,
  createDeskPlay,
  deskLine,
  deskView,
  ironLevel,
  nextChangeAt,
  plantFacesToNext,
  plantStage,
  pressDesk,
} from './deskPlay';
import type { DeskProgress } from './deskPlay';

const PROG: DeskProgress = { cleared: 30, total: 109 };
const press = (id: string, p: ReturnType<typeof createDeskPlay>, now: number, prog = PROG) => {
  const r = pressDesk(id, p, now, prog);
  if (!r) throw new Error(`${id} は動かない`);
  return r;
};

/** マグは最初から熱い(180 s 後に冷める予定がある)ので、ほかの飾りの予定だけ見るときは空にしておく。 */
const drainMug = (p: ReturnType<typeof createDeskPlay>): void => {
  for (let i = 0; i < 5; i++) press('desk-mug', p, 1);
};

describe('マグカップ', () => {
  it('5 回で空になり、6 回目で満ちる(おかわり)', () => {
    const p = createDeskPlay(0);
    expect(deskLine('desk-mug', p, 0, PROG)).toBe('あと 5 口');
    const events = [1, 2, 3, 4, 5].map((i) => press('desk-mug', p, i * 100).event);
    expect(events).toEqual(['mug-sip', 'mug-sip', 'mug-sip', 'mug-sip', 'mug-empty']);
    expect(deskLine('desk-mug', p, 600, PROG)).toBe('空っぽ');
    expect(deskView(p, 600, PROG).mug.level).toBe(0);
    const refill = press('desk-mug', p, 700);
    expect(refill).toEqual({ event: 'mug-refill', line: 'おかわり！' });
    expect(deskView(p, 700, PROG).mug.level).toBe(5);
  });
  it('1 口ごとに「あと n 口」', () => {
    const p = createDeskPlay(0);
    expect(press('desk-mug', p, 10).line).toBe('あと 4 口');
    expect(press('desk-mug', p, 20).line).toBe('あと 3 口');
  });
  it('満たして 179 s は熱く、180 s で冷める。空のときは冷めた扱いにしない', () => {
    const p = createDeskPlay(1000);
    expect(deskView(p, 1000 + 179_000, PROG).mug.hot).toBe(true);
    expect(deskView(p, 1000 + 180_000, PROG).mug.hot).toBe(false);
    expect(deskLine('desk-mug', p, 1000 + 180_000, PROG)).toBe('冷めています');
    expect(nextChangeAt(p, 1000)).toBe(181_000);
    // 空: 湯気もなく、「冷めています」とも言わない
    const e = createDeskPlay(0);
    for (let i = 0; i < 5; i++) press('desk-mug', e, 10 + i);
    expect(deskLine('desk-mug', e, 500_000, PROG)).toBe('空っぽ');
    expect(deskView(e, 500_000, PROG).mug.hot).toBe(false);
  });
  it('満たし直すと熱くなる', () => {
    const p = createDeskPlay(0);
    for (let i = 0; i < 5; i++) press('desk-mug', p, 100);
    press('desk-mug', p, 300_000);
    expect(deskView(p, 300_000 + 179_000, PROG).mug.hot).toBe(true);
    expect(deskView(p, 300_000 + 180_000, PROG).mug.hot).toBe(false);
  });
});

describe('観葉植物', () => {
  it('10 s 以内の 4 回目でしおれ、5 s で戻る', () => {
    const p = createDeskPlay(0);
    expect(press('desk-plant', p, 0).event).toBe('plant-water');
    expect(press('desk-plant', p, 3000).event).toBe('plant-water');
    expect(press('desk-plant', p, 6000).event).toBe('plant-water');
    const wilt = press('desk-plant', p, 9000);
    expect(wilt).toEqual({ event: 'plant-wilt', line: '水のやりすぎです' });
    expect(deskView(p, 9000 + 4999, PROG).plant.wilted).toBe(true);
    expect(deskView(p, 9000 + 5000, PROG).plant.wilted).toBe(false);
    expect(deskLine('desk-plant', p, 14_000, PROG)).toBe('次の葉まで あと 20 面');
    expect(nextChangeAt(p, 9000)).toBe(14_000);
  });
  it('しおれている間に押しても延びない・数えない', () => {
    const p = createDeskPlay(0);
    for (const t of [0, 1000, 2000, 3000]) press('desk-plant', p, t);
    expect(press('desk-plant', p, 4000).event).toBe('plant-wilted');
    expect(deskView(p, 8000, PROG).plant.wilted).toBe(false); // 3000 + 5000
    expect(press('desk-plant', p, 8000).event).toBe('plant-water');
  });
  it('9 s あけて押せばしおれない', () => {
    const p = createDeskPlay(0);
    drainMug(p);
    for (let i = 0; i < 10; i++) expect(press('desk-plant', p, i * 9000).event).toBe('plant-water');
    expect(nextChangeAt(p, 90_000)).toBeNull();
  });
  it('10 s ちょうどの 4 回目はしおれ、10 s を過ぎれば数えない', () => {
    const a = createDeskPlay(0);
    for (const t of [0, 3000, 6000]) press('desk-plant', a, t);
    expect(press('desk-plant', a, 10_000).event).toBe('plant-wilt');
    const b = createDeskPlay(0);
    for (const t of [0, 3000, 6000]) press('desk-plant', b, t);
    expect(press('desk-plant', b, 10_001).event).toBe('plant-water');
  });
  it('育つ段の境目(19/20・49/50・79/80・total−1/total)', () => {
    const total = 109;
    const stages = [0, 19, 20, 49, 50, 79, 80, 108, 109].map((c) => plantStage(c, total));
    expect(stages).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4]);
  });
  it('「あと n 面」と満開', () => {
    expect(plantFacesToNext(0, 109)).toBe(20);
    expect(plantFacesToNext(19, 109)).toBe(1);
    expect(plantFacesToNext(20, 109)).toBe(30);
    expect(plantFacesToNext(79, 109)).toBe(1);
    expect(plantFacesToNext(80, 109)).toBe(29);
    expect(plantFacesToNext(108, 109)).toBe(1);
    expect(plantFacesToNext(109, 109)).toBe(0);
    const p = createDeskPlay(0);
    expect(deskLine('desk-plant', p, 0, { cleared: 16, total: 109 })).toBe('次の葉まで あと 4 面');
    expect(deskLine('desk-plant', p, 0, { cleared: 109, total: 109 })).toBe('満開');
  });
  it('面が 80 に届かない数でも、花に向かう', () => {
    expect(plantStage(30, 40)).toBe(1);
    expect(plantFacesToNext(30, 40)).toBe(10);
    expect(plantStage(40, 40)).toBe(4);
  });
});

describe('はんだごて', () => {
  it('押すたびに 1 段上がり、3 で止まる(3 で押すと「ジュッ」)', () => {
    const p = createDeskPlay(0);
    expect(ironLevel(p, 0)).toBe(0);
    expect(deskLine('desk-iron', p, 0, PROG)).toBe('25 ℃');
    expect(press('desk-iron', p, 100)).toEqual({ event: 'iron-heat', line: '200 ℃' });
    expect(press('desk-iron', p, 200).line).toBe('280 ℃');
    expect(press('desk-iron', p, 300)).toEqual({ event: 'iron-heat', line: '350 ℃' });
    expect(press('desk-iron', p, 400)).toEqual({ event: 'iron-sizzle', line: '350 ℃' });
    expect(ironLevel(p, 400)).toBe(3);
  });
  it('4 s 押さないと 1 段ずつ下がる', () => {
    const p = createDeskPlay(0);
    for (const t of [0, 10, 20]) press('desk-iron', p, t); // 最後の押下は 20 ms
    expect(ironLevel(p, 20 + 3999)).toBe(3);
    expect(ironLevel(p, 20 + 4000)).toBe(2);
    expect(ironLevel(p, 20 + 8000)).toBe(1);
    expect(ironLevel(p, 20 + 12_000)).toBe(0);
    expect(ironLevel(p, 20 + 99_000)).toBe(0);
    expect(deskLine('desk-iron', p, 20 + 4000, PROG)).toBe('280 ℃');
  });
  it('冷めきるまで見直す時刻を返し、冷めたら返さない', () => {
    const p = createDeskPlay(0);
    drainMug(p);
    press('desk-iron', p, 0);
    expect(nextChangeAt(p, 0)).toBe(4000);
    expect(nextChangeAt(p, 4000)).toBeNull();
  });
  it('下がった段から押せば、その上へ', () => {
    const p = createDeskPlay(0);
    for (const t of [0, 1, 2]) press('desk-iron', p, t);
    expect(press('desk-iron', p, 4002).line).toBe('350 ℃'); // 2 → 3
    expect(ironLevel(p, 4002)).toBe(3);
  });
});

describe('ブレッドボード', () => {
  it('LED が 1 本ずつ増え、5 本目で流れ、そのあと押すと 0 本へ', () => {
    const p = createDeskPlay(0);
    expect(deskLine('desk-breadboard', p, 0, PROG)).toBe('LED 0 / 5');
    for (let i = 1; i <= 4; i++) expect(press('desk-breadboard', p, i * 100)).toEqual({ event: 'board-led', line: `LED ${i} / 5` });
    const flow = press('desk-breadboard', p, 1000);
    expect(flow).toEqual({ event: 'board-flow', line: 'LED 5 / 5' });
    expect(deskView(p, 1000 + BOARD_FLOW_MS - 1, PROG).board).toEqual({ leds: 5, flowing: true });
    expect(press('desk-breadboard', p, 1500).event).toBe('board-busy');
    expect(deskView(p, 1000 + BOARD_FLOW_MS, PROG).board).toEqual({ leds: 5, flowing: false });
    expect(press('desk-breadboard', p, 1000 + BOARD_FLOW_MS)).toEqual({ event: 'board-reset', line: 'LED 0 / 5' });
    expect(press('desk-breadboard', p, 4000).line).toBe('LED 1 / 5');
  });
});

describe('動かない飾り・タイマー', () => {
  it('まだ動かない飾りは null(今までどおりポップオーバーだけ)', () => {
    const p = createDeskPlay(0);
    for (const id of ['desk-tester', 'desk-tube', 'desk-scope', 'desk-trophy']) {
      expect(pressDesk(id, p, 0, PROG)).toBeNull();
      expect(deskLine(id, p, 0, PROG)).toBeNull();
    }
  });
  it('何も動いていなければ次の時刻はない(タイマーを回さない)', () => {
    const p = createDeskPlay(0);
    for (let i = 0; i < 5; i++) press('desk-mug', p, 10); // 空 = 冷めない
    expect(nextChangeAt(p, 20)).toBeNull();
  });
  it('いちばん早い時刻を返す', () => {
    const p = createDeskPlay(0);
    press('desk-iron', p, 1000); // 5000 に 1 段下がる(マグは 180000)
    expect(nextChangeAt(p, 1000)).toBe(5000);
  });
});
