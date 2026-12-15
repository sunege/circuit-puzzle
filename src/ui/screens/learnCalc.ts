// 「学ぶ」の数値カードの電卓(ゲート 71)。「🧮 電卓」で開く枠に、式・結果・キー・「答えに入れる」を出す。計算は learnCalcModel.ts。
import { h } from '../dom';
import { EMPTY_CALC, answerInput, calcExprText, formatCalc, pressCalc } from '../learnCalcModel';
import type { CalcKey, CalcState } from '../learnCalcModel';

/** 開いているかと打ちかけの式。単元の画面のあいだだけ覚える(カードをまたいで残る。セーブしない) */
export interface LearnCalcMemory {
  open: boolean;
  state: CalcState;
}

export function createLearnCalcMemory(): LearnCalcMemory {
  return { open: false, state: EMPTY_CALC };
}

/** キー・表示・読み上げの名前(表示のままでよければ省く) */
const KEYS: readonly (readonly [CalcKey, string, string?])[] = [
  ['(', '(', 'かっこ'], [')', ')', 'かっことじ'], ['sq', 'x²', '2 乗'], ['sqrt', '√', '平方根'], ['inv', '1/x', '逆数'],
  ['7', '7'], ['8', '8'], ['9', '9'], ['/', '÷', '割る'], ['back', '⌫', '1 文字消す'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['*', '×', '掛ける'], ['clear', 'AC', '全部消す'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['-', '−', '引く'], ['pi', 'π', '円周率'],
  ['0', '0'], ['.', '.', '小数点'], ['exp', '×10ⁿ', '10 の何乗倍'], ['+', '+', '足す'], ['e', 'e', 'ネイピア数'],
];

/** キーボードの文字。書いていない数字・記号はそのままのキー */
const KEYBOARD: Readonly<Record<string, CalcKey>> = { Enter: '=', Backspace: 'back', Delete: 'clear', Escape: 'clear', p: 'pi', e: 'e', x: '*', '×': '*', '÷': '/' };

function keyOf(e: KeyboardEvent): CalcKey | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return null;
  if (Object.hasOwn(KEYBOARD, e.key)) return KEYBOARD[e.key] ?? null;
  return /^[0-9.+\-*/()=]$/.test(e.key) ? (e.key as CalcKey) : null;
}

export interface LearnCalc {
  toggle: HTMLButtonElement;
  panel: HTMLElement;
  /** 答えが決まったあとは「答えに入れる」を使えなくする */
  lockAnswer: () => void;
}

export function learnCalc(memory: LearnCalcMemory, onUse: (text: string) => void): LearnCalc {
  const toggle = h('button', { class: 'btn learn-calc-toggle', type: 'button' }, '🧮 電卓');
  const expr = h('div', { class: 'learn-calc-expr' });
  const result = h('div', { class: 'learn-calc-result', role: 'status' });
  const screen = h('div', { class: 'learn-calc-screen', tabindex: '0', role: 'group', 'aria-label': '電卓の表示(キーボードでも打てます)' }, expr, result);
  const use = h('button', { class: 'btn learn-calc-use', type: 'button' }, '答えに入れる');
  let locked = false;

  const paint = (): void => {
    const { tokens, result: value, error } = memory.state;
    expr.textContent = calcExprText(tokens) || '0';
    result.textContent = error ?? (value === null ? '' : `= ${formatCalc(value)}`);
    result.classList.toggle('error', error !== null);
    use.disabled = locked || tokens.length === 0;
  };
  const press = (key: CalcKey): void => {
    memory.state = pressCalc(memory.state, key);
    paint();
  };
  const button = (key: CalcKey, label: string, name?: string): HTMLButtonElement => {
    const kind = /^[\d.]$/.test(key) ? 'digit' : key === '=' ? 'equal' : 'fn';
    const b = h('button', { class: `learn-calc-key ${kind}`, type: 'button', 'data-key': key, ...(name ? { 'aria-label': name } : {}) }, label);
    b.addEventListener('click', () => press(key));
    return b;
  };
  use.addEventListener('click', () => {
    press('='); // まだ = を押していなければ計算してから
    if (memory.state.result !== null) onUse(answerInput(memory.state.result));
  });

  const keys = h('div', { class: 'learn-calc-keys' }, ...KEYS.map((k) => button(...k)), use, button('=', '=', '計算する'));
  // マウスで押したあとも焦点を表示に置き、続けてキーボードで打てるようにする(Enter が最後に押したキーにならない)
  keys.addEventListener('mousedown', (e) => {
    e.preventDefault();
    screen.focus({ preventScroll: true });
  });
  const panel = h('div', { class: 'learn-calc', role: 'group', 'aria-label': '電卓' }, screen, keys);
  panel.addEventListener('keydown', (e) => {
    const onButton = e.target instanceof HTMLButtonElement;
    const key = keyOf(e);
    if (key === null || (onButton && e.key === 'Enter')) return; // Tab で選んだボタンの Enter はそのボタンを押す
    e.preventDefault();
    press(key);
  });

  const setOpen = (open: boolean): void => {
    memory.open = open;
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => {
    setOpen(!memory.open);
    if (memory.open) {
      screen.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'nearest' });
    }
  });
  setOpen(memory.open);
  paint();
  return {
    toggle,
    panel,
    lockAnswer: () => {
      locked = true;
      paint();
    },
  };
}
