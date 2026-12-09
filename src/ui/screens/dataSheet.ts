import { exportSave, importSave } from '../../game/save';
import { confirmDialog } from '../dialog';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { resetSave, updateSave } from '../state';
import { openIntroSheet } from './introSheet';
import { customImportSection } from './customImportSection';
import { debugEnabled, debugSection } from './debugSection';
import type { AppStore } from '../state';

/** 設定のシート。進行データの書き出し(コピー)・読み込み(確認ダイアログ、失敗はエラー文)・自作の問題の読み込み・消去。 */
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

  /** データの消去の欄(いつでも出す)。確認はシートの上に重ねる。 */
  function wipeSection(): HTMLElement {
    const wipe = h('button', { class: 'btn danger', type: 'button' }, 'すべてのデータを消す');
    let wiping = false;
    wipe.addEventListener('click', () => {
      if (wiping) return;
      wiping = true;
      void confirmDialog(sheet.el, '進行・手持ち・コイン・実験室のボード・自作の問題がすべて消えます。元に戻せません', '消す')
        .then((ok) => {
          if (!ok) return;
          resetSave(store);
          sheet.close();
        })
        .finally(() => {
          wiping = false;
        });
    });
    return h(
      'div',
      { class: 'wipe-section' },
      h('p', { class: 'data-label' }, 'データの消去'),
      h('p', { class: 'data-note' }, '進行・手持ち・コイン・実験室のボード・自作の問題がすべて消えます。元に戻せません。消す前に、上の書き出しで控えておけます。'),
      wipe,
    );
  }

  const guide = h('button', { class: 'btn', type: 'button', 'data-action': 'open-intro' }, '使い方');
  guide.addEventListener('click', () => {
    sheet.close();
    openIntroSheet(host, store);
  });

  const body = h(
    'div',
    { class: 'data-body' },
    h('p', { class: 'data-label' }, 'はじめての案内'),
    guide,
    h('p', { class: 'data-label' }, '書き出し(別の端末へ移すときに使います)'),
    exportBox,
    copy,
    h('p', { class: 'data-label' }, '読み込み'),
    importBox,
    load,
    status,
    customImportSection(store, () => {
      exportBox.value = exportSave(store.getState().save);
    }),
    wipeSection(),
  );
  if (debugEnabled(location.search, import.meta.env.DEV)) {
    body.append(
      debugSection(store, {
        onSaveChanged: () => {
          exportBox.value = exportSave(store.getState().save);
        },
      }),
    );
  }
  const sheet = openSheet(host, {
    title: 'データ',
    className: 'data-sheet',
    body: [body],
    actions: [{ label: '閉じる', onClick: () => undefined }],
  });
  return sheet;
}
