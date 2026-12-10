// その場で鳴らす仕組みの画面側(T284): AudioContext・AudioWorklet・Worker をつなぎ、鍵・盤の変更・音量を渡す。
// 計算は Worker(liveWorker.ts)、鳴らすのは AudioWorklet(liveWorklet.ts)で、2 つは MessageChannel で直接つなぐ。
import type { BoardState } from '../../board/model';
import type { StageDef } from '../../stages/types';
import { buildLive } from './liveBuild';
import { LIVE_LEAD_FRAMES } from './liveEngine';
import type { LiveFromWorker, LiveToWorker } from './liveRunner';
import { LIVE_WORKLET_NAME, LIVE_WORKLET_SOURCE } from './liveWorklet';

export interface LiveStatus {
  /** 計算が先読みに追いつかなかった回数 */
  underruns: number;
  /** 直近 20 ms の出力(±1) */
  scope: Float32Array;
}

/** 始めた結果。'noTap' = スピーカーも測定点 1 もない、'invalid' = 盤に誤りがある、error = 音を出せなかった理由 */
export type LiveStart = 'ok' | 'noTap' | 'invalid' | { error: string };

export interface LivePlayer {
  /** 鳴らし始める。ブラウザの決まりで、最初の操作(クリック・タッチ・キー)の中で呼ぶ。盤はこの時点のものを計算する */
  start(board: BoardState, stage: StageDef): Promise<LiveStart>;
  /** 盤が変わったとき。値だけなら状態を保って続け、形が変わったら最初から計算し直す。音にする所がなくなったら黙る */
  update(board: BoardState): void;
  /** 鍵を押す(hz)・離す(null)。始まる前に呼んだぶんは始まったときに効く */
  key(id: string, hz: number | null): void;
  /** 音量(0〜1) */
  setVolume(v: number): void;
  /** 計算を休む・続ける(AudioContext は閉じない) */
  pause(): void;
  resume(): void;
  /** 止めて、Worker と AudioContext を閉じる */
  stop(): void;
  /** 始まっているか */
  running(): boolean;
  onStatus(cb: ((s: LiveStatus) => void) | null): void;
  /** 鍵を押してから鳴るまでの遅れの内訳 [ms]。始まっていなければ null */
  latency(): { base: number; output: number; lead: number } | null;
}

export const LIVE_DEFAULT_VOLUME = 0.3;

export function createLivePlayer(): LivePlayer {
  let ctx: AudioContext | null = null;
  let gain: GainNode | null = null;
  let node: AudioWorkletNode | null = null;
  let worker: Worker | null = null;
  let stage: StageDef | null = null;
  let volume = LIVE_DEFAULT_VOLUME;
  let paused = false;
  let boardOk = true;
  let token = 0; // start のたびに増やす。止めた・やり直したら古い start は何もしない
  let statusCb: ((s: LiveStatus) => void) | null = null;
  const keys = new Map<string, number | null>(); // 始める前・Worker が起きる前の鍵

  const send = (msg: LiveToWorker, transfer: Transferable[] = []): void => worker?.postMessage(msg, transfer);
  /** 休みの手動・盤の都合のどちらかなら黙る */
  let silent = false;
  const syncRun = (): void => {
    const want = paused || !boardOk;
    if (want === silent) return;
    silent = want;
    send({ type: want ? 'pause' : 'resume' });
  };
  const teardown = (): void => {
    token++;
    send({ type: 'stop' });
    worker?.terminate();
    worker = null;
    try {
      node?.port.close();
      node?.disconnect();
    } catch {
      /* すでに切れている */
    }
    node = null;
    gain = null;
    void ctx?.close().catch(() => {});
    ctx = null;
    silent = false;
  };

  return {
    async start(board, st) {
      teardown();
      const mine = token;
      const built = buildLive(board, st);
      if (typeof built === 'string') return built;
      let context: AudioContext;
      try {
        context = new AudioContext(); // 最初の操作の中で作る(await の前)
      } catch (e) {
        return { error: e instanceof Error ? e.message : '音を出せません' };
      }
      ctx = context;
      stage = st;
      paused = false;
      boardOk = true;
      let url = '';
      try {
        url = URL.createObjectURL(new Blob([LIVE_WORKLET_SOURCE], { type: 'text/javascript' }));
        await context.audioWorklet.addModule(url);
        if (mine !== token) return { error: '止められました' };
        const out = new AudioWorkletNode(context, LIVE_WORKLET_NAME, { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] });
        const g = context.createGain();
        g.gain.value = volume;
        out.connect(g).connect(context.destination);
        const channel = new MessageChannel();
        out.port.postMessage({ type: 'connect', port: channel.port1 }, [channel.port1]);
        const w = new Worker(new URL('./liveWorker.ts', import.meta.url), { type: 'module' });
        w.onmessage = (e: MessageEvent<LiveFromWorker>) => {
          if (e.data.type === 'status') statusCb?.({ underruns: e.data.underruns, scope: e.data.scope });
        };
        node = out;
        gain = g;
        worker = w;
        send({ type: 'start', netlist: built.netlist, tap: built.tap, sampleRate: context.sampleRate, port: channel.port2 }, [channel.port2]);
        for (const [id, hz] of keys) if (hz !== null) send({ type: 'key', id, hz });
        await context.resume();
        return 'ok';
      } catch (e) {
        if (mine === token) teardown();
        return { error: e instanceof Error ? e.message : '音を出せません' };
      } finally {
        if (url) URL.revokeObjectURL(url);
      }
    },
    update(board) {
      if (!worker || !stage) return;
      const built = buildLive(board, stage);
      boardOk = typeof built !== 'string';
      if (typeof built !== 'string') send({ type: 'update', netlist: built.netlist, tap: built.tap });
      syncRun();
    },
    key(id, hz) {
      keys.set(id, hz);
      send({ type: 'key', id, hz });
    },
    setVolume(v) {
      volume = Math.min(1, Math.max(0, v));
      if (gain) gain.gain.value = volume;
    },
    pause() {
      paused = true;
      syncRun();
    },
    resume() {
      paused = false;
      syncRun();
      void ctx?.resume();
    },
    stop() {
      teardown();
      keys.clear();
    },
    running: () => worker !== null,
    onStatus(cb) {
      statusCb = cb;
    },
    latency() {
      if (!ctx) return null;
      return { base: (ctx.baseLatency ?? 0) * 1000, output: (ctx.outputLatency ?? 0) * 1000, lead: (LIVE_LEAD_FRAMES / ctx.sampleRate) * 1000 };
    },
  };
}
