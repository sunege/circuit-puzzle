// 鍵盤の波の形のボタンの絵。viewBox 28×16 の線の絵で、色はボタンの文字色(styles/livePanel.css の .wave-icon)。
import { s } from './board/svg';
import type { Wave } from '../sim/types';

export type KeyboardWave = Extract<Wave, 'square' | 'triangle' | 'saw' | 'sine'>;

const PATHS: Readonly<Record<KeyboardWave, string>> = {
  square: 'M2 8V3H14V13H26V8',
  triangle: 'M2 8L8 3L20 13L26 8',
  saw: 'M2 13L14 3V13L26 3V13',
  sine: 'M2 8C5 1 11 1 14 8S23 15 26 8',
};

export function waveIcon(wave: KeyboardWave): SVGSVGElement {
  return s('svg', { class: 'wave-icon', viewBox: '0 0 28 16', 'aria-hidden': 'true', 'data-icon': wave }, s('path', { d: PATHS[wave] }));
}

const MORE: Readonly<Record<Wave, string>> = {
  ...PATHS,
  noise: 'M2 8L5 4L7 12L10 5L12 10L15 3L18 13L20 6L23 11L26 7',
  pluck: 'M2 8L4 2L8 14L12 4L16 11L20 6L26 8',
  bits: 'M2 13H7V3H15V13H20V3H26',
};

/** 信号源のシートの波の形のボタンの絵(鍵盤の 4 つに雑音とはじいた音を足したもの。T390)。 */
export function waveGlyph(wave: Wave): SVGSVGElement {
  return s('svg', { class: 'wave-icon', viewBox: '0 0 28 16', 'aria-hidden': 'true', 'data-icon': wave }, s('path', { d: MORE[wave] }));
}
