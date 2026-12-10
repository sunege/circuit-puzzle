import { describe, expect, it } from 'vitest';
import type { Netlist } from '../../sim/types';
import { LIVE_CHUNK_FRAMES, LIVE_LEAD_FRAMES } from './liveEngine';
import { createLiveRunner } from './liveRunner';
import type { LiveFromWorker, LivePort } from './liveRunner';

const netlist: Netlist = {
  nodeCount: 3,
  elements: [
    { kind: 'keyboard', id: 'k', out: 1, gate: 2, com: 0, wave: 'square', amplitude: 5, hz: 1000, notes: [] },
    { kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 1000 },
  ],
};
const tap = { a: 1, b: 0, fullScaleV: 5 };

function setup() {
  const posted: { type: string; samples?: Float32Array }[] = [];
  const port: LivePort = { postMessage: (m) => posted.push(m as { type: string }), onmessage: null };
  const out: LiveFromWorker[] = [];
  const runner = createLiveRunner((m) => out.push(m));
  runner.handle({ type: 'start', netlist, tap, sampleRate: 48000, port });
  const pos = (played: number, underruns = 0): void => port.onmessage?.({ data: { type: 'pos', played, underruns } } as MessageEvent);
  const frames = (): number => posted.reduce((n, m) => n + (m.samples?.length ?? 0), 0);
  return { runner, port, posted, out, pos, frames };
}

describe('createLiveRunner', () => {
  it('始めに先読み(2048 フレーム)まで 256 ずつ送る', () => {
    const { frames, posted, runner } = setup();
    expect(frames()).toBe(LIVE_LEAD_FRAMES);
    expect(posted).toHaveLength(LIVE_LEAD_FRAMES / LIVE_CHUNK_FRAMES);
    expect(runner.lead()).toBe(LIVE_LEAD_FRAMES);
  });

  it('再生の知らせが来たぶんだけ続きを計算する(先読みを保つ)', () => {
    const { frames, pos, runner } = setup();
    pos(1024);
    expect(frames()).toBe(LIVE_LEAD_FRAMES + 1024);
    expect(runner.lead()).toBe(LIVE_LEAD_FRAMES);
    pos(1024); // 同じ知らせでは進めない
    expect(frames()).toBe(LIVE_LEAD_FRAMES + 1024);
  });

  it('休むと計算を止め、続けると先読みまで計算し直す。知らせは Worker から輪へ pause / resume', () => {
    const { frames, pos, runner, posted } = setup();
    runner.handle({ type: 'pause' });
    pos(1024);
    expect(frames()).toBe(LIVE_LEAD_FRAMES);
    runner.handle({ type: 'resume' });
    expect(frames()).toBe(LIVE_LEAD_FRAMES + 1024);
    expect(posted.map((m) => m.type).filter((t) => t !== 'audio')).toEqual(['pause', 'resume']);
  });

  it('追いつかなかった回数は status に載り、小さな波形も付く', () => {
    const { runner, pos } = setup();
    pos(512, 3);
    const s = runner.status();
    expect(s).toMatchObject({ type: 'status', underruns: 3 });
    expect(s?.type === 'status' && s.scope.length).toBeGreaterThan(0);
  });

  it('key と stop。stop のあとは何も送らず status は null', () => {
    const { runner, pos, frames } = setup();
    runner.handle({ type: 'key', id: 'k', hz: 440 });
    runner.handle({ type: 'stop' });
    pos(1024);
    expect(frames()).toBe(LIVE_LEAD_FRAMES);
    expect(runner.status()).toBeNull();
  });

  it('壊れたネットリストは error を返す', () => {
    const out: LiveFromWorker[] = [];
    const runner = createLiveRunner((m) => out.push(m));
    const port: LivePort = { postMessage: () => {}, onmessage: null };
    runner.handle({ type: 'start', netlist: { nodeCount: 1, elements: [{ kind: 'resistor', id: 'r', a: 1, b: 0, ohms: 1 }] }, tap, sampleRate: 48000, port });
    expect(out[0]?.type).toBe('error');
  });
});
