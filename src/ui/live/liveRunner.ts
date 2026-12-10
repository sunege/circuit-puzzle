// Worker の中身(T284): 先読みが LIVE_LEAD_FRAMES になるまで LIVE_CHUNK_FRAMES ずつ計算して、AudioWorklet へ MessagePort で送る。
// Worker 本体(liveWorker.ts)は postMessage をこれにつなぐだけ。DOM・Worker に触れないので vitest で試せる。
import { LIVE_CHUNK_FRAMES, LIVE_LEAD_FRAMES, createLiveEngine } from './liveEngine';
import type { LiveEngine, LiveTap } from './liveEngine';
import type { Netlist } from '../../sim/types';

/** MessagePort の最小の形(テストでは偽物を渡す) */
export interface LivePort {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent) => void) | null;
  close?(): void;
}

/** 画面 → Worker */
export type LiveToWorker =
  | { type: 'start'; netlist: Netlist; tap: LiveTap; sampleRate: number; port: LivePort }
  | { type: 'update'; netlist: Netlist; tap: LiveTap }
  | { type: 'key'; id: string; hz: number | null }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'stop' };

/** Worker → 画面 */
export type LiveFromWorker = { type: 'status'; underruns: number; scope: Float32Array } | { type: 'error'; message: string };

export interface LiveRunner {
  handle(msg: LiveToWorker): void;
  /** 50 ms ごとに送る知らせ。始まっていなければ null */
  status(): LiveFromWorker | null;
  /** 今の先読み [フレーム](テスト用) */
  lead(): number;
}

export function createLiveRunner(post: (msg: LiveFromWorker) => void): LiveRunner {
  let engine: LiveEngine | null = null;
  let port: LivePort | null = null;
  let produced = 0;
  let played = 0;
  let paused = false;

  const pump = (): void => {
    if (!engine || !port || paused) return;
    try {
      while (produced - played < LIVE_LEAD_FRAMES) {
        const samples = engine.render(LIVE_CHUNK_FRAMES);
        produced += LIVE_CHUNK_FRAMES;
        port.postMessage({ type: 'audio', samples }, [samples.buffer]);
      }
    } catch (e) {
      post({ type: 'error', message: e instanceof Error ? e.message : String(e) });
      paused = true;
    }
  };

  const stop = (): void => {
    if (port) port.onmessage = null;
    port?.close?.();
    engine = null;
    port = null;
  };

  return {
    handle(msg) {
      switch (msg.type) {
        case 'start': {
          stop();
          try {
            engine = createLiveEngine({ netlist: msg.netlist, tap: msg.tap, sampleRate: msg.sampleRate });
          } catch (e) {
            post({ type: 'error', message: e instanceof Error ? e.message : String(e) });
            return;
          }
          produced = 0;
          played = 0;
          paused = false;
          port = msg.port;
          port.onmessage = (e) => {
            const d = e.data as { type?: string; played?: number; underruns?: number } | null;
            if (d?.type !== 'pos' || !engine) return;
            if (typeof d.played === 'number') played = d.played;
            if (typeof d.underruns === 'number') engine.underruns = d.underruns;
            pump();
          };
          pump();
          return;
        }
        case 'update':
          try {
            engine?.update(msg.netlist, msg.tap);
          } catch (e) {
            post({ type: 'error', message: e instanceof Error ? e.message : String(e) });
          }
          return;
        case 'key':
          engine?.key(msg.id, msg.hz);
          return;
        case 'pause':
          paused = true;
          port?.postMessage({ type: 'pause' });
          return;
        case 'resume':
          if (!paused) return;
          paused = false;
          port?.postMessage({ type: 'resume' });
          pump();
          return;
        case 'stop':
          stop();
          return;
      }
    },
    status: () => (engine ? { type: 'status', underruns: engine.underruns, scope: engine.scope() } : null),
    lead: () => produced - played,
  };
}
