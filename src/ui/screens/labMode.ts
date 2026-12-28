// 実験室の設定のシート(信号源・鍵盤・ペン・トレーサーなど)で共通の、1 行ぶんの選択肢。信号源のシート本体は labSourceSheet.ts。
import { h } from '../dom';

/**
 * 1 行ぶんの選択肢(見出し + 横に並んだボタン)。選ばれているものに aria-pressed を付ける。
 * startsRow が true のボタンは、グリッドに並べるシート(実験室の設定・信号源・鍵盤)で行の先頭になる。
 * label を絵にするときは name に読み上げる名前を入れる。
 */
export function choiceRow<T>(
  title: string,
  choices: readonly { value: T; label: string | Node; name?: string }[],
  isOn: (v: T) => boolean,
  onPick: (v: T) => void,
  startsRow?: (v: T) => boolean,
): HTMLElement {
  const buttons = choices.map((c) => {
    const b = h('button', { class: startsRow?.(c.value) ? 'lab-chip lab-chip-first' : 'lab-chip', type: 'button', 'aria-pressed': String(isOn(c.value)) }, c.label);
    if (c.name) {
      b.setAttribute('aria-label', c.name);
      b.title = c.name;
    }
    b.addEventListener('click', () => {
      onPick(c.value);
      sync();
    });
    return { b, c };
  });
  const sync = (): void => buttons.forEach(({ b, c }) => b.setAttribute('aria-pressed', String(isOn(c.value))));
  return h('div', { class: 'lab-row' }, h('span', { class: 'lab-row-title' }, title), h('div', { class: 'lab-chips' }, ...buttons.map((x) => x.b)));
}
