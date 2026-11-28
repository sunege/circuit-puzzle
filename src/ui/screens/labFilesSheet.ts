// 実験室の「📁 回路」シート(T94): 名前を付けて保存・開く・名前を変える・消す・新しい回路。
import { deleteLabSlot, labIsDirty, labSlotsOf, newLabCircuit, openLabSlot, renameLabSlot, saveLabSlot, LAB_NAME_MAX } from '../../game/labSlots';
import { importLabFile, parseLabFile, stringifyLabFile, toLabFile } from '../../game/labFile';
import { LAB_SHARE_LONG, encodeLabShare, labShareUrl } from '../../game/labShare';
import { DEFAULT_LAB_SETTINGS, LAB_STAGE_ID } from '../../stages/lab';
import { LAB_SAMPLES } from '../../stages/labSamples';
import { downloadText, safeFileName } from '../download';
import { confirmDialog } from '../dialog';
import { h } from '../dom';
import { openSheet } from '../sheet';
import type { Sheet } from '../sheet';
import { gotoStage, gotoStageSelect, saveBoardNow, updateSave } from '../state';
import type { AppStore } from '../state';
import type { BoardState } from '../../board/model';
import { startDraft } from '../customDraftStore';

const NO_NAME = '名前なし';

function formatSavedAt(ms: number): string {
  const d = new Date(ms);
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 部品の数(電池・信号源も数える。固定でないもの)。 */
function partCount(board: BoardState): number {
  return board.parts.length;
}

/** 保存を適用して、実験室を入り直す(履歴は開いた盤面から始め直す)。 */
function reenter(store: AppStore, update: Parameters<typeof updateSave>[1]): void {
  updateSave(store, update);
  gotoStageSelect(store);
  gotoStage(store, LAB_STAGE_ID);
}

export function openLabFiles(host: HTMLElement, store: AppStore): Sheet {
  let sheet: Sheet | null = null;
  const message = h('p', { class: 'lab-error', role: 'alert' });
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', hidden: '', 'data-action': 'lab-import-file' });
  const entry = h('div', { class: 'lab-entry' });
  const list = h('div', { class: 'lab-slots' });
  const nameLine = h('p', { class: 'lab-current' });
  const samples = h('div', { class: 'lab-samples' });
  const body = h('div', { class: 'lab-source lab-files' }, nameLine, h('div', { class: 'lab-chips' }), fileInput, entry, message, list, samples);
  const actionsRow = body.querySelector('.lab-chips') as HTMLElement;

  const state = () => store.getState();
  // 回路ファイルを読む(T95)。壊れていればシートに理由を出し、今の盤面は変えない
  fileInput.addEventListener('change', () => {
    const f = fileInput.files?.[0];
    fileInput.value = '';
    if (!f) return;
    void f.text().then((text) => {
      const r = parseLabFile(text);
      if ('error' in r) {
        message.textContent = `読み込めません: ${r.error}`;
        return;
      }
      const board = present();
      if (!board) return;
      sheet?.close();
      reenter(store, (s) => importLabFile(s, r.file, { settings: settingsNow(), board }, Date.now()));
    });
  });
  const present = (): BoardState | null => {
    const play = state().play;
    return play?.stageId === LAB_STAGE_ID ? play.history.present : null;
  };
  const settingsNow = () => state().save.lab?.settings ?? DEFAULT_LAB_SETTINGS;
  const button = (label: string, action: string, onClick: () => void, cls = 'lab-chip'): HTMLButtonElement => {
    const b = h('button', { class: cls, type: 'button', 'data-action': action }, label);
    b.addEventListener('click', () => {
      message.textContent = '';
      onClick();
    });
    return b;
  };
  /** 名前の入力欄を出す。決定で onOk(名前) を呼び、文字列を返したらエラーとして出す。 */
  const askName = (label: string, initial: string, okLabel: string, onOk: (name: string) => string | null): void => {
    const input = h('input', { class: 'lab-name-input', type: 'text', maxlength: String(LAB_NAME_MAX), 'aria-label': label, placeholder: label, value: initial });
    const ok = h('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'lab-name-ok' }, okLabel);
    const cancel = h('button', { class: 'btn', type: 'button' }, 'やめる');
    const submit = (): void => {
      const error = onOk(input.value);
      message.textContent = error ?? '';
      if (!error) {
        entry.replaceChildren();
        render();
      }
    };
    ok.addEventListener('click', submit);
    cancel.addEventListener('click', () => entry.replaceChildren());
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') submit();
    });
    entry.replaceChildren(h('label', { class: 'lab-row-title' }, label), h('div', { class: 'lab-entry-row' }, input, ok, cancel));
    input.focus();
    input.select();
  };
  const save = (name: string): string | null => {
    const board = present();
    if (!board) return '回路を保存できません';
    updateSave(store, (s) => saveLabSlot(s, name, settingsNow(), board, Date.now()));
    return null;
  };
  /** 今の盤面を捨てる前の確認(未保存の変更があるときだけ)。 */
  const confirmDiscard = async (what: string): Promise<boolean> => {
    const board = present();
    if (!board || !labIsDirty(state().save, board)) return true;
    return confirmDialog(host, `今の回路には保存していない変更があります。${what}と失われます。`, what);
  };

  const render = (): void => {
    const lab = state().save.lab;
    const name = lab?.currentName;
    nameLine.textContent = `今の回路: ${name ?? NO_NAME}`;
    actionsRow.replaceChildren(
      button('保存', 'lab-save', () => {
        if (name === undefined) askName('名前', '', '保存', save);
        else message.textContent = save(name) ?? '';
        render();
      }),
      button('名前を付けて保存', 'lab-save-as', () => askName('名前', name ?? '', '保存', save)),
      button('ファイルに書き出す', 'lab-export', () => {
        const board = present();
        if (!board) return;
        downloadText(`${safeFileName(name ?? NO_NAME)}.circuit.json`, stringifyLabFile(toLabFile(name ?? NO_NAME, settingsNow(), board)), 'application/json');
      }),
      button('URL をコピー', 'lab-share', () => {
        const board = present();
        if (!board) return;
        void encodeLabShare(toLabFile(name ?? NO_NAME, settingsNow(), board)).then((enc) => {
          const url = labShareUrl(location.href, enc);
          const long = url.length > LAB_SHARE_LONG ? '長いので、ファイルで配るほうが確実です。' : '';
          const manual = (): void => {
            const box = h('textarea', { class: 'data-text', readonly: '', rows: '3', 'aria-label': '共有の URL', spellcheck: 'false' });
            box.value = url;
            box.addEventListener('focus', () => box.select());
            entry.replaceChildren(box);
            box.select();
            message.textContent = `コピーできませんでした。選択した URL を手でコピーしてください。${long}`;
          };
          if (!navigator.clipboard) return manual();
          navigator.clipboard.writeText(url).then(
            () => {
              entry.replaceChildren();
              message.textContent = `URL をコピーしました。${long}`;
            },
            manual,
          );
        });
      }),
      button('ファイルから読む', 'lab-import', () => fileInput.click()),
      button('📝 問題にする', 'lab-make', () => {
        const board = present();
        if (!board) return;
        sheet?.close();
        startDraft(settingsNow(), board);
        saveBoardNow(store, LAB_STAGE_ID, board);
        reenter(store, (s) => s);
      }),
      button('新しい回路', 'lab-new', () => {
        void confirmDiscard('新しい回路にする').then((ok) => {
          if (!ok) return;
          sheet?.close();
          reenter(store, newLabCircuit);
        });
      }),
    );
    const slots = labSlotsOf(state().save);
    list.replaceChildren(
      ...(slots.length === 0
        ? [h('p', { class: 'sheet-text' }, '保存した回路はまだありません')]
        : slots.map((slot) => {
            const open = h(
              'button',
              { class: 'lab-slot-open', type: 'button', 'data-action': 'lab-open', 'data-name': slot.name },
              h('span', { class: 'lab-slot-name' }, slot.name),
              h('span', { class: 'lab-slot-meta' }, `${formatSavedAt(slot.savedAt)} ・ 部品 ${partCount(slot.board)}`),
            );
            if (slot.name === name) open.setAttribute('aria-current', 'true');
            open.addEventListener('click', () => {
              void confirmDiscard('開く').then((ok) => {
                if (!ok) return;
                sheet?.close();
                const play = state().play;
                if (play?.stageId === LAB_STAGE_ID) saveBoardNow(store, LAB_STAGE_ID, play.history.present);
                reenter(store, (s) => openLabSlot(s, slot.name));
              });
            });
            const rename = button('名前を変える', 'lab-rename', () =>
              askName('新しい名前', slot.name, '変える', (to) => {
                const r = renameLabSlot(state().save, slot.name, to);
                if ('error' in r) return r.error;
                updateSave(store, () => r.save);
                return null;
              }),
            );
            const del = button('消す', 'lab-delete', () => {
              void confirmDialog(host, `「${slot.name}」を消します。元に戻せません。`, '消す').then((ok) => {
                if (!ok) return;
                updateSave(store, (s) => deleteLabSlot(s, slot.name));
                render();
              });
            });
            return h('div', { class: 'lab-slot' }, open, h('div', { class: 'lab-slot-actions' }, rename, del));
          })),
    );
  };
  // 見本から開く(T97): T95 の読み込みと同じ流れ(今の盤面は自動退避)
  samples.replaceChildren(
    h('p', { class: 'lab-row-title' }, '見本から開く'),
    ...LAB_SAMPLES.map((sm) => {
      const b = h(
        'button',
        { class: 'lab-slot-open lab-sample', type: 'button', 'data-action': 'lab-sample', 'data-title': sm.title },
        h('span', { class: 'lab-slot-name' }, sm.title),
        h('span', { class: 'lab-slot-meta' }, sm.note),
      );
      b.addEventListener('click', () => {
        const board = present();
        if (!board) return;
        sheet?.close();
        reenter(store, (s) => importLabFile(s, sm.file, { settings: settingsNow(), board }, Date.now()));
      });
      return b;
    }),
  );
  render();
  sheet = openSheet(host, { title: '回路', className: 'lab-sheet lab-files-sheet', body: [body], actions: [{ label: '閉じる', primary: true, onClick: () => {} }] });
  return sheet;
}
