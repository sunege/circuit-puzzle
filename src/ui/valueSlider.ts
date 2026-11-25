// 可変抵抗・可変コンデンサの「調整」のスライダ(T45。それまでの「値の候補の添字のスライダ」を作り替えた)。
// スライダの位置は setting(0〜1)を 1000 段にしたもの。可変コンデンサは setting がそのまま対数の目盛り(C = 最大 × 10^(s−1))。
import { adjustDetail, adjustedText } from '../board/adjustable';
import { roundSetting } from '../board/model';
import type { PlacedPart } from '../board/model';
import { h } from './dom';

/** スライダの段数(0.001 刻み)。 */
export const SETTING_STEPS = 1000;
const HOLD_DELAY_MS = 400;
const REPEAT_MS = 60;

/** setting → スライダの位置(0〜1000 の整数)。 */
export function settingToPosition(setting: number): number {
  return Math.round(roundSetting(setting) * SETTING_STEPS);
}

/** スライダの位置 → setting。 */
export function positionToSetting(position: number): number {
  return roundSetting(position / SETTING_STEPS);
}

/** setting を n 段(1 段 = 0.001)動かす。0〜1 に収める。 */
export function stepSetting(setting: number, n: number): number {
  return positionToSetting(settingToPosition(setting) + n);
}

/** スライダの aria-label。 */
export function settingSliderLabel(type: PlacedPart['type']): string {
  return type === 'pot' ? '中点の位置' : type === 'varcap' ? '容量' : '調整';
}

export interface SettingSliderHandlers {
  /** 動かしている間(仮の盤面で描き直すだけ。履歴には積まない)。 */
  preview(partId: string, setting: number): void;
  /** 決まったとき(指を離した・−/＋)。履歴に 1 件積む。 */
  commit(partId: string, setting: number): void;
}

export interface SettingSlider {
  el: HTMLElement;
  /** 部品を表示する(確定した setting に合わせる)。adjustable でない部品・null で隠す。 */
  show(part: PlacedPart | null): void;
  destroy(): void;
}

/**
 * 「調整」のスライダ: 今の効き方の文字(「10 kΩ 41.1%」「40.0 µF」)、[−] スライダ [＋]、補足(両側の抵抗・容量の範囲)。
 * −/＋ は 1 段ずつ確定する。長押しで連続して動かし(その間は preview)、離したときに 1 回だけ確定する。
 */
export function createSettingSlider(handlers: SettingSliderHandlers): SettingSlider {
  const valueEl = h('div', { class: 'adjust-value', 'aria-live': 'polite' });
  const minus = h('button', { class: 'btn btn-icon adjust-step', type: 'button', 'aria-label': '少し下げる' }, '−');
  const plus = h('button', { class: 'btn btn-icon adjust-step', type: 'button', 'aria-label': '少し上げる' }, '＋');
  const range = h('input', {
    class: 'adjust-range',
    type: 'range',
    min: '0',
    max: String(SETTING_STEPS),
    step: '1',
  });
  const detail = h('div', { class: 'adjust-detail' });
  const el = h('div', { class: 'adjust', hidden: '' }, valueEl, h('div', { class: 'adjust-row' }, minus, range, plus), detail);

  let part: PlacedPart | null = null;
  /** 表示中の setting(動かしている間は確定前の値)。 */
  let shown = 0;
  let dirty = false; // input が来たが change がまだ

  const render = (setting: number): void => {
    if (!part) return;
    shown = setting;
    const p = { ...part, setting };
    valueEl.textContent = adjustedText(p) ?? '';
    detail.textContent = adjustDetail(p);
    range.value = String(settingToPosition(setting));
    minus.disabled = setting <= 0;
    plus.disabled = setting >= 1;
  };

  const previewTo = (setting: number): void => {
    if (!part) return;
    render(setting);
    handlers.preview(part.id, setting);
  };
  const commitTo = (setting: number): void => {
    if (!part) return;
    render(setting);
    handlers.commit(part.id, setting);
  };

  // ---- スライダ ----
  const commitRange = (): void => {
    if (!part || !dirty) return;
    dirty = false;
    commitTo(positionToSetting(Number(range.value)));
  };
  range.addEventListener('input', () => {
    dirty = true;
    previewTo(positionToSetting(Number(range.value)));
  });
  range.addEventListener('change', commitRange);
  range.addEventListener('blur', commitRange);

  // ---- −/＋(長押しで連続) ----
  let holdTimer: number | null = null;
  let repeatTimer: number | null = null;
  let repeating = false; // 長押しで動かしている(離したときに確定する)
  let skipClick = false; // 長押しを離したあとの click は数えない
  const stopHold = (): void => {
    if (holdTimer !== null) window.clearTimeout(holdTimer);
    if (repeatTimer !== null) window.clearInterval(repeatTimer);
    holdTimer = null;
    repeatTimer = null;
  };
  /** 長押しを終える。動かしていたら、そこまでで 1 回だけ確定する。 */
  const endHold = (fromPointerUp: boolean): void => {
    stopHold();
    if (!repeating) return;
    repeating = false;
    skipClick = fromPointerUp;
    if (part) handlers.commit(part.id, shown);
  };
  const stepButton = (btn: HTMLButtonElement, n: number): void => {
    btn.addEventListener('click', () => {
      if (skipClick) {
        skipClick = false;
        return;
      }
      commitTo(stepSetting(shown, n));
    });
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || btn.disabled) return;
      stopHold();
      repeating = false;
      skipClick = false;
      holdTimer = window.setTimeout(() => {
        holdTimer = null;
        repeating = true;
        const tick = (): void => {
          const next = stepSetting(shown, n);
          if (next !== shown) previewTo(next);
        };
        tick();
        repeatTimer = window.setInterval(tick, REPEAT_MS);
      }, HOLD_DELAY_MS);
    });
    btn.addEventListener('pointerup', () => endHold(true));
    btn.addEventListener('pointercancel', () => endHold(false));
    btn.addEventListener('pointerleave', () => endHold(false));
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  stepButton(minus, -1);
  stepButton(plus, 1);

  return {
    el,
    show(next) {
      part = next;
      dirty = false;
      const visible = next !== null && next.setting !== undefined;
      el.hidden = !visible;
      if (!next || next.setting === undefined) return;
      range.setAttribute('aria-label', settingSliderLabel(next.type));
      render(next.setting);
    },
    destroy() {
      stopHold();
      repeating = false;
      el.remove();
    },
  };
}
