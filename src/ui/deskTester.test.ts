import { describe, expect, it } from 'vitest';
import {
  MUG_COOL_MS,
  MUG_SIPS,
  TUBE_WARM_MS,
  createDeskPlay,
  pressDesk,
} from './deskPlay';
import type { DeskPlay, DeskProgress } from './deskPlay';
import { TESTER_ID, cancelMeasuring, pressTester, testerReading } from './deskTester';

const prog: DeskProgress = { cleared: 10, total: 109 };
const read = (p: DeskPlay, id: string, now = 0, pr = prog) => testerReading(p, id, now, pr);
const press = (p: DeskPlay, id: string, now: number, times = 1): void => {
  for (let i = 0; i < times; i++) pressDesk(id, p, now, prog);
};

describe('テスターの読み', () => {
  it('マグは熱い・冷めた・空で変わる', () => {
    const p = createDeskPlay(0);
    expect(read(p, 'desk-mug')).toEqual({ value: '62.4 ℃', note: '飲みごろ' });
    expect(read(p, 'desk-mug', MUG_COOL_MS)).toEqual({ value: '24.8 ℃', note: '冷めています' });
    press(p, 'desk-mug', 0, MUG_SIPS);
    expect(read(p, 'desk-mug')).toEqual({ value: '0 mL', note: 'おかわりを' });
  });

  it('植物はふつう・しおれ・花で変わる', () => {
    const p = createDeskPlay(0);
    expect(read(p, 'desk-plant')).toEqual({ value: '2.2 MΩ', note: '…生きてる' });
    expect(read(p, 'desk-plant', 0, { cleared: 109, total: 109 })).toEqual({ value: '1.0 MΩ', note: '元気いっぱい' });
    press(p, 'desk-plant', 0, 4);
    expect(read(p, 'desk-plant')).toEqual({ value: 'OL', note: '水のやりすぎ' });
  });

  it('ごては冷めていれば 25 ℃、熱ければ段の温度', () => {
    const p = createDeskPlay(0);
    expect(read(p, 'desk-iron')).toEqual({ value: '25 ℃', note: '' });
    press(p, 'desk-iron', 0, 3);
    expect(read(p, 'desk-iron')).toEqual({ value: '350 ℃', note: 'さわらないで' });
  });

  it('ブレッドボードは LED の本数と電流', () => {
    const p = createDeskPlay(0);
    press(p, 'desk-breadboard', 0, 3);
    expect(read(p, 'desk-breadboard')).toEqual({ value: 'LED 3 本', note: '60 mA' });
  });

  it('真空管は灯っているときだけ 250 V', () => {
    const p = createDeskPlay(0);
    const off = { value: '0 V', note: 'まだ温まっていません' };
    expect(read(p, 'desk-tube')).toEqual(off);
    press(p, 'desk-tube', 0);
    expect(read(p, 'desk-tube', 100)).toEqual(off);
    expect(read(p, 'desk-tube', TUBE_WARM_MS)).toEqual({ value: '250 V', note: '高圧注意' });
  });

  it('オシロ・トロフィー・キットは決まった読み', () => {
    const p = createDeskPlay(0);
    expect(read(p, 'desk-scope')).toEqual({ value: '1.000 kHz', note: '校正信号です' });
    expect(read(p, 'desk-trophy')).toEqual({ value: '24 K', note: '本物です' });
    expect(read(p, 'desk-synth')).toEqual({ value: '440.0 Hz', note: 'ラの音' });
    expect(read(p, 'desk-tracer')).toEqual({ value: '???', note: '測る道具どうしで にらみ合い' });
    expect(read(p, 'desk-pen')).toEqual({ value: '∞', note: 'インクはなくなりません' });
    expect(read(p, TESTER_ID)).toBeNull();
  });
});

describe('測るモード', () => {
  it('テスターで入り、もう一度押すと抜ける', () => {
    const p = createDeskPlay(0);
    expect(pressTester(p, TESTER_ID, 0, prog)).toEqual({ kind: 'on' });
    expect(p.tester.measuring).toBe(true);
    expect(pressTester(p, TESTER_ID, 0, prog)).toEqual({ kind: 'self' });
    expect(p.tester.measuring).toBe(false);
  });

  it('1 回測ると抜ける。相手の状態は変わらない', () => {
    const p = createDeskPlay(0);
    pressTester(p, TESTER_ID, 0, prog);
    expect(pressTester(p, 'desk-mug', 0, prog)).toEqual({ kind: 'read', reading: { value: '62.4 ℃', note: '飲みごろ' } });
    expect(p.mug.left).toBe(MUG_SIPS);
    expect(p.tester.measuring).toBe(false);
    expect(pressTester(p, 'desk-mug', 0, prog)).toBeNull();
  });

  it('外を押すなどでやめられる', () => {
    const p = createDeskPlay(0);
    pressTester(p, TESTER_ID, 0, prog);
    cancelMeasuring(p);
    expect(pressTester(p, 'desk-mug', 0, prog)).toBeNull();
  });

  it('連鎖の途中はモードに入れない', () => {
    const p = createDeskPlay(0);
    pressDesk('desk-trophy', p, 0, { ...prog, full: true });
    expect(pressTester(p, TESTER_ID, 100, prog)).toBeNull();
    expect(p.tester.measuring).toBe(false);
  });
});
