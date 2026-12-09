import { describe, expect, it } from 'vitest';
import { voiceTime } from './labVoice';

describe('voiceTime(T270)', () => {
  it('1 回だけ鳴らす 0.6 s の音は、終わりで止める', () => {
    expect(voiceTime(0.3, 0.6, false)).toBeCloseTo(0.3, 12);
    expect(voiceTime(0.7, 0.6, false)).toBeCloseTo(0.6, 12);
  });
  it('くり返す 0.02 s の音は、観測時間で割った余り', () => {
    expect(voiceTime(0.05, 0.02, true)).toBeCloseTo(0.01, 12);
  });
});
