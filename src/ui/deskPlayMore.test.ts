import { describe, expect, it } from 'vitest';
import { CHAIN_MS, CHAIN_ORDER, CHAIN_STEP_MS } from './deskChain';
import { lissajousPath } from './deskIcons';
import { DESK_GOODS } from './deskModel';
import {
  MUG_COOL_MS,
  chainSchedule,
  chaining,
  createDeskPlay,
  deskLine,
  deskView,
  nextChangeAt,
  pressDesk,
  scopeRatio,
  tubePhase,
} from './deskPlay';
import type { DeskPlay, DeskProgress } from './deskPlay';

const PROG: DeskProgress = { cleared: 87, total: 109, stars: 250, full: false };
const FULL: DeskProgress = { ...PROG, full: true };

const press = (id: string, p: DeskPlay, now: number, prog = PROG) => {
  const r = pressDesk(id, p, now, prog);
  if (!r) throw new Error(`${id} は動かない`);
  return r;
};

describe('真空管', () => {
  it('2.5 s 温め → 8 s 点灯 → 消える', () => {
    const p = createDeskPlay(0);
    expect(press('desk-tube', p, 0)).toEqual({ event: 'tube-on', line: '温めています' });
    expect(tubePhase(p, 2499)).toBe('warm');
    expect(tubePhase(p, 2500)).toBe('lit');
    expect(deskLine('desk-tube', p, 2500, PROG)).toBe('点灯中');
    expect(tubePhase(p, 10_499)).toBe('lit');
    expect(tubePhase(p, 10_500)).toBe('off');
    expect(deskLine('desk-tube', p, 10_500, PROG)).toBe('冷めています');
    expect(press('desk-tube', p, 11_000).event).toBe('tube-on');
  });
  it('温めている間に押しても何も変わらない', () => {
    const p = createDeskPlay(0);
    press('desk-tube', p, 0);
    for (const t of [100, 200, 300]) expect(press('desk-tube', p, t).event).toBe('tube-warming');
    expect(tubePhase(p, 2500)).toBe('lit');
    expect(nextChangeAt(p, 1000)).toBe(2500);
  });
  it('点灯中の 1.5 s 以内の 3 回でひずみ(1 s)', () => {
    const p = createDeskPlay(0);
    press('desk-tube', p, 0);
    expect(press('desk-tube', p, 3000).event).toBe('tube-tap');
    expect(press('desk-tube', p, 3700).event).toBe('tube-tap');
    expect(press('desk-tube', p, 4500).event).toBe('tube-distort');
    expect(deskView(p, 5499, PROG).tube).toEqual({ phase: 'lit', distort: true });
    expect(nextChangeAt(p, 4500)).toBe(5500);
    expect(deskView(p, 5500, PROG).tube.distort).toBe(false);
  });
  it('3 回目が 1.6 s あくとならない', () => {
    const p = createDeskPlay(0);
    press('desk-tube', p, 0);
    for (const t of [3000, 3800]) press('desk-tube', p, t);
    expect(press('desk-tube', p, 4600).event).toBe('tube-tap');
  });
});

describe('オシロスコープ', () => {
  it('押すたびに 1:1 → 1:2 → 2:3 → 3:4 と進み、4 回で 1 周。4 s だけ回る', () => {
    const p = createDeskPlay(0);
    const ratios = [0, 1, 2, 3, 4].map((i) => {
      press('desk-scope', p, i * 100);
      return scopeRatio(p).join(':');
    });
    expect(ratios).toEqual(['1:1', '1:2', '2:3', '3:4', '1:1']);
    expect(deskView(p, 400 + 3999, PROG).scope.spinning).toBe(true);
    expect(deskView(p, 400 + 4000, PROG).scope.spinning).toBe(false);
  });
  it('様子の行は最長ラリー(なければ —)', () => {
    const p = createDeskPlay(0);
    expect(press('desk-scope', p, 0).line).toBe('最長ラリー —');
    expect(deskLine('desk-scope', p, 0, { ...PROG, tennisBest: 12 })).toBe('最長ラリー 12');
  });
  it('リサジューは画面の中に収まる', () => {
    const nums = lissajousPath(3, 4, 1).match(/-?[\d.]+/g)!.map(Number);
    for (let i = 0; i < nums.length; i += 2) {
      expect(nums[i]).toBeGreaterThanOrEqual(6);
      expect(nums[i]).toBeLessThanOrEqual(27);
      expect(nums[i + 1]).toBeGreaterThanOrEqual(10);
      expect(nums[i + 1]).toBeLessThanOrEqual(28);
    }
  });
});

describe('金のトロフィーと連鎖', () => {
  it('7 つではふつうのキラッ。様子の行はクリア数と星', () => {
    const p = createDeskPlay(0);
    expect(press('desk-trophy', p, 0)).toEqual({ event: 'trophy-shine', line: 'クリア 87 / 109・★ 250' });
    expect(chaining(p, 0)).toBe(false);
    expect(chainSchedule(p, 0)).toEqual([]);
  });
  it('8 つそろうと連鎖。順は GOODS の順で 0.35 s ずつ', () => {
    const p = createDeskPlay(0);
    expect(press('desk-trophy', p, 1000, FULL).event).toBe('chain-start');
    const steps = chainSchedule(p, 1000);
    expect(steps.map((s) => s.id)).toEqual(DESK_GOODS.map((g) => g.id));
    expect(steps.map((s) => s.at - 1000)).toEqual(CHAIN_ORDER.map((_, i) => i * CHAIN_STEP_MS));
    expect(CHAIN_STEP_MS).toBe(350);
    expect(CHAIN_MS).toBe(7 * 350 + 1500);
    expect(nextChangeAt(p, 1000)).toBe(1000 + CHAIN_MS);
  });
  it('連鎖の間の押下は無視する', () => {
    const p = createDeskPlay(0);
    press('desk-trophy', p, 0, FULL);
    for (const id of DESK_GOODS.map((g) => g.id)) expect(press(id, p, 100, FULL).event).toBe('chain-busy');
    expect(deskView(p, CHAIN_MS, FULL)).toMatchObject({ mug: { level: 5 }, board: { leds: 0 }, tube: { phase: 'off' } });
    expect(press('desk-mug', p, CHAIN_MS, FULL).event).toBe('mug-sip');
  });
  it('終わると様子が元に戻る(マグは満ちて熱い・しおれていない・ごて段 0・LED 0・真空管は消えている)', () => {
    const p = createDeskPlay(0);
    for (let i = 0; i < 5; i++) press('desk-mug', p, 10);
    for (const t of [20, 30, 40, 50]) press('desk-plant', p, t);
    press('desk-iron', p, 60);
    press('desk-breadboard', p, 70);
    press('desk-tube', p, 80);
    press('desk-scope', p, 90);
    press('desk-trophy', p, 100, FULL);
    const end = 100 + CHAIN_MS;
    expect(chaining(p, end)).toBe(false);
    expect(deskView(p, end, FULL)).toMatchObject({
      mug: { level: 5, hot: true },
      plant: { wilted: false },
      iron: { level: 0 },
      board: { leds: 0, flowing: false },
      tube: { phase: 'off', distort: false },
      scope: { spinning: false },
    });
    expect(nextChangeAt(p, end)).toBe(end + MUG_COOL_MS);
  });
});
