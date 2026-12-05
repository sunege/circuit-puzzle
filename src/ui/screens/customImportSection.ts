// 設定のシートの「自作の問題」の欄(T238): 問題のファイル(.stage.json)を読み込んで、一覧の自作の問題に加える。
import { addCustomStage } from '../../game/customStages';
import { parseStageFile } from '../../game/stageFile';
import { h } from '../dom';
import { updateSave } from '../state';
import type { AppStore } from '../state';

/** 「ファイルから読む」の欄。成功・失敗は欄の中の状態の行に出す。`onSaveChanged` は加えたあとに呼ぶ。 */
export function customImportSection(store: AppStore, onSaveChanged: () => void = () => undefined): HTMLElement {
  const status = h('p', { class: 'data-status', role: 'status' });
  const setStatus = (text: string, error = false): void => {
    status.textContent = text;
    status.classList.toggle('error', error);
  };
  const input = h('input', { type: 'file', accept: '.json,application/json', hidden: '', 'data-action': 'custom-import-file' });
  input.addEventListener('change', () => {
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    void f.text().then(
      (text) => {
        const r = parseStageFile(text);
        if ('error' in r) return setStatus(`問題のファイルを読めません: ${r.error}`, true);
        const title = r.file.stage.title;
        let added = false;
        updateSave(store, (s) => {
          const res = addCustomStage(s, r.file.stage, Date.now());
          added = res.added;
          return res.save;
        });
        if (added) onSaveChanged();
        setStatus(added ? `「${title}」を読み込みました。パズルの一覧の上に並びます` : `「${title}」はもう一覧にあります`);
      },
      () => setStatus('ファイルを読めませんでした', true),
    );
  });
  const load = h('button', { class: 'btn', type: 'button', 'data-action': 'custom-import' }, 'ファイルから読む');
  load.addEventListener('click', () => input.click());
  return h(
    'div',
    { class: 'custom-import-section' },
    h('p', { class: 'data-label' }, '自作の問題'),
    h('p', { class: 'data-note' }, '先生や友だちからもらった問題のファイル(.stage.json)を読み込みます。読み込んだ問題はパズルの一覧の上に並びます。'),
    load,
    input,
    status,
  );
}
