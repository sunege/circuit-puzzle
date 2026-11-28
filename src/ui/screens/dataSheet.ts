import { exportSave, importSave } from '../../game/save';
import { confirmDialog } from '../dialog';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { setClassroom, updateSave } from '../state';
import { debugEnabled, debugSection } from './debugSection';
import type { AppStore } from '../state';

/** 設定のシート。進行データの書き出し(コピー)と読み込み(確認ダイアログ、失敗はエラー文)。 */
export function openDataSheet(host: HTMLElement, store: AppStore): Sheet {
  const exportBox = h('textarea', {
    class: 'data-text',
    readonly: '',
    rows: '3',
    'aria-label': '書き出したデータ',
    spellcheck: 'false',
  });
  const copy = h('button', { class: 'btn', type: 'button' }, 'コピー');
  const importBox = h('textarea', {
    class: 'data-text',
    rows: '3',
    placeholder: '書き出したデータをここに貼り付け',
    'aria-label': '読み込むデータ',
    spellcheck: 'false',
  });
  const load = h('button', { class: 'btn', type: 'button' }, '読み込む');
  const status = h('p', { class: 'data-status', role: 'status' });
  const setStatus = (text: string, error = false): void => {
    status.textContent = text;
    status.classList.toggle('error', error);
  };

  exportBox.value = exportSave(store.getState().save);
  exportBox.addEventListener('focus', () => exportBox.select());
  copy.addEventListener('click', () => {
    const text = exportBox.value;
    const done = (ok: boolean): void => {
      if (ok) {
        setStatus('コピーしました');
      } else {
        exportBox.select();
        setStatus('コピーできませんでした。選択した文字を手でコピーしてください', true);
      }
    };
    if (!navigator.clipboard) {
      done(false);
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => done(true),
      () => done(false),
    );
  });

  let confirming = false;
  load.addEventListener('click', () => {
    if (confirming) return;
    let next;
    try {
      next = importSave(importBox.value.trim());
    } catch (e) {
      setStatus(e instanceof Error ? e.message : '読み込めませんでした', true);
      return;
    }
    confirming = true;
    // シートの上に重ねる(同じ z-index なので後から足したほうが上)
    void confirmDialog(sheet.el, '今の進行データを、貼り付けたデータで置き換えます。元には戻せません。', '読み込む')
      .then((ok) => {
        if (!ok) return;
        updateSave(store, () => next);
        importBox.value = '';
        exportBox.value = exportSave(store.getState().save);
        setStatus('読み込みました');
      })
      .finally(() => {
        confirming = false;
      });
  });

  const classroom = h('button', { class: 'btn', type: 'button', 'data-action': 'classroom' });
  const paintClassroom = (): void => {
    const on = store.getState().save.classroom === true;
    classroom.setAttribute('aria-pressed', String(on));
    classroom.classList.toggle('btn-primary', on);
    classroom.textContent = on ? '授業モード: オン' : '授業モード: オフ';
  };
  paintClassroom();
  classroom.addEventListener('click', () => {
    setClassroom(store, store.getState().save.classroom !== true);
    paintClassroom();
    exportBox.value = exportSave(store.getState().save);
  });

  const body = h(
    'div',
    { class: 'data-body' },
    h('p', { class: 'data-label' }, '授業モード'),
    h('p', { class: 'sheet-text' }, '実験室をすぐ使えて、実験室ですべての部品を置けます。面の進み具合・コインは変わりません'),
    classroom,
    h('p', { class: 'data-label' }, '書き出し(別の端末へ移すときに使います)'),
    exportBox,
    copy,
    h('p', { class: 'data-label' }, '読み込み'),
    importBox,
    load,
    status,
  );
  if (debugEnabled(location.search, import.meta.env.DEV)) {
    body.append(
      debugSection(host, store, {
        onSaveChanged: () => {
          exportBox.value = exportSave(store.getState().save);
        },
        onReset: () => sheet.close(),
      }),
    );
  }
  const sheet = openSheet(host, {
    title: 'データの書き出し・読み込み',
    className: 'data-sheet',
    body: [body],
    actions: [{ label: '閉じる', onClick: () => undefined }],
  });
  return sheet;
}
