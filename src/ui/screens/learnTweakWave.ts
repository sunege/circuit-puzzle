// 「動かす」カードの波形(T152): 試した選択肢の線を重ね、いま選んでいる線を目立たせる。
import { tweakWaveData, waveYRange } from '../../learn/wave';
import type { StageDef } from '../../stages/types';
import type { LessonCard } from '../../learn/types';
import { h } from '../dom';
import { waveSvg } from '../learnWave';
import type { WaveSvgLine } from '../learnWave';
import type { WaveRole } from './learnTweakModel';

/** 波形の枠。show で線の見せ方を渡すと、縦軸は固定のまま svg と凡例を差し替える。 */
export function tweakWaveCard(stage: StageDef, card: Extract<LessonCard, { kind: 'tweak' }>): { el: HTMLElement; show: (roles: WaveRole[]) => void } {
  const data = tweakWaveData(stage, card);
  const range = waveYRange(data.lines); // 全部の選択肢で固定
  const el = h('figure', { class: 'learn-figure learn-wave learn-tweak-graph', role: 'status' });
  const show = (roles: WaveRole[]): void => {
    const lines: WaveSvgLine[] = [];
    const legend = h('ul', { class: 'wave-legend' });
    data.lines.forEach((l, i) => {
      const role = roles[i];
      if (!role) return;
      lines.push({ values: l.values, kind: l.kind, label: l.label, style: role, color: 0 });
      legend.append(h('li', { class: role === 'main' ? 'now' : '' }, h('span', { class: `wave-sample c0${role === 'faint' ? ' faint' : ''}`, 'aria-hidden': 'true' }), l.label));
    });
    const now = roles.findIndex((r) => r === 'main');
    const label = `時間のグラフ。いま選んでいるのは ${data.lines[now]?.label ?? ''}`;
    el.replaceChildren(waveSvg({ startS: data.startS, durationS: data.durationS, times: data.times, lines, range, label }), legend);
  };
  return { el, show };
}
