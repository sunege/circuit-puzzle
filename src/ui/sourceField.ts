// 信号源のシートの数の欄 `[−] 数 単位 [＋]`(T390)。−・＋は押している間動く。数は押して打てる。範囲の外・読めない値は元に戻して理由を出す。
import { h } from './dom';
import { holdRepeat } from './holdRepeat';
import { nearly, parseNumber, showNumber } from './sourceModel';

export interface FieldSpec {
  label: string;
  unit: string;
  /** 1000 以上を k で見せる(打つ間は元の単位) */
  kilo?: boolean;
  /** 負の値を打てる欄(ふつうのキーボードを出す。スマホの数字のキーボードには − がないことがある) */
  signed?: boolean;
  get(): number;
  set(v: number): void;
  step(v: number, dir: 1 | -1): number;
  min(): number;
  max(): number;
}

/** 欄の部品。`report` は理由の文(空文字で消す)の出し先、`el` は欄、`sync` は値が変わったときの再表示。 */
export function numberField(f: FieldSpec, report: (message: string) => void): { el: HTMLElement; sync(): void } {
  const input = h('input', { class: 'src-num', type: 'text', inputmode: f.signed ? 'text' : 'decimal', autocomplete: 'off', 'aria-label': f.label, enterkeyhint: 'done' });
  const minus = h('button', { class: 'src-step', type: 'button', 'aria-label': `${f.label}を下げる` }, '−');
  const plus = h('button', { class: 'src-step', type: 'button', 'aria-label': `${f.label}を上げる` }, '＋');
  const unit = h('span', { class: 'src-unit' }, f.unit);
  const go = (dir: 1 | -1): void => {
    report('');
    f.set(Math.min(f.max(), Math.max(f.min(), f.step(f.get(), dir))));
  };
  holdRepeat(minus, () => go(-1));
  holdRepeat(plus, () => go(1));
  const show = (): void => {
    const kilo = f.kilo === true && f.get() >= 1000 && document.activeElement !== input;
    input.value = showNumber(kilo ? f.get() / 1000 : f.get());
    unit.textContent = kilo ? `k${f.unit}` : f.unit;
  };
  const commit = (): void => {
    const v = parseNumber(input.value);
    if (v !== null && v >= f.min() - 1e-9 && v <= f.max() + 1e-9) {
      report('');
      if (!nearly(v, f.get())) return f.set(v);
    } else {
      report(v === null ? `「${input.value}」は数として読めません` : `${f.label}は ${showNumber(f.min())}〜${showNumber(f.max())} ${f.unit} で入れてください`);
    }
    show(); // 元の値に戻す(同じ値を打ったときも、k の表示に戻す)
  };
  input.addEventListener('focus', () => {
    show();
    input.select();
  });
  input.addEventListener('blur', show);
  input.addEventListener('change', commit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') input.blur();
  });
  const el = h('div', { class: 'src-field' }, h('span', { class: 'src-field-name' }, f.label), h('div', { class: 'src-field-box' }, minus, h('label', { class: 'src-value' }, input, unit), plus));
  return {
    el,
    sync() {
      show();
      minus.disabled = f.get() <= f.min() + 1e-9;
      plus.disabled = f.get() >= f.max() - 1e-9;
    },
  };
}
