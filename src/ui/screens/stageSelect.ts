import { canPlay, isCleared } from '../../game/progress';
import { exportSave, importSave } from '../../game/save';
import { allStages } from '../../stages';
import { createCoinChip } from '../coins';
import { confirmDialog } from '../dialog';
import { h } from '../dom';
import { gotoShop, gotoStage, updateSave } from '../state';
import type { MountScreen } from '../state';
import { remainingStarsText } from './result';

const STAR_KEYS = ['clear', 'precision', 'cost'] as const;

export const mountStageSelect: MountScreen = (root, store) => {
  const list = h('ul', { class: 'stage-list' });

  const renderList = (): void => {
    const save = store.getState().save;
    list.replaceChildren(
      ...allStages().map((stage) => {
        const playable = canPlay(save, stage.id);
        const stars = save.stages[stage.id]?.stars;
        const got = STAR_KEYS.filter((k) => stars?.[k]).length;
        const star = h(
          'span',
          { class: 'stage-stars', role: 'img', 'aria-label': `星 ${got} / 3` },
          ...STAR_KEYS.map((k) => h('span', { class: stars?.[k] ? 'on' : 'off' }, stars?.[k] ? '★' : '☆')),
        );
        const rest = remainingStarsText(isCleared(save, stage.id), stars);
        const button = h(
          'button',
          { class: playable ? 'stage-item' : 'stage-item locked', type: 'button' },
          h('span', { class: 'stage-no' }, playable ? String(stage.id) : '🔒'),
          h(
            'span',
            { class: 'stage-title' },
            h('span', { class: 'stage-name' }, stage.title),
            playable ? null : h('span', { class: 'stage-lock-note' }, `面 ${stage.id - 1} をクリアすると解放`),
          ),
          playable
            ? h('span', { class: 'stage-progress' }, star, rest ? h('span', { class: 'stage-rest' }, rest) : null)
            : null,
        );
        if (playable) button.addEventListener('click', () => gotoStage(store, stage.id));
        else button.disabled = true;
        return h('li', {}, button);
      }),
    );
  };
  renderList();

  const coins = createCoinChip(store.getState().save.coins);
  const shop = h('button', { class: 'btn', type: 'button' }, 'ショップ');
  shop.addEventListener('click', () => gotoShop(store));

  // ---- データの書き出し・読み込み ----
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

  const syncExport = (): void => {
    exportBox.value = exportSave(store.getState().save);
  };
  syncExport();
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
    void confirmDialog(screen, '今の進行データを、貼り付けたデータで置き換えます。元には戻せません。', '読み込む')
      .then((ok) => {
        if (!ok) return;
        updateSave(store, () => next);
        importBox.value = '';
        setStatus('読み込みました');
      })
      .finally(() => {
        confirming = false;
      });
  });

  const data = h(
    'details',
    { class: 'data-box' },
    h('summary', {}, 'データの書き出し・読み込み'),
    h('div', { class: 'data-body' },
      h('p', { class: 'data-label' }, '書き出し(別の端末へ移すときに使います)'),
      exportBox,
      copy,
      h('p', { class: 'data-label' }, '読み込み'),
      importBox,
      load,
      status,
    ),
  );

  const screen = h(
    'div',
    { class: 'screen stage-select' },
    h('header', { class: 'header' }, h('h1', { class: 'header-title' }, '回路パズル'), coins.el, shop),
    list,
    data,
  );
  root.append(screen);

  const unsubscribe = store.subscribe((state, prev) => {
    if (state.save === prev.save) return;
    coins.set(state.save.coins);
    renderList();
    syncExport();
  });
  return () => {
    unsubscribe();
    screen.remove();
  };
};
