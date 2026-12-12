import { describe, expect, it } from 'vitest';
import { createDeskPlay, deskView } from './deskPlay';
import type { DeskEvent } from './deskPlay';
import { CHAIN_ORDER } from './deskChain';
import { DESK_GAIN, chainSound, createDeskSound, soundForEvent } from './deskSound';

const view = (leds = 0) => {
  const p = createDeskPlay(0);
  p.board.leds = leds;
  return deskView(p, 0, { cleared: 0, total: 109 });
};

describe('soundForEvent', () => {
  it('押した結果から音を決める', () => {
    expect(soundForEvent('mug-sip', view())?.name).toBe('sip');
    expect(soundForEvent('mug-empty', view())?.name).toBe('sip');
    expect(soundForEvent('mug-refill', view())?.name).toBe('pour');
    expect(soundForEvent('plant-water', view())?.name).toBe('water');
    expect(soundForEvent('iron-sizzle', view())).toEqual({ name: 'sizzle', arg: 1 });
    expect(soundForEvent('iron-heat', view())?.arg).toBeLessThan(1);
  });
  it('LED は本数を渡す(本数で高くなる)。鳴らさないものは null', () => {
    expect(soundForEvent('board-led', view(3))).toEqual({ name: 'led', arg: 3 });
    const silent: DeskEvent[] = ['plant-wilted', 'board-busy', 'board-reset', 'tube-warming', 'tube-tap', 'chain-start', 'chain-busy'];
    for (const e of silent) expect(soundForEvent(e, view())).toBeNull();
  });
  it('真空管はブーン(温め + 点灯の秒数)・ひずみの和音、オシロはピッ、トロフィーはチリン', () => {
    expect(soundForEvent('tube-on', view())).toEqual({ name: 'hum', arg: 10.5 });
    expect(soundForEvent('tube-distort', view())?.name).toBe('crunch');
    expect(soundForEvent('scope-spin', view())?.name).toBe('beep');
    expect(soundForEvent('trophy-shine', view())?.name).toBe('chime');
  });
  it('連鎖は 8 つの飾りのどれにも音がある', () => {
    for (const id of CHAIN_ORDER) expect(chainSound(id)).not.toBeNull();
  });
});

describe('createDeskSound', () => {
  it('AudioContext がなくても(テスト・古い環境)鳴らして壊れない。閉じても壊れない', () => {
    const sound = createDeskSound();
    expect(() => sound.play('sip')).not.toThrow();
    sound.setMuted(true);
    expect(() => sound.play('led', 2)).not.toThrow();
    expect(() => sound.close()).not.toThrow();
  });
  it('音量は控えめ(0.15)', () => {
    expect(DESK_GAIN).toBeCloseTo(0.15, 5);
  });
});
