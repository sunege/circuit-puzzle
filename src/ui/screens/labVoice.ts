// 実験室の音響モードの「▶ 発音」(T269): 押すと演出なしで測定して、そのまま鳴らす。鳴っている間は「■ 止める」。
import type { LabSettings } from '../../stages/lab';
import type { StageDef } from '../../stages/types';
import type { BoardState } from '../../board/model';
import { labSoundSeries } from '../speakerSound';
import { createLabSoundPlayer, labSoundPlan } from './labSoundPlayer';
import type { MeasureController } from './measureTypes';

const NOTE = '音響モード: スピーカー(なければ OUT1)の電圧を音にします。観測時間が 0.1 秒以上なら 1 回だけ鳴らします';
const NO_SOURCE = '鳴らす電圧がありません。スピーカーか OUT1 をつないでください';
const STOP_TEXT = '■ 止める';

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
  const idle = (): void => o.measure().setRunText(null);
  const stop = (): void => {
    player.stop();
    idle();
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
      if (player.play(series.times, series.values, labSoundPlan(o.stage, o.getSettings()), idle)) o.measure().setRunText(STOP_TEXT);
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
      off();
      player.close();
    },
  };
}
