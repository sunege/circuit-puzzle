// その場で鳴らす計算の Worker(T284)。薄い入れ物で、中身は liveRunner.ts。画面のスレッドの描画で音が途切れないようにする。
import { createLiveRunner } from './liveRunner';
import type { LiveToWorker } from './liveRunner';

/** 画面へ scope を送る間隔 [ms] */
const STATUS_MS = 50;

const scope = self as unknown as {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent<LiveToWorker>) => void) | null;
};

const runner = createLiveRunner((msg) => scope.postMessage(msg));
scope.onmessage = (e) => runner.handle(e.data);
setInterval(() => {
  const s = runner.status();
  if (s) scope.postMessage(s);
}, STATUS_MS);
