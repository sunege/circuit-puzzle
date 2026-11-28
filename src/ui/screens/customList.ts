// 面の一覧の「自作の問題」の欄(T110): カード・「⋯」(URL をコピー・ファイルに書き出す・消す)・ファイルから読む。
import { addCustomStage, customEntriesOf, customSectionVisible, removeCustomStage } from '../../game/customStages';
import type { CustomEntry } from '../../game/progress';
import { LAB_SHARE_LONG } from '../../game/labShare';
import { encodeStageShare, parseStageFile, stageShareUrl, stringifyStageFile, toStageFile } from '../../game/stageFile';
import { playCustomStage } from '../customPlay';
import { confirmDialog } from '../dialog';
import { h } from '../dom';
import { downloadText, safeFileName } from '../download';
import { setNotice, updateSave } from '../state';
import type { AppStore } from '../state';
import { starsView, thumbOf } from './stageCardParts';

function card(store: AppStore, entry: CustomEntry, host: () => HTMLElement): HTMLElement {
  const play = h(
    'button',
    { class: entry.cleared ? 'stage-card cleared' : 'stage-card', type: 'button', 'data-action': 'custom-play' },
    h('span', { class: 'stage-card-head' }, h('span', { class: 'stage-name' }, entry.stage.title)),
    h('span', { class: 'stage-thumb' }, thumbOf(entry.stage)),
    h('span', { class: 'stage-card-foot' }, starsView(entry.cleared === true, entry.best)),
  );
  play.addEventListener('click', () => playCustomStage(store, entry.key));

  const status = h('p', { class: 'custom-status', role: 'status' });
  const item = (label: string, action: string, onClick: () => void): HTMLButtonElement => {
    const b = h('button', { class: 'btn', type: 'button', 'data-action': action }, label);
    b.addEventListener('click', onClick);
    return b;
  };
  const menu = h(
    'div',
    { class: 'custom-menu', hidden: '' },
    item('URL をコピー', 'custom-share', () => {
      void encodeStageShare(toStageFile(entry.stage)).then((enc) => {
        const url = stageShareUrl(location.href, enc);
        const long = url.length > LAB_SHARE_LONG ? '長いので、ファイルで配るほうが確実です。' : '';
        const manual = (): void => {
          const box = h('textarea', { class: 'data-text', readonly: '', rows: '3', 'aria-label': '共有の URL', spellcheck: 'false' });
          box.value = url;
          box.addEventListener('focus', () => box.select());
          status.replaceChildren('コピーできませんでした。選択した URL を手でコピーしてください。' + long, box);
          box.select();
        };
        if (!navigator.clipboard) return manual();
        navigator.clipboard.writeText(url).then(() => status.replaceChildren(`URL をコピーしました。${long}`), manual);
      });
    }),
    item('ファイルに書き出す', 'custom-export', () => {
      downloadText(`${safeFileName(entry.stage.title)}.stage.json`, stringifyStageFile(toStageFile(entry.stage)), 'application/json');
    }),
    item('消す', 'custom-delete', () => {
      void confirmDialog(host(), `「${entry.stage.title}」を消します。クリアの記録も消え、元に戻せません。`, '消す').then((ok) => {
        if (ok) updateSave(store, (save) => removeCustomStage(save, entry.key));
      });
    }),
    status,
  );
  const more = h('button', { class: 'btn btn-icon custom-more', type: 'button', 'aria-label': `「${entry.stage.title}」のメニュー`, 'aria-expanded': 'false', 'data-action': 'custom-more' }, '⋯');
  more.addEventListener('click', () => {
    const open = menu.hidden;
    menu.hidden = !open;
    more.setAttribute('aria-expanded', String(open));
    if (!open) status.replaceChildren();
  });
  return h('li', { class: 'custom-item' }, play, more, menu);
}

/** 「自作の問題」の欄。出す条件でなければ空の配列。`host` は確認ダイアログを重ねる画面。 */
export function customList(store: AppStore, host: () => HTMLElement): HTMLElement[] {
  const save = store.getState().save;
  if (!customSectionVisible(save)) return [];
  const entries = customEntriesOf(save);
  const input = h('input', { type: 'file', accept: '.json,application/json', hidden: '', 'data-action': 'custom-import-file' });
  input.addEventListener('change', () => {
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    void f.text().then((text) => {
      const r = parseStageFile(text);
      if ('error' in r) return setNotice(store, `問題のファイルを読めません: ${r.error}`);
      setNotice(store, null);
      updateSave(store, (s) => addCustomStage(s, r.file.stage, Date.now()).save);
    });
  });
  const load = h('button', { class: 'btn', type: 'button', 'data-action': 'custom-import' }, 'ファイルから読む');
  load.addEventListener('click', () => input.click());
  return [
    h(
      'section',
      { class: 'stage-world custom-section', 'aria-label': '自作の問題' },
      h('h2', { class: 'stage-world-head' }, h('span', { class: 'stage-world-title' }, '自作の問題'), load, input),
      entries.length === 0
        ? h('p', { class: 'custom-empty' }, '実験室の「📝 問題にする」で作るか、ファイルや URL でもらった問題がここに並びます')
        : h('ul', { class: 'stage-grid' }, ...entries.map((e) => card(store, e, host))),
    ),
  ];
}
