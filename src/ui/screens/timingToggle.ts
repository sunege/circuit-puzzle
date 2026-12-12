// 論理の面のグラフの「タイミング | 波形」の切り替え(T305)。凡例の行の右端に置く。
import type { StageDef } from '../../stages/types';
import { h } from '../dom';
import type { ScopeLine } from '../graphScope';
import { pinLanes, timingLaneCount, timingMinHeight } from '../timingModel';

type View = 'timing' | 'wave';

/** 選んだほうはページを開いている間だけ覚える(別の論理の面へ行っても同じ。保存しない。最初はタイミング)。 */
let choice: View = 'timing';

export interface TimingToggle {
  /** グラフ本体の右上に置く、2 つに分かれたボタン(.graph-view-seg)。 */
  el: HTMLElement;
  /** タイミングチャートを出しているか。 */
  active(): boolean;
  /** 演出中は押せない。 */
  setDisabled(disabled: boolean): void;
  /** グラフを描き直すかどうかの判定用の文字。 */
  key(): string;
  /** タイミングのとき、(オシロのピンの段も入れて)段が 22 px を割らない高さまでグラフ本体を広げる(波形のときは元に戻す)。 */
  fit(body: HTMLElement, pins: readonly ScopeLine[] | undefined): void;
}

/** 論理の判定のパズルの面(実験室・単元の面を除く)か。 */
export const canTiming = (stage: StageDef): boolean => stage.judge.type === 'logic' && stage.lab !== true && stage.lesson !== true;

/** 論理の判定のパズルの面だけ作る(ほかは null)。押したら onChange を呼ぶ。クリックはグラフ本体(演出を飛ばす)に伝えない。 */
export function createTimingToggle(stage: StageDef, onChange: () => void): TimingToggle | null {
  if (!canTiming(stage)) return null;
  const button = (view: View, label: string): HTMLButtonElement => h('button', { class: 'graph-view-btn', type: 'button', 'data-view': view }, label);
  const timing = button('timing', 'タイミング');
  const wave = button('wave', '波形');
  const el = h('div', { class: 'graph-view-seg', role: 'group', 'aria-label': 'グラフの見せ方' }, timing, wave);
  const sync = (): void => {
    timing.setAttribute('aria-pressed', String(choice === 'timing'));
    wave.setAttribute('aria-pressed', String(choice === 'wave'));
  };
  sync();
  for (const [b, view] of [[timing, 'timing'], [wave, 'wave']] as const) {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (choice === view) return;
      choice = view;
      sync();
      onChange();
    });
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
  }
  return {
    el,
    active: () => choice === 'timing',
    setDisabled: (disabled) => {
      timing.disabled = disabled;
      wave.disabled = disabled;
    },
    key: () => choice,
    fit: (body, pins) => {
      body.style.minHeight = choice === 'timing' ? `${timingMinHeight(timingLaneCount(stage, pinLanes(stage, pins).length))}px` : '';
    },
  };
}
