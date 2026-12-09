// 実験室の音響モードの「▶ 発音」(T269): 押すと演出なしで測定して、そのまま鳴らす。鳴っている間は「■ 止める」。
import type { LabSettings } from '../../stages/lab';
import type { StageDef } from '../../stages/types';
import type { BoardState } from '../../board/model';
import { labSoundSeries } from '../speakerSound';
import { createLabSoundPlayer, labSoundPlan } from './labSoundPlayer';
import type { PlaybackView } from '../playback';
import type { MeasureController } from './measureTypes';
import { reducedMotion } from './measureViewKey';

const NOTE = '音響モード: スピーカー(なければ OUT1)の電圧を音にします。観測時間が 0.1 秒以上なら 1 回だけ鳴らします';
const NO_SOURCE = '鳴らす電圧がありません。スピーカーか OUT1 をつないでください';
const STOP_TEXT = '■ 止める';

/** 再生位置の線の時刻(純粋。T270)。くり返すときは観測時間で割った余り、1 回だけなら終わりで止める。 */
export function voiceTime(position: number, durationS: number, repeats: boolean): number {
  return repeats ? position % durationS : Math.min(position, durationS);
}

export interface LabVoiceOptions {
  stage: StageDef;
  runButton: HTMLButtonElement;
  measure(): MeasureController;
  getPresent(): BoardState;
  getSettings(): LabSettings | undefined;
  toast(text: string): void;
  /** 盤の状態が変わったときに呼ぶ関数を登録する(戻り値で解除)。測定が古くなったら音を止める。 */
  subscribe(fn: () => void): () => void;
}

export interface LabVoice {
  /** 鳴らし始めてからの秒数(鳴っていなければ null。T270 の再生位置の線が使う)。 */
  position(): number | null;
  stop(): void;
  destroy(): void;
}

export function createLabVoice(o: LabVoiceOptions): LabVoice {
  const player = createLabSoundPlayer();
  let told = false;
  const repeats = labSoundPlan(o.stage, undefined).minSeconds > 0; // 観測時間が短くてくり返して鳴らす
  const reduced = reducedMotion();
  let raf = 0;
  const cancelLoop = (): void => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  const toEnd = (): void => o.measure().seekPlayback(o.stage.durationS);
  const idle = (): void => {
    o.measure().setRunText(null);
    cancelLoop();
    toEnd(); // 鳴り終わったら線は右端
  };
  const stop = (): void => {
    player.stop();
    idle();
  };
  /** 鳴っている間、時刻の線を鳴っている位置に合わせる。ほかの操作で時刻が動いていたら音を止める(T270)。 */
  const follow = (placed: PlaybackView | null): void => {
    raf = requestAnimationFrame(() => {
      raf = 0;
      const pos = player.position();
      if (pos === null) return; // 終わりは onEnd(idle)が置く
      const now = o.measure().playback();
      if (placed && (!now || now.phase !== placed.phase || now.t !== placed.t)) {
        player.stop(); // ほかの操作が先
        o.measure().setRunText(null);
        return;
      }
      o.measure().seekPlayback(voiceTime(pos, o.stage.durationS, repeats));
      follow(o.measure().playback());
    });
  };
  o.runButton.addEventListener(
    'click',
    (e) => {
      e.stopImmediatePropagation(); // 測定は start(false) で自分で行う(左から描く演出はしない)
      if (player.playing()) return stop();
      const before = o.measure().last();
      o.measure().start(false);
      const m = o.measure().last();
      if (!m || m === before || m.board !== o.getPresent()) return;
      const series = labSoundSeries(m.board, m.evaluation, true);
      if (!series) return o.toast(NO_SOURCE);
      if (!told) {
        told = true;
        o.toast(NOTE);
      }
      if (player.play(series.times, series.values, labSoundPlan(o.stage, o.getSettings()), idle)) {
        o.measure().setRunText(STOP_TEXT);
        if (reduced) toEnd();
        else follow(o.measure().playback());
      }
    },
    true,
  );
  const off = o.subscribe(() => {
    if (player.playing() && o.measure().last()?.board !== o.getPresent()) stop(); // 盤を変えて測定が古くなった
  });
  return {
    position: () => player.position(),
    stop,
    destroy() {
      cancelLoop();
      off();
      player.close();
    },
  };
}
