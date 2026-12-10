// AudioWorklet の中身(T284): 輪のバッファの再生だけ。シミュレータは読み込まない。文字列にして Blob の URL から addModule する。
// Worker とは MessagePort で直接つなぐ(画面のスレッドを通さない)。
//   Worker → ここ: { type: 'audio', samples: Float32Array }(続きのサンプル)・{ type: 'pause' }・{ type: 'resume' }
//   ここ → Worker: { type: 'pos', played, underruns }(LIVE_REPORT_FRAMES = 1024 フレームごと)
// 'pos' の played は輪から取り出したフレームの合計。空で鳴らした 128 フレームの組は underruns に数える(再生を始める前・休み中は数えない)。

import { LIVE_REPORT_FRAMES } from './liveEngine';

export const LIVE_WORKLET_NAME = 'live-ring-player';
/** 輪のバッファの長さ [フレーム]。先読み 2048 + 1 回分 256 に十分な余裕 */
const RING_FRAMES = 8192;
/** 再生を始めるのに、先に溜めておくフレーム数(始めの 1 回目で足りなくならないように) */
const PREBUFFER_FRAMES = 1024;

export const LIVE_WORKLET_SOURCE = `
const RING = ${RING_FRAMES};
const PREBUFFER = ${PREBUFFER_FRAMES};
const REPORT = ${LIVE_REPORT_FRAMES};
class LiveRingPlayer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ring = new Float32Array(RING);
    this.read = 0;
    this.write = 0;
    this.played = 0;
    this.sinceReport = 0;
    this.underruns = 0;
    this.primed = false;
    this.active = true;
    this.link = null;
    this.port.onmessage = (e) => {
      if (e.data && e.data.type === 'connect') {
        this.link = e.data.port;
        this.link.onmessage = (m) => this.onLink(m.data);
      }
    };
  }
  onLink(msg) {
    if (msg.type === 'audio') {
      const s = msg.samples;
      for (let i = 0; i < s.length; i++) {
        this.ring[this.write % RING] = s[i];
        this.write++;
      }
      if (this.write - this.read > RING) this.read = this.write - RING;
    } else if (msg.type === 'pause') {
      this.active = false;
    } else if (msg.type === 'resume') {
      this.active = true;
      this.primed = false;
    }
  }
  process(inputs, outputs) {
    const out = outputs[0][0];
    const n = out.length;
    const avail = this.write - this.read;
    if (!this.primed && avail >= PREBUFFER) this.primed = true;
    if (!this.primed) {
      out.fill(0);
    } else {
      const take = Math.min(n, avail);
      for (let i = 0; i < take; i++) out[i] = this.ring[(this.read + i) % RING];
      for (let i = take; i < n; i++) out[i] = 0;
      this.read += take;
      this.played += take;
      if (take < n && this.active) this.underruns++;
    }
    this.sinceReport += n;
    if (this.sinceReport >= REPORT) {
      this.sinceReport = 0;
      if (this.link) this.link.postMessage({ type: 'pos', played: this.played, underruns: this.underruns });
    }
    return true;
  }
}
registerProcessor('${LIVE_WORKLET_NAME}', LiveRingPlayer);
`;
