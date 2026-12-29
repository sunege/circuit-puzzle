// 実験室の信号源の設定シート(T390)。波の見本 → 主の波の設定 → くわしい設定(AM・合成)。波 1 つ分のまとまりは labWavePanel.ts。
// 開いている間の変更の履歴は呼び出し側(sourceSheet.ts)が 1 件にまとめる。
import type { SourceParams, WaveParams } from '../../sim/types';
import { defaultExtraHz, withExtra } from '../../stages/lab';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { createSourceNotes } from '../sourceNotes';
import { createPreview } from '../sourcePreview';
import { createWavePanel } from './labWavePanel';

/** 信号源の設定シート。current は今の設定。選ぶたび・打つたびに onPick を呼ぶ。hintOf は、その設定での観測時間の注意(下の帯に出す。なければ null)。 */
export function openLabSource(host: HTMLElement, current: SourceParams, onPick: (next: SourceParams) => void, hintOf: (p: SourceParams) => string | null): Sheet {
  let cur: SourceParams = { ...current };
  const syncs: (() => void)[] = [];
  const sync = (): void => syncs.forEach((f) => f());
  const put = (next: SourceParams): void => {
    cur = next;
    onPick(cur);
    notes.clear();
    sync();
  };

  const body = h('div', { class: 'lab-source lab-grid src-body' });
  const notes = createSourceNotes(body);

  // 波の見本(スクロールしても上に残る)
  const preview = createPreview();
  syncs.push(() => preview.draw(cur));

  const main = createWavePanel({ get: () => withExtra(cur, null), put: (next) => put(withExtra(next, cur.extra ?? null)), notes, syncs, sync, whose: '' });

  // 合成: 2 つ目の波を足す。「なし」にしても、開いている間は設定を覚えておく
  let kept: WaveParams = current.extra ?? { wave: 'sine', amplitude: 1, hz: defaultExtraHz(current.hz) };
  let touched = current.extra !== undefined; // 一度でも使ったか。使うまでは、初めの周波数を主の波に合わせる
  const extra = createWavePanel({ get: () => cur.extra ?? kept, put: (next) => put(withExtra(cur, next)), notes, syncs, sync, whose: '合成波の' });
  const setExtra = (on: boolean): void => {
    if (on === (cur.extra !== undefined)) return;
    if (cur.extra) kept = cur.extra;
    else if (!touched) kept = { ...kept, hz: defaultExtraHz(cur.hz) };
    touched = true;
    put(withExtra(cur, on ? kept : null));
  };
  const seg = h('div', { class: 'src-seg' }, ...([[false, 'なし'], [true, 'あり']] as const).map(([value, text]) => {
    const b = h('button', { type: 'button' }, text);
    b.addEventListener('click', () => setExtra(value));
    syncs.push(() => b.setAttribute('aria-pressed', String((cur.extra !== undefined) === value)));
    return b;
  }));
  const extraBody = h('div', { class: 'src-extra-body' }, ...extra.basic, extra.am);
  syncs.push(() => (extraBody.hidden = cur.extra === undefined));
  const extraBox = h('section', { class: 'src-extra', 'aria-label': '合成' }, h('div', { class: 'src-head' }, h('span', { class: 'src-title' }, '合成(もう 1 つの波を足す)'), seg), extraBody);

  const more = h('details', { class: 'src-more' }, h('summary', {}, 'くわしい設定(AM・合成)'), h('div', { class: 'src-more-body' }, main.am, extraBox));
  if (cur.mod || cur.extra) more.open = true;

  // 観測時間が合わないときの注意。下の帯に出すので、スクロールしても見え、出し入れで行がずれない
  const hint = h('p', { class: 'lab-note src-hint', role: 'status' });
  syncs.push(() => (hint.textContent = hintOf(cur) ?? ''));

  body.append(h('div', { class: 'src-top' }, preview.el), ...main.basic, more);
  sync();
  const sheet = openSheet(host, { title: '信号源', className: 'lab-sheet src-sheet', body: [body], actions: [{ label: '閉じる', primary: true, onClick: () => {} }] });
  sheet.el.querySelector('.sheet-actions')?.prepend(hint);
  return sheet;
}
